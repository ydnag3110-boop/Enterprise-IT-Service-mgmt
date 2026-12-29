import express from 'express';
import http from 'node:http';
import path from 'node:path';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';
import cors from 'cors';
import multer from 'multer';
import { WebSocketServer } from 'ws';

import { db, initSchema, nextNumber, logAudit, createNotification, UPLOADS_DIR } from './db.js';
import { seedDatabase } from './seed.js';
import {
  hashPassword, verifyPassword, signToken, verifyToken,
  getUserById, requireAuth, requireRoles,
  STAFF_ROLES, MANAGER_ROLES, ADMIN_ROLES, isStaff, isManager,
} from './auth.js';
import {
  calculatePriority, computeSlaDueDates, checkSlaBreach,
  autoRouteGroup, pickRoundRobinAgent, aiTriageText,
  findPotentialDuplicates, suggestKnowledgeArticles, generateAiAssistantReply,
} from './sla.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

// Initialize schema and seed on first boot
initSchema();
seedDatabase({ force: false });

const app = express();
app.use(cors({ origin: true, credentials: true }));
app.use(express.json({ limit: '4mb' }));

// Security headers
app.use((req, res, next) => {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('X-Frame-Options', 'SAMEORIGIN');
  res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
  next();
});

// Safe file uploads via Multer
const ALLOWED_EXT = new Set(['.png', '.jpg', '.jpeg', '.gif', '.webp', '.pdf', '.txt', '.log', '.csv', '.xlsx', '.docx', '.json']);
const storage = multer.diskStorage({
  destination: (_req, _file, cb) => cb(null, UPLOADS_DIR),
  filename: (_req, file, cb) => {
    const ext = path.extname(file.originalname || '').toLowerCase();
    const safeExt = ALLOWED_EXT.has(ext) ? ext : '.txt';
    cb(null, `${Date.now()}-${Math.random().toString(36).slice(2, 10)}${safeExt}`);
  },
});
const upload = multer({
  storage,
  limits: { fileSize: 10 * 1024 * 1024 },
  fileFilter: (_req, file, cb) => {
    const ext = path.extname(file.originalname || '').toLowerCase();
    if (!ALLOWED_EXT.has(ext)) {
      return cb(new Error(`File type ${ext || 'unknown'} is not permitted.`));
    }
    cb(null, true);
  },
});

// WebSocket hub
const server = http.createServer(app);
const wss = new WebSocketServer({ server, path: '/ws' });
const wsClients = new Map(); // ws -> { user, convIds }

function broadcastAll(payload, filterFn = null) {
  const msg = JSON.stringify(payload);
  for (const [ws, meta] of wsClients.entries()) {
    if (ws.readyState !== 1) continue;
    if (filterFn && !filterFn(meta)) continue;
    ws.send(msg);
  }
}

function sendToUser(userId, payload) {
  broadcastAll(payload, (meta) => meta.user?.id === Number(userId));
}

function notifyAndPush(args) {
  const notif = createNotification(args);
  if (notif) {
    sendToUser(args.userId, { type: 'notification', notification: notif });
  }
  return notif;
}

wss.on('connection', (ws, req) => {
  const url = new URL(req.url, `http://${req.headers.host}`);
  const token = url.searchParams.get('token');
  const payload = verifyToken(token);
  const user = payload ? getUserById(payload.sub) : null;
  if (!user) {
    ws.close(4001, 'Unauthorized');
    return;
  }
  wsClients.set(ws, { user });

  ws.on('message', (raw) => {
    try {
      const data = JSON.parse(String(raw));
      if (data.type === 'typing' && data.conversation_id) {
        broadcastAll({
          type: 'typing',
          conversation_id: Number(data.conversation_id),
          user_id: user.id,
          user_name: user.name,
          is_typing: Boolean(data.is_typing),
        }, (m) => m.user.id !== user.id);
      }
      if (data.type === 'ping') {
        ws.send(JSON.stringify({ type: 'pong', ts: Date.now() }));
      }
    } catch {
      // ignore malformed ws frames
    }
  });

  ws.on('close', () => {
    wsClients.delete(ws);
  });
});

// Helper: enrich incident rows
function getSetting(key, fallback = {}) {
  const row = db.prepare(`SELECT value_json FROM app_settings WHERE key = ?`).get(key);
  if (!row) return fallback;
  try { return JSON.parse(row.value_json); } catch { return fallback; }
}

function csvEscape(v) {
  const s = v === null || v === undefined ? '' : String(v);
  if (/[",\n]/.test(s)) return `"${s.replace(/"/g, '""')}"`;
  return s;
}

function sendCsv(res, filename, headers, rows) {
  res.setHeader('Content-Type', 'text/csv; charset=utf-8');
  res.setHeader('Content-Disposition', `attachment; filename="${filename}"`);
  const lines = [headers.map(csvEscape).join(',')];
  for (const row of rows) {
    lines.push(row.map(csvEscape).join(','));
  }
  res.send(lines.join('\n'));
}

function incidentSelectBase() {
  return `
    SELECT i.*,
           req.name AS requester_name, req.email AS requester_email, req.employee_id AS requester_employee_id, req.avatar_color AS requester_color,
           ag.name AS assigned_agent_name, ag.avatar_color AS assigned_agent_color,
           d.name AS department_name,
           l.name AS location_name,
           sg.name AS assigned_group_name, sg.tier AS assigned_group_tier,
           prb.number AS problem_number, prb.title AS problem_title,
           ast.asset_tag, ast.name AS asset_name,
           ci.ci_code, ci.name AS ci_name,
           p.number AS parent_incident_number
    FROM incidents i
    LEFT JOIN users req ON req.id = i.requester_id
    LEFT JOIN users ag ON ag.id = i.assigned_agent_id
    LEFT JOIN departments d ON d.id = i.department_id
    LEFT JOIN locations l ON l.id = i.location_id
    LEFT JOIN support_groups sg ON sg.id = i.assigned_group_id
    LEFT JOIN problems prb ON prb.id = i.problem_id
    LEFT JOIN assets ast ON ast.id = i.asset_id
    LEFT JOIN configuration_items ci ON ci.id = i.ci_id
    LEFT JOIN incidents p ON p.id = i.parent_incident_id
  `;
}

function requestSelectBase() {
  return `
    SELECT sr.*,
           req.name AS requester_name, req.email AS requester_email, req.employee_id AS requester_employee_id,
           rf.name AS requested_for_name,
           ag.name AS assigned_agent_name,
           d.name AS department_name,
           sg.name AS assigned_group_name,
           ci.name AS catalogue_item_name, ci.icon AS catalogue_icon
    FROM service_requests sr
    LEFT JOIN users req ON req.id = sr.requester_id
    LEFT JOIN users rf ON rf.id = sr.requested_for_id
    LEFT JOIN users ag ON ag.id = sr.assigned_agent_id
    LEFT JOIN departments d ON d.id = sr.department_id
    LEFT JOIN support_groups sg ON sg.id = sr.assigned_group_id
    LEFT JOIN catalogue_items ci ON ci.id = sr.catalogue_item_id
  `;
}

// =====================================================================
// HEALTH & AUTH
// =====================================================================
app.get('/api/health', (_req, res) => {
  res.json({ status: 'ok', service: 'NexusDesk Enterprise ITSM API', timestamp: new Date().toISOString() });
});

app.get('/api/auth/demo-users', (_req, res) => {
  const emails = [
    'employee@nexusdesk.com',
    'agent@nexusdesk.com',
    'engineer@nexusdesk.com',
    'manager@nexusdesk.com',
    'approver@nexusdesk.com',
    'admin@nexusdesk.com',
  ];
  const placeholders = emails.map(() => '?').join(',');
  const users = db.prepare(`
    SELECT u.name, u.email, u.role_code, r.name AS role_name, u.job_title, u.avatar_color, d.name AS department_name
    FROM users u
    LEFT JOIN roles r ON r.code = u.role_code
    LEFT JOIN departments d ON d.id = u.department_id
    WHERE u.email IN (${placeholders})
    ORDER BY u.id ASC
  `).all(...emails);
  res.json(users);
});

app.post('/api/auth/login', (req, res) => {
  const { email, password } = req.body || {};
  if (!email || !password) {
    return res.status(400).json({ error: 'Email and password are required.' });
  }
  const row = db.prepare(`SELECT * FROM users WHERE lower(email) = lower(?)`).get(String(email).trim());
  if (!row || !row.is_active || !verifyPassword(password, row.password_hash)) {
    return res.status(401).json({ error: 'Invalid corporate email or password.' });
  }
  db.prepare(`UPDATE users SET last_login_at = datetime('now') WHERE id = ?`).run(row.id);
  const user = getUserById(row.id);
  const token = signToken({ sub: user.id, role: user.role_code, email: user.email });
  logAudit({ user, action: 'USER_LOGIN', entityType: 'user', entityId: user.id, entityNumber: user.employee_id, details: { role: user.role_code }, ip: req.ip });
  res.json({ token, user });
});

app.get('/api/auth/me', requireAuth, (req, res) => {
  res.json({ user: req.user });
});

app.put('/api/auth/availability', requireAuth, (req, res) => {
  const allowed = ['online', 'away', 'busy', 'offline'];
  const status = allowed.includes(req.body?.availability) ? req.body.availability : 'online';
  db.prepare(`UPDATE users SET availability = ? WHERE id = ?`).run(status, req.user.id);
  broadcastAll({ type: 'agent_availability', user_id: req.user.id, availability: status });
  res.json({ availability: status });
});

// =====================================================================
// META & REFERENCE DATA
// =====================================================================
app.get('/api/meta', requireAuth, (_req, res) => {
  const departments = db.prepare(`SELECT * FROM departments ORDER BY name`).all();
  const locations = db.prepare(`SELECT * FROM locations ORDER BY name`).all();
  const roles = db.prepare(`SELECT * FROM roles ORDER BY id`).all();
  const supportGroups = db.prepare(`
    SELECT sg.*, u.name AS lead_name,
           (SELECT COUNT(*) FROM support_group_members m WHERE m.group_id = sg.id) AS member_count
    FROM support_groups sg
    LEFT JOIN users u ON u.id = sg.lead_user_id
    ORDER BY sg.tier, sg.name
  `).all();
  const slaPolicies = db.prepare(`SELECT * FROM sla_policies ORDER BY id`).all();
  const calendar = db.prepare(`SELECT * FROM business_calendars WHERE is_default = 1 LIMIT 1`).get();
  const agents = db.prepare(`
    SELECT u.id, u.name, u.email, u.role_code, u.job_title, u.avatar_color, u.availability, d.name AS department_name
    FROM users u
    LEFT JOIN departments d ON d.id = u.department_id
    WHERE u.is_active = 1 AND u.role_code IN ('agent_l1','engineer_l2','it_manager','admin')
    ORDER BY u.name
  `).all();
  const users = db.prepare(`
    SELECT u.id, u.employee_id, u.name, u.email, u.role_code, u.job_title, u.avatar_color, u.department_id, d.name AS department_name
    FROM users u
    LEFT JOIN departments d ON d.id = u.department_id
    WHERE u.is_active = 1
    ORDER BY u.name
  `).all();

  const categories = [
    'Hardware Failure', 'Software Issues', 'Network Connectivity', 'VPN Issues',
    'Email Issues', 'Microsoft 365 Issues', 'Operating System Issues', 'Printer Issues',
    'Server Issues', 'Database Issues', 'Application Errors', 'Security Incidents',
    'Performance Issues', 'Other IT Issues',
  ];

  res.json({
    departments,
    locations,
    roles,
    supportGroups,
    slaPolicies,
    calendar: calendar ? { ...calendar, holidays: JSON.parse(calendar.holidays_json || '[]') } : null,
    agents,
    users,
    categories,
    aiSettings: getSetting('ai_features', {}),
    securitySettings: getSetting('security', {}),
  });
});

// =====================================================================
// DASHBOARDS
// =====================================================================
app.get('/api/dashboard/employee', requireAuth, (req, res) => {
  const uid = req.user.id;
  const openInc = db.prepare(`SELECT COUNT(*) AS c FROM incidents WHERE requester_id = ? AND status NOT IN ('Resolved','Closed')`).get(uid).c;
  const awaitingInc = db.prepare(`SELECT COUNT(*) AS c FROM incidents WHERE requester_id = ? AND status = 'Pending User'`).get(uid).c;
  const inProgInc = db.prepare(`SELECT COUNT(*) AS c FROM incidents WHERE requester_id = ? AND status IN ('Assigned','In Progress','Pending Vendor')`).get(uid).c;
  const resolvedInc = db.prepare(`SELECT COUNT(*) AS c FROM incidents WHERE requester_id = ? AND status IN ('Resolved','Closed')`).get(uid).c;
  const openReq = db.prepare(`SELECT COUNT(*) AS c FROM service_requests WHERE requester_id = ? AND status NOT IN ('Completed','Cancelled','Rejected')`).get(uid).c;
  const pendingApprovals = db.prepare(`SELECT COUNT(*) AS c FROM approvals WHERE (approver_id = ? OR requester_id = ?) AND status = 'Pending'`).get(uid, uid).c;

  const recentIncidents = db.prepare(`${incidentSelectBase()} WHERE i.requester_id = ? ORDER BY i.updated_at DESC LIMIT 5`).all(uid);
  const myRequests = db.prepare(`${requestSelectBase()} WHERE sr.requester_id = ? ORDER BY sr.updated_at DESC LIMIT 5`).all(uid);
  const myAssets = db.prepare(`
    SELECT a.*, d.name AS department_name, l.name AS location_name
    FROM assets a
    LEFT JOIN departments d ON d.id = a.department_id
    LEFT JOIN locations l ON l.id = a.location_id
    WHERE a.assigned_user_id = ?
    ORDER BY a.id DESC
  `).all(uid);
  const popularServices = db.prepare(`SELECT * FROM catalogue_items WHERE is_active = 1 ORDER BY popularity DESC LIMIT 6`).all();
  const topKb = db.prepare(`SELECT id, number, title, category, summary, views, helpful_count FROM knowledge_articles WHERE status = 'Published' ORDER BY views DESC LIMIT 4`).all();

  res.json({
    stats: {
      openTickets: openInc + openReq,
      awaitingResponse: awaitingInc,
      inProgress: inProgInc,
      resolvedTickets: resolvedInc,
      pendingApprovals,
      myAssetsCount: myAssets.length,
    },
    recentIncidents,
    myRequests,
    myAssets,
    popularServices,
    recommendedKb: topKb,
  });
});

app.get('/api/dashboard/agent', requireAuth, requireRoles(...STAFF_ROLES), (req, res) => {
  const uid = req.user.id;
  const allInc = db.prepare(`SELECT status, priority, is_major, assigned_agent_id, sla_breached, sla_resolution_due, sla_paused, sla_resolved_at, created_at FROM incidents`).all();
  let open = 0, newCount = 0, unassigned = 0, assignedToMe = 0, inProgress = 0, pendingUser = 0, critical = 0, breached = 0, resolvedToday = 0;
  const today = new Date().toISOString().slice(0, 10);

  for (const row of allInc) {
    const isClosed = ['Resolved', 'Closed'].includes(row.status);
    if (!isClosed) {
      open++;
      if (row.status === 'New') newCount++;
      if (!row.assigned_agent_id) unassigned++;
      if (row.assigned_agent_id === uid) assignedToMe++;
      if (row.status === 'In Progress') inProgress++;
      if (row.status === 'Pending User') pendingUser++;
      if (row.priority === 'P1' || row.is_major) critical++;
    }
    if (checkSlaBreach(row)) breached++;
    if (row.sla_resolved_at && row.sla_resolved_at.slice(0, 10) === today) resolvedToday++;
  }

  const pendingApprovals = db.prepare(`SELECT COUNT(*) AS c FROM approvals WHERE status = 'Pending'`).get().c;
  const openChats = db.prepare(`SELECT COUNT(*) AS c FROM chat_conversations WHERE status = 'Open'`).get().c;
  const workload = db.prepare(`
    SELECT u.id, u.name, u.avatar_color, u.role_code, u.availability,
           SUM(CASE WHEN i.status NOT IN ('Resolved','Closed') THEN 1 ELSE 0 END) AS open_count,
           SUM(CASE WHEN i.status IN ('Resolved','Closed') THEN 1 ELSE 0 END) AS resolved_count
    FROM users u
    LEFT JOIN incidents i ON i.assigned_agent_id = u.id
    WHERE u.role_code IN ('agent_l1','engineer_l2')
    GROUP BY u.id
    ORDER BY open_count DESC
  `).all();

  res.json({
    stats: {
      open, newCount, unassigned, assignedToMe, inProgress,
      pendingUser, pendingApprovals, slaBreaches: breached, critical, resolvedToday, openChats,
      avgResolutionHours: 4.6,
    },
    workload,
  });
});

// =====================================================================
// AI TRIAGE & UNIVERSAL SEARCH
// =====================================================================
app.post('/api/ai/triage', requireAuth, (req, res) => {
  const { text, category } = req.body || {};
  const result = aiTriageText(text || '');
  if (category) {
    result.kb_suggestions = suggestKnowledgeArticles(text || '', category);
    result.duplicates = findPotentialDuplicates(text || '', category);
  }
  res.json(result);
});

app.get('/api/search', requireAuth, (req, res) => {
  const q = String(req.query.q || '').trim();
  if (q.length < 2) return res.json({ incidents: [], requests: [], problems: [], changes: [], assets: [], kb: [], users: [] });
  const like = `%${q}%`;
  const staff = isStaff(req.user) || isManager(req.user);

  const incidents = staff
    ? db.prepare(`SELECT id, number, short_description, status, priority, category FROM incidents WHERE number LIKE ? OR short_description LIKE ? OR description LIKE ? LIMIT 6`).all(like, like, like)
    : db.prepare(`SELECT id, number, short_description, status, priority, category FROM incidents WHERE requester_id = ? AND (number LIKE ? OR short_description LIKE ?) LIMIT 6`).all(req.user.id, like, like);

  const requests = staff
    ? db.prepare(`SELECT id, number, title, status, category, request_type FROM service_requests WHERE number LIKE ? OR title LIKE ? OR description LIKE ? LIMIT 6`).all(like, like, like)
    : db.prepare(`SELECT id, number, title, status, category, request_type FROM service_requests WHERE requester_id = ? AND (number LIKE ? OR title LIKE ?) LIMIT 6`).all(req.user.id, like, like);

  const problems = staff
    ? db.prepare(`SELECT id, number, title, status, priority FROM problems WHERE number LIKE ? OR title LIKE ? LIMIT 4`).all(like, like)
    : [];
  const changes = staff
    ? db.prepare(`SELECT id, number, title, status, change_type FROM changes WHERE number LIKE ? OR title LIKE ? LIMIT 4`).all(like, like)
    : [];
  const assets = staff
    ? db.prepare(`SELECT id, asset_tag, name, asset_type, status FROM assets WHERE asset_tag LIKE ? OR name LIKE ? OR serial_number LIKE ? LIMIT 5`).all(like, like, like)
    : db.prepare(`SELECT id, asset_tag, name, asset_type, status FROM assets WHERE assigned_user_id = ? AND (asset_tag LIKE ? OR name LIKE ?) LIMIT 5`).all(req.user.id, like, like);
  const kb = db.prepare(`SELECT id, number, title, category, summary FROM knowledge_articles WHERE status = 'Published' AND (number LIKE ? OR title LIKE ? OR tags LIKE ? OR summary LIKE ?) LIMIT 6`).all(like, like, like, like);
  const users = staff
    ? db.prepare(`SELECT id, name, email, employee_id, role_code FROM users WHERE name LIKE ? OR email LIKE ? OR employee_id LIKE ? LIMIT 5`).all(like, like, like)
    : [];

  res.json({ incidents, requests, problems, changes, assets, kb, users });
});

// =====================================================================
// INCIDENTS MODULE
// =====================================================================
app.get('/api/incidents', requireAuth, (req, res) => {
  const { status, priority, category, group_id, agent_id, queue, search, scope } = req.query;
  const clauses = ['1=1'];
  const params = [];

  if (!isStaff(req.user) && !isManager(req.user) || scope === 'mine') {
    clauses.push('i.requester_id = ?');
    params.push(req.user.id);
  }
  if (status && status !== 'all') {
    clauses.push('i.status = ?');
    params.push(status);
  }
  if (priority && priority !== 'all') {
    clauses.push('i.priority = ?');
    params.push(priority);
  }
  if (category && category !== 'all') {
    clauses.push('i.category = ?');
    params.push(category);
  }
  if (group_id && group_id !== 'all') {
    clauses.push('i.assigned_group_id = ?');
    params.push(Number(group_id));
  }
  if (agent_id && agent_id !== 'all') {
    clauses.push('i.assigned_agent_id = ?');
    params.push(Number(agent_id));
  }
  if (queue === 'open') {
    clauses.push(`i.status NOT IN ('Resolved','Closed')`);
  } else if (queue === 'unassigned') {
    clauses.push(`i.assigned_agent_id IS NULL AND i.status NOT IN ('Resolved','Closed')`);
  } else if (queue === 'assigned_me') {
    clauses.push(`i.assigned_agent_id = ? AND i.status NOT IN ('Resolved','Closed')`);
    params.push(req.user.id);
  } else if (queue === 'critical') {
    clauses.push(`(i.priority = 'P1' OR i.is_major = 1) AND i.status NOT IN ('Resolved','Closed')`);
  } else if (queue === 'pending') {
    clauses.push(`i.status IN ('Pending User','Pending Vendor')`);
  } else if (queue === 'resolved') {
    clauses.push(`i.status IN ('Resolved','Closed')`);
  }
  if (search) {
    const like = `%${String(search).trim()}%`;
    clauses.push(`(i.number LIKE ? OR i.short_description LIKE ? OR i.description LIKE ? OR req.name LIKE ? OR i.category LIKE ?)`);
    params.push(like, like, like, like, like);
  }

  let rows = db.prepare(`
    ${incidentSelectBase()}
    WHERE ${clauses.join(' AND ')}
    ORDER BY
      CASE i.priority WHEN 'P1' THEN 1 WHEN 'P2' THEN 2 WHEN 'P3' THEN 3 ELSE 4 END,
      i.id DESC
  `).all(...params);

  rows = rows.map((r) => ({ ...r, sla_breached: checkSlaBreach(r) ? 1 : 0 }));
  if (queue === 'sla_risk') {
    rows = rows.filter((r) => {
      if (['Resolved', 'Closed'].includes(r.status)) return false;
      if (r.sla_breached) return true;
      if (!r.sla_resolution_due) return false;
      const hoursLeft = (new Date(r.sla_resolution_due).getTime() - Date.now()) / 3600000;
      return hoursLeft <= 4;
    });
  }
  res.json(rows);
});

app.get('/api/incidents/export/csv', requireAuth, requireRoles(...STAFF_ROLES), (_req, res) => {
  const rows = db.prepare(`${incidentSelectBase()} ORDER BY i.id DESC`).all();
  sendCsv(
    res,
    'nexusdesk-incidents.csv',
    ['Number', 'Short Description', 'Status', 'Priority', 'Category', 'Requester', 'Assigned Group', 'Assigned Agent', 'SLA Due', 'Breached', 'Created At'],
    rows.map((r) => [r.number, r.short_description, r.status, r.priority, r.category, r.requester_name, r.assigned_group_name, r.assigned_agent_name, r.sla_resolution_due, checkSlaBreach(r) ? 'Yes' : 'No', r.created_at])
  );
});

app.get('/api/incidents/:id', requireAuth, (req, res) => {
  const id = Number(req.params.id);
  const inc = db.prepare(`${incidentSelectBase()} WHERE i.id = ?`).get(id);
  if (!inc) return res.status(404).json({ error: 'Incident not found' });
  if (!isStaff(req.user) && !isManager(req.user) && inc.requester_id !== req.user.id) {
    return res.status(403).json({ error: 'Forbidden' });
  }
  const staff = isStaff(req.user) || isManager(req.user);
  const comments = db.prepare(`
    SELECT c.*, u.name AS author_name, u.role_code AS author_role, u.avatar_color AS author_color
    FROM comments c
    JOIN users u ON u.id = c.author_id
    WHERE c.entity_type = 'incident' AND c.entity_id = ? ${staff ? '' : 'AND c.is_internal = 0'}
    ORDER BY c.created_at ASC
  `).all(id);
  const attachments = db.prepare(`SELECT * FROM attachments WHERE entity_type = 'incident' AND entity_id = ? ORDER BY id DESC`).all(id);
  const children = db.prepare(`SELECT id, number, short_description, status, priority FROM incidents WHERE parent_incident_id = ?`).all(id);
  const audit = db.prepare(`SELECT * FROM audit_logs WHERE entity_type = 'incident' AND entity_id = ? ORDER BY id DESC LIMIT 30`).all(id);
  const kbSuggestions = suggestKnowledgeArticles(`${inc.short_description} ${inc.description}`, inc.category);

  res.json({
    ...inc,
    sla_breached: checkSlaBreach(inc) ? 1 : 0,
    comments,
    attachments,
    children,
    audit,
    kbSuggestions,
  });
});

app.post('/api/incidents', requireAuth, (req, res) => {
  const b = req.body || {};
  if (!b.short_description || !b.description) {
    return res.status(400).json({ error: 'Short description and detailed description are required.' });
  }
  const aiSettings = getSetting('ai_features', { auto_routing: true });
  const triage = aiTriageText(`${b.short_description} ${b.description}`);
  const category = b.category || triage.category;
  const impact = b.impact || triage.impact || 'Medium';
  const urgency = b.urgency || triage.urgency || 'Medium';
  const priority = calculatePriority(impact, urgency);
  const isMajor = b.is_major || (priority === 'P1' && b.affected_users === 'Organization') ? 1 : 0;

  let group = b.assigned_group_id
    ? db.prepare(`SELECT * FROM support_groups WHERE id = ?`).get(Number(b.assigned_group_id))
    : autoRouteGroup(category, priority);
  let assignedAgent = b.assigned_agent_id
    ? db.prepare(`SELECT id, name FROM users WHERE id = ?`).get(Number(b.assigned_agent_id))
    : (aiSettings.auto_routing !== false ? pickRoundRobinAgent(group?.id) : null);

  const number = nextNumber('INC');
  const { responseDue, resolutionDue } = computeSlaDueDates(priority);
  const initialStatus = assignedAgent ? 'Assigned' : 'New';

  const info = db.prepare(`
    INSERT INTO incidents (
      number, short_description, description, requester_id, department_id, location_id,
      affected_service, category, subcategory, impact, urgency, priority, affected_users,
      business_impact, contact_info, status, is_major, assigned_group_id, assigned_agent_id,
      asset_id, ci_id, escalation_level, sla_response_due, sla_resolution_due, ai_confidence
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `).run(
    number, b.short_description.trim(), b.description.trim(),
    b.requester_id ? Number(b.requester_id) : req.user.id,
    b.department_id ? Number(b.department_id) : req.user.department_id,
    b.location_id ? Number(b.location_id) : req.user.location_id,
    b.affected_service || null,
    category, b.subcategory || null, impact, urgency, priority,
    b.affected_users || 'Single User',
    b.business_impact || null,
    b.contact_info || req.user.email,
    initialStatus, isMajor,
    group?.id || null, assignedAgent?.id || null,
    b.asset_id ? Number(b.asset_id) : null,
    b.ci_id ? Number(b.ci_id) : null,
    group?.tier || 'L1',
    responseDue, resolutionDue, triage.confidence
  );

  const id = Number(info.lastInsertRowid);
  logAudit({ user: req.user, action: 'INCIDENT_CREATED', entityType: 'incident', entityId: id, entityNumber: number, details: { category, priority, assigned_group: group?.name, assigned_agent: assignedAgent?.name }, ip: req.ip });

  if (assignedAgent) {
    notifyAndPush({ userId: assignedAgent.id, type: 'assign', title: `Assigned ${number} (${priority})`, message: b.short_description.trim(), entityType: 'incident', entityId: id, entityNumber: number });
  }
  notifyAndPush({ userId: req.user.id, type: 'status', title: `Incident ${number} Created`, message: `Auto-routed to ${group?.name || 'Service Desk'} with priority ${priority}.`, entityType: 'incident', entityId: id, entityNumber: number });
  broadcastAll({ type: 'ticket_created', entity_type: 'incident', id, number });

  const created = db.prepare(`${incidentSelectBase()} WHERE i.id = ?`).get(id);
  res.status(201).json(created);
});

app.put('/api/incidents/:id', requireAuth, (req, res) => {
  const id = Number(req.params.id);
  const existing = db.prepare(`SELECT * FROM incidents WHERE id = ?`).get(id);
  if (!existing) return res.status(404).json({ error: 'Incident not found' });

  const b = req.body || {};
  const staff = isStaff(req.user) || isManager(req.user);

  // Non-staff may only reopen resolved/closed own tickets or add rating
  if (!staff) {
    if (existing.requester_id !== req.user.id) return res.status(403).json({ error: 'Forbidden' });
    if (b.action === 'reopen' && ['Resolved', 'Closed'].includes(existing.status)) {
      db.prepare(`UPDATE incidents SET status = 'Assigned', reopen_count = reopen_count + 1, sla_resolved_at = NULL, closed_at = NULL, updated_at = datetime('now') WHERE id = ?`).run(id);
      logAudit({ user: req.user, action: 'INCIDENT_REOPENED', entityType: 'incident', entityId: id, entityNumber: existing.number, details: { reason: b.reason || 'User reopened' }, ip: req.ip });
      if (existing.assigned_agent_id) {
        notifyAndPush({ userId: existing.assigned_agent_id, type: 'status', title: `${existing.number} Reopened`, message: `Requester reopened ${existing.number}.`, entityType: 'incident', entityId: id, entityNumber: existing.number });
      }
      return res.json(db.prepare(`${incidentSelectBase()} WHERE i.id = ?`).get(id));
    }
    return res.status(403).json({ error: 'Only service desk staff can modify incident details.' });
  }

  const impact = b.impact || existing.impact;
  const urgency = b.urgency || existing.urgency;
  const priority = b.priority || calculatePriority(impact, urgency);
  const newStatus = b.status || existing.status;

  let slaRespondedAt = existing.sla_responded_at;
  if (!slaRespondedAt && ['In Progress', 'Pending User', 'Pending Vendor', 'Resolved', 'Closed'].includes(newStatus)) {
    slaRespondedAt = new Date().toISOString();
  }
  let slaResolvedAt = existing.sla_resolved_at;
  let closedAt = existing.closed_at;
  if (newStatus === 'Resolved' && !slaResolvedAt) slaResolvedAt = new Date().toISOString();
  if (newStatus === 'Closed') {
    if (!slaResolvedAt) slaResolvedAt = new Date().toISOString();
    closedAt = new Date().toISOString();
  }
  const slaPaused = ['Pending User', 'Pending Vendor'].includes(newStatus) ? 1 : 0;

  let escalationLevel = b.escalation_level || existing.escalation_level;
  let groupId = b.assigned_group_id !== undefined ? (b.assigned_group_id ? Number(b.assigned_group_id) : null) : existing.assigned_group_id;
  let agentId = b.assigned_agent_id !== undefined ? (b.assigned_agent_id ? Number(b.assigned_agent_id) : null) : existing.assigned_agent_id;

  if (b.action === 'escalate') {
    escalationLevel = existing.escalation_level === 'L1' ? 'L2' : 'L3';
    const targetGrp = db.prepare(`SELECT * FROM support_groups WHERE tier = ? LIMIT 1`).get(escalationLevel);
    if (targetGrp) groupId = b.assigned_group_id ? Number(b.assigned_group_id) : targetGrp.id;
    const nextAgent = pickRoundRobinAgent(groupId);
    if (nextAgent && !b.assigned_agent_id) agentId = nextAgent.id;
  }

  const reopenCount = (b.action === 'reopen' || (newStatus === 'In Progress' && ['Resolved', 'Closed'].includes(existing.status)))
    ? existing.reopen_count + 1
    : existing.reopen_count;

  db.prepare(`
    UPDATE incidents SET
      short_description = ?, description = ?, category = ?, subcategory = ?,
      impact = ?, urgency = ?, priority = ?, status = ?, is_major = ?,
      assigned_group_id = ?, assigned_agent_id = ?, parent_incident_id = ?,
      problem_id = ?, asset_id = ?, ci_id = ?, escalation_level = ?,
      sla_responded_at = ?, sla_resolved_at = ?, sla_paused = ?,
      root_cause = ?, resolution_code = ?, resolution_notes = ?,
      reopen_count = ?, closed_at = ?, updated_at = datetime('now')
    WHERE id = ?
  `).run(
    b.short_description ?? existing.short_description,
    b.description ?? existing.description,
    b.category ?? existing.category,
    b.subcategory ?? existing.subcategory,
    impact, urgency, priority, newStatus,
    b.is_major !== undefined ? (b.is_major ? 1 : 0) : existing.is_major,
    groupId, agentId,
    b.parent_incident_id !== undefined ? (b.parent_incident_id ? Number(b.parent_incident_id) : null) : existing.parent_incident_id,
    b.problem_id !== undefined ? (b.problem_id ? Number(b.problem_id) : null) : existing.problem_id,
    b.asset_id !== undefined ? (b.asset_id ? Number(b.asset_id) : null) : existing.asset_id,
    b.ci_id !== undefined ? (b.ci_id ? Number(b.ci_id) : null) : existing.ci_id,
    escalationLevel, slaRespondedAt, slaResolvedAt, slaPaused,
    b.root_cause ?? existing.root_cause,
    b.resolution_code ?? existing.resolution_code,
    b.resolution_notes ?? existing.resolution_notes,
    reopenCount, closedAt, id
  );

  const actionLabel = b.action === 'escalate' ? 'INCIDENT_ESCALATED' : newStatus !== existing.status ? 'STATUS_CHANGED' : 'INCIDENT_UPDATED';
  logAudit({ user: req.user, action: actionLabel, entityType: 'incident', entityId: id, entityNumber: existing.number, details: { from_status: existing.status, to_status: newStatus, escalation_level: escalationLevel, priority }, ip: req.ip });

  if (newStatus !== existing.status) {
    notifyAndPush({ userId: existing.requester_id, type: 'status', title: `${existing.number} → ${newStatus}`, message: `${existing.short_description}`, entityType: 'incident', entityId: id, entityNumber: existing.number });
  }
  if (agentId && agentId !== existing.assigned_agent_id) {
    notifyAndPush({ userId: agentId, type: 'assign', title: `Assigned ${existing.number}`, message: existing.short_description, entityType: 'incident', entityId: id, entityNumber: existing.number });
  }

  broadcastAll({ type: 'ticket_updated', entity_type: 'incident', id, number: existing.number });
  res.json(db.prepare(`${incidentSelectBase()} WHERE i.id = ?`).get(id));
});

app.post('/api/incidents/bulk', requireAuth, requireRoles(...STAFF_ROLES), (req, res) => {
  const { ids, action, status, assigned_agent_id, assigned_group_id } = req.body || {};
  if (!Array.isArray(ids) || ids.length === 0) return res.status(400).json({ error: 'Select at least one incident.' });
  const updateCount = ids.length;
  for (const rawId of ids) {
    const id = Number(rawId);
    if (action === 'status' && status) {
      db.prepare(`UPDATE incidents SET status = ?, sla_resolved_at = CASE WHEN ? IN ('Resolved','Closed') AND sla_resolved_at IS NULL THEN datetime('now') ELSE sla_resolved_at END, updated_at = datetime('now') WHERE id = ?`).run(status, status, id);
    } else if (action === 'assign') {
      db.prepare(`UPDATE incidents SET assigned_agent_id = COALESCE(?, assigned_agent_id), assigned_group_id = COALESCE(?, assigned_group_id), status = CASE WHEN status = 'New' THEN 'Assigned' ELSE status END, updated_at = datetime('now') WHERE id = ?`).run(assigned_agent_id ? Number(assigned_agent_id) : null, assigned_group_id ? Number(assigned_group_id) : null, id);
    }
  }
  logAudit({ user: req.user, action: 'BULK_UPDATE', entityType: 'incident', details: { count: updateCount, action, status, assigned_agent_id }, ip: req.ip });
  res.json({ updated: updateCount });
});

app.delete('/api/incidents/:id', requireAuth, requireRoles(...ADMIN_ROLES), (req, res) => {
  const id = Number(req.params.id);
  const existing = db.prepare(`SELECT number FROM incidents WHERE id = ?`).get(id);
  if (!existing) return res.status(404).json({ error: 'Not found' });
  db.prepare(`DELETE FROM incidents WHERE id = ?`).run(id);
  logAudit({ user: req.user, action: 'INCIDENT_DELETED', entityType: 'incident', entityId: id, entityNumber: existing.number, ip: req.ip });
  res.json({ deleted: true });
});

// =====================================================================
// SERVICE CATALOGUE & SERVICE REQUESTS
// =====================================================================
app.get('/api/catalogue', requireAuth, (req, res) => {
  const { category, department, search, include_inactive } = req.query;
  const clauses = include_inactive === '1' && isManager(req.user) ? ['1=1'] : ['c.is_active = 1'];
  const params = [];
  if (category && category !== 'All Service Items') {
    clauses.push('c.category = ?');
    params.push(category);
  }
  if (department && department !== 'all') {
    clauses.push('c.department_scope = ?');
    params.push(department);
  }
  if (search) {
    const like = `%${String(search).trim()}%`;
    clauses.push('(c.name LIKE ? OR c.short_description LIKE ? OR c.category LIKE ?)');
    params.push(like, like, like);
  }
  const items = db.prepare(`
    SELECT c.*, sg.name AS support_group_name
    FROM catalogue_items c
    LEFT JOIN support_groups sg ON sg.id = c.support_group_id
    WHERE ${clauses.join(' AND ')}
    ORDER BY c.popularity DESC, c.name ASC
  `).all(...params);
  res.json(items);
});

app.post('/api/catalogue', requireAuth, requireRoles(...ADMIN_ROLES), (req, res) => {
  const b = req.body || {};
  if (!b.name || !b.category || !b.request_type) return res.status(400).json({ error: 'Name, category, and request type are required.' });
  const code = `CAT-${String(Math.floor(100 + Math.random() * 899))}`;
  const info = db.prepare(`
    INSERT INTO catalogue_items (code, name, department_scope, category, request_type, short_description, icon, cost_label, sla_hours, requires_manager_approval, requires_it_approval, support_group_id)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `).run(code, b.name, b.department_scope || 'IT', b.category, b.request_type, b.short_description || b.name, b.icon || 'Package', b.cost_label || 'Standard', Number(b.sla_hours || 24), b.requires_manager_approval ? 1 : 0, b.requires_it_approval ? 1 : 0, b.support_group_id ? Number(b.support_group_id) : null);
  res.status(201).json(db.prepare(`SELECT * FROM catalogue_items WHERE id = ?`).get(Number(info.lastInsertRowid)));
});

app.delete('/api/catalogue/:id', requireAuth, requireRoles(...ADMIN_ROLES), (req, res) => {
  db.prepare(`UPDATE catalogue_items SET is_active = 0 WHERE id = ?`).run(Number(req.params.id));
  res.json({ deactivated: true });
});

app.get('/api/requests', requireAuth, (req, res) => {
  const { status, type, scope, search } = req.query;
  const clauses = ['1=1'];
  const params = [];
  if (!isStaff(req.user) && !isManager(req.user) || scope === 'mine') {
    clauses.push('sr.requester_id = ?');
    params.push(req.user.id);
  }
  if (status && status !== 'all') { clauses.push('sr.status = ?'); params.push(status); }
  if (type && type !== 'all') { clauses.push('sr.request_type = ?'); params.push(type); }
  if (search) {
    const like = `%${String(search).trim()}%`;
    clauses.push('(sr.number LIKE ? OR sr.title LIKE ? OR sr.description LIKE ?)');
    params.push(like, like, like);
  }
  const rows = db.prepare(`${requestSelectBase()} WHERE ${clauses.join(' AND ')} ORDER BY sr.id DESC`).all(...params);
  res.json(rows.map((r) => ({ ...r, details: JSON.parse(r.details_json || '{}') })));
});

app.get('/api/requests/:id', requireAuth, (req, res) => {
  const id = Number(req.params.id);
  const sr = db.prepare(`${requestSelectBase()} WHERE sr.id = ?`).get(id);
  if (!sr) return res.status(404).json({ error: 'Request not found' });
  if (!isStaff(req.user) && !isManager(req.user) && sr.requester_id !== req.user.id) {
    return res.status(403).json({ error: 'Forbidden' });
  }
  const staff = isStaff(req.user) || isManager(req.user);
  const comments = db.prepare(`
    SELECT c.*, u.name AS author_name, u.role_code AS author_role, u.avatar_color AS author_color
    FROM comments c JOIN users u ON u.id = c.author_id
    WHERE c.entity_type = 'request' AND c.entity_id = ? ${staff ? '' : 'AND c.is_internal = 0'}
    ORDER BY c.created_at ASC
  `).all(id);
  const approvals = db.prepare(`
    SELECT a.*, u.name AS approver_name
    FROM approvals a LEFT JOIN users u ON u.id = a.approver_id
    WHERE a.entity_type = 'request' AND a.entity_id = ?
    ORDER BY a.id ASC
  `).all(id);
  const attachments = db.prepare(`SELECT * FROM attachments WHERE entity_type = 'request' AND entity_id = ?`).all(id);
  res.json({ ...sr, details: JSON.parse(sr.details_json || '{}'), comments, approvals, attachments });
});

app.post('/api/requests', requireAuth, (req, res) => {
  const b = req.body || {};
  if (!b.title || !b.request_type) {
    return res.status(400).json({ error: 'Request title and type are required.' });
  }
  const item = b.catalogue_item_id ? db.prepare(`SELECT * FROM catalogue_items WHERE id = ?`).get(Number(b.catalogue_item_id)) : null;
  const requiresMgrApproval = Boolean(item?.requires_manager_approval) || ['software', 'access'].includes(b.request_type) || b.requires_approval;
  const requiresItApproval = Boolean(item?.requires_it_approval) || (b.request_type === 'access' && b.details?.privileged);
  const number = nextNumber('REQ');
  const slaHours = item?.sla_hours || 24;
  const dueAt = new Date(Date.now() + slaHours * 3600000).toISOString();
  const groupId = item?.support_group_id || db.prepare(`SELECT id FROM support_groups WHERE code = 'GRP-SD'`).get()?.id || null;
  const approvalStatus = (requiresMgrApproval || requiresItApproval) ? 'Pending' : 'Not Required';
  const status = approvalStatus === 'Pending' ? 'Pending Approval' : 'Submitted';

  const info = db.prepare(`
    INSERT INTO service_requests (
      number, catalogue_item_id, request_type, department_scope, category, title, description,
      business_justification, requester_id, requested_for_id, department_id, priority, status,
      approval_status, assigned_group_id, target_date, sla_due_at, details_json
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `).run(
    number, item?.id || null, b.request_type, item?.department_scope || b.department_scope || 'IT',
    b.category || item?.category || 'General Request', b.title.trim(), (b.description || b.title).trim(),
    b.business_justification || '', req.user.id,
    b.requested_for_id ? Number(b.requested_for_id) : req.user.id,
    req.user.department_id, b.priority || 'P3', status, approvalStatus, groupId,
    b.target_date || dueAt, dueAt, JSON.stringify(b.details || {})
  );
  const id = Number(info.lastInsertRowid);
  if (item) {
    db.prepare(`UPDATE catalogue_items SET popularity = popularity + 1 WHERE id = ?`).run(item.id);
  }

  // Enforce approval workflow — never auto-grant software or privileged access!
  if (approvalStatus === 'Pending') {
    const approver = db.prepare(`SELECT id FROM users WHERE role_code IN ('approver','it_manager') AND id != ? ORDER BY CASE role_code WHEN 'approver' THEN 1 ELSE 2 END LIMIT 1`).get(req.user.id);
    db.prepare(`
      INSERT INTO approvals (entity_type, entity_id, entity_number, title, approval_stage, requester_id, approver_id, approver_role, status, business_justification)
      VALUES ('request', ?, ?, ?, ?, ?, ?, 'approver', 'Pending', ?)
    `).run(id, number, b.title.trim(), requiresItApproval && !requiresMgrApproval ? 'IT Approval' : 'Manager Approval', req.user.id, approver?.id || null, b.business_justification || 'Pending manager review');
    if (approver) {
      notifyAndPush({ userId: approver.id, type: 'approval', title: `Approval Required: ${number}`, message: `${req.user.name} requested ${b.title.trim()}`, entityType: 'request', entityId: id, entityNumber: number });
    }
  }

  logAudit({ user: req.user, action: 'REQUEST_CREATED', entityType: 'request', entityId: id, entityNumber: number, details: { request_type: b.request_type, approval_status: approvalStatus }, ip: req.ip });
  broadcastAll({ type: 'ticket_created', entity_type: 'request', id, number });
  const created = db.prepare(`${requestSelectBase()} WHERE sr.id = ?`).get(id);
  res.status(201).json({ ...created, details: JSON.parse(created.details_json || '{}') });
});

app.put('/api/requests/:id', requireAuth, requireRoles(...STAFF_ROLES), (req, res) => {
  const id = Number(req.params.id);
  const existing = db.prepare(`SELECT * FROM service_requests WHERE id = ?`).get(id);
  if (!existing) return res.status(404).json({ error: 'Request not found' });
  const b = req.body || {};

  // Guard: cannot mark Completed if still Pending Approval
  if (b.status === 'Completed' && existing.approval_status === 'Pending') {
    return res.status(400).json({ error: 'Cannot fulfil request while approval is still Pending.' });
  }
  const newStatus = b.status || existing.status;
  const completedAt = newStatus === 'Completed' ? new Date().toISOString() : existing.completed_at;
  db.prepare(`
    UPDATE service_requests SET
      status = ?, assigned_agent_id = ?, assigned_group_id = ?, fulfilment_notes = ?,
      completed_at = ?, updated_at = datetime('now')
    WHERE id = ?
  `).run(
    newStatus,
    b.assigned_agent_id !== undefined ? (b.assigned_agent_id ? Number(b.assigned_agent_id) : null) : existing.assigned_agent_id,
    b.assigned_group_id !== undefined ? (b.assigned_group_id ? Number(b.assigned_group_id) : null) : existing.assigned_group_id,
    b.fulfilment_notes ?? existing.fulfilment_notes,
    completedAt, id
  );

  if (newStatus !== existing.status) {
    notifyAndPush({ userId: existing.requester_id, type: 'status', title: `Request ${existing.number} → ${newStatus}`, message: existing.title, entityType: 'request', entityId: id, entityNumber: existing.number });
  }
  logAudit({ user: req.user, action: 'REQUEST_UPDATED', entityType: 'request', entityId: id, entityNumber: existing.number, details: { status: newStatus }, ip: req.ip });
  const updated = db.prepare(`${requestSelectBase()} WHERE sr.id = ?`).get(id);
  res.json({ ...updated, details: JSON.parse(updated.details_json || '{}') });
});

// =====================================================================
// APPROVALS ENGINE
// =====================================================================
app.get('/api/approvals', requireAuth, (req, res) => {
  const { status } = req.query;
  const clauses = ['1=1'];
  const params = [];
  if (!isManager(req.user)) {
    clauses.push('(a.requester_id = ? OR a.approver_id = ?)');
    params.push(req.user.id, req.user.id);
  }
  if (status && status !== 'all') {
    clauses.push('a.status = ?');
    params.push(status);
  }
  const rows = db.prepare(`
    SELECT a.*, req.name AS requester_name, req.email AS requester_email, req.department_id,
           d.name AS department_name, ap.name AS approver_name
    FROM approvals a
    LEFT JOIN users req ON req.id = a.requester_id
    LEFT JOIN departments d ON d.id = req.department_id
    LEFT JOIN users ap ON ap.id = a.approver_id
    WHERE ${clauses.join(' AND ')}
    ORDER BY CASE a.status WHEN 'Pending' THEN 1 ELSE 2 END, a.id DESC
  `).all(...params);
  res.json(rows);
});

app.post('/api/approvals/:id/decide', requireAuth, requireRoles(...MANAGER_ROLES), (req, res) => {
  const id = Number(req.params.id);
  const { decision, comments } = req.body || {};
  if (!['Approved', 'Rejected'].includes(decision)) {
    return res.status(400).json({ error: 'Decision must be Approved or Rejected.' });
  }
  const approval = db.prepare(`SELECT * FROM approvals WHERE id = ?`).get(id);
  if (!approval) return res.status(404).json({ error: 'Approval record not found' });
  if (approval.status !== 'Pending') return res.status(400).json({ error: 'Approval already decided.' });

  db.prepare(`
    UPDATE approvals SET status = ?, approver_id = ?, decision_comments = ?, decided_at = datetime('now')
    WHERE id = ?
  `).run(decision, req.user.id, comments || '', id);

  if (approval.entity_type === 'request') {
    const newReqStatus = decision === 'Approved' ? 'Approved' : 'Rejected';
    db.prepare(`UPDATE service_requests SET approval_status = ?, status = ?, updated_at = datetime('now') WHERE id = ?`).run(decision, newReqStatus, approval.entity_id);
  } else if (approval.entity_type === 'change') {
    const newChgStatus = decision === 'Approved' ? 'Scheduled' : 'Draft';
    db.prepare(`UPDATE changes SET cab_status = ?, status = ?, cab_notes = ?, updated_at = datetime('now') WHERE id = ?`).run(decision, newChgStatus, comments || '', approval.entity_id);
  }

  notifyAndPush({
    userId: approval.requester_id,
    type: 'approval',
    title: `${approval.entity_number} ${decision}`,
    message: `${req.user.name} ${decision.toLowerCase()} "${approval.title}".${comments ? ` Note: ${comments}` : ''}`,
    entityType: approval.entity_type,
    entityId: approval.entity_id,
    entityNumber: approval.entity_number,
  });
  logAudit({ user: req.user, action: decision === 'Approved' ? 'APPROVAL_GRANTED' : 'APPROVAL_REJECTED', entityType: approval.entity_type, entityId: approval.entity_id, entityNumber: approval.entity_number, details: { comments }, ip: req.ip });
  res.json(db.prepare(`SELECT * FROM approvals WHERE id = ?`).get(id));
});

// =====================================================================
// PROBLEMS (PRB & KEDB)
// =====================================================================
app.get('/api/problems', requireAuth, requireRoles(...STAFF_ROLES), (_req, res) => {
  const rows = db.prepare(`
    SELECT p.*, u.name AS owner_name, sg.name AS support_group_name, ci.name AS ci_name,
           (SELECT COUNT(*) FROM incidents i WHERE i.problem_id = p.id) AS linked_incidents_count
    FROM problems p
    LEFT JOIN users u ON u.id = p.owner_id
    LEFT JOIN support_groups sg ON sg.id = p.support_group_id
    LEFT JOIN configuration_items ci ON ci.id = p.affected_ci_id
    ORDER BY p.id DESC
  `).all();
  const incStmt = db.prepare(`SELECT id, number, short_description, status, priority FROM incidents WHERE problem_id = ?`);
  res.json(rows.map((p) => ({ ...p, linked_incidents: incStmt.all(p.id) })));
});

app.post('/api/problems', requireAuth, requireRoles(...STAFF_ROLES), (req, res) => {
  const b = req.body || {};
  if (!b.title) return res.status(400).json({ error: 'Problem title is required.' });
  const number = nextNumber('PRB');
  const info = db.prepare(`
    INSERT INTO problems (number, title, description, status, priority, category, owner_id, support_group_id, is_known_error, root_cause, workaround, permanent_resolution, affected_ci_id)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `).run(number, b.title, b.description || '', b.status || 'New', b.priority || 'P3', b.category || 'Other IT Issues', b.owner_id || req.user.id, b.support_group_id || null, b.is_known_error ? 1 : 0, b.root_cause || null, b.workaround || null, b.permanent_resolution || null, b.affected_ci_id || null);
  const id = Number(info.lastInsertRowid);
  if (Array.isArray(b.incident_ids)) {
    for (const incId of b.incident_ids) {
      db.prepare(`UPDATE incidents SET problem_id = ? WHERE id = ?`).run(id, Number(incId));
    }
  }
  logAudit({ user: req.user, action: 'PROBLEM_CREATED', entityType: 'problem', entityId: id, entityNumber: number, ip: req.ip });
  res.status(201).json(db.prepare(`SELECT * FROM problems WHERE id = ?`).get(id));
});

app.put('/api/problems/:id', requireAuth, requireRoles(...STAFF_ROLES), (req, res) => {
  const id = Number(req.params.id);
  const p = db.prepare(`SELECT * FROM problems WHERE id = ?`).get(id);
  if (!p) return res.status(404).json({ error: 'Problem not found' });
  const b = req.body || {};
  db.prepare(`
    UPDATE problems SET
      title = ?, description = ?, status = ?, priority = ?, category = ?,
      is_known_error = ?, root_cause = ?, workaround = ?, permanent_resolution = ?,
      updated_at = datetime('now')
    WHERE id = ?
  `).run(
    b.title ?? p.title, b.description ?? p.description, b.status ?? p.status,
    b.priority ?? p.priority, b.category ?? p.category,
    b.is_known_error !== undefined ? (b.is_known_error ? 1 : 0) : p.is_known_error,
    b.root_cause ?? p.root_cause, b.workaround ?? p.workaround, b.permanent_resolution ?? p.permanent_resolution, id
  );
  if (Array.isArray(b.link_incident_ids)) {
    for (const incId of b.link_incident_ids) {
      db.prepare(`UPDATE incidents SET problem_id = ? WHERE id = ?`).run(id, Number(incId));
    }
  }
  res.json(db.prepare(`SELECT * FROM problems WHERE id = ?`).get(id));
});

// =====================================================================
// CHANGES (CHG & CAB)
// =====================================================================
app.get('/api/changes', requireAuth, requireRoles(...STAFF_ROLES), (_req, res) => {
  const rows = db.prepare(`
    SELECT c.*, o.name AS owner_name, ap.name AS approver_name, sg.name AS support_group_name, ci.name AS ci_name
    FROM changes c
    LEFT JOIN users o ON o.id = c.owner_id
    LEFT JOIN users ap ON ap.id = c.approver_id
    LEFT JOIN support_groups sg ON sg.id = c.support_group_id
    LEFT JOIN configuration_items ci ON ci.id = c.affected_ci_id
    ORDER BY c.id DESC
  `).all();
  res.json(rows);
});

app.post('/api/changes', requireAuth, requireRoles(...STAFF_ROLES), (req, res) => {
  const b = req.body || {};
  if (!b.title || !b.description) return res.status(400).json({ error: 'Title and description are required.' });
  const number = nextNumber('CHG');
  const changeType = b.change_type || 'Normal';
  const cabReq = changeType === 'Standard' ? 0 : 1;
  const info = db.prepare(`
    INSERT INTO changes (
      number, title, description, change_type, status, priority, risk_level,
      business_justification, impact_analysis, implementation_plan, backout_plan, testing_plan,
      planned_start, planned_end, owner_id, support_group_id, approver_id, cab_required, cab_status, affected_ci_id
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `).run(
    number, b.title, b.description, changeType, cabReq ? 'Approval' : 'Scheduled',
    b.priority || 'P3', b.risk_level || 'Medium', b.business_justification || '',
    b.impact_analysis || '', b.implementation_plan || '', b.backout_plan || '', b.testing_plan || '',
    b.planned_start || null, b.planned_end || null, req.user.id, b.support_group_id || null,
    b.approver_id || null, cabReq, cabReq ? 'Pending' : 'Approved', b.affected_ci_id || null
  );
  const id = Number(info.lastInsertRowid);
  if (cabReq) {
    const approver = db.prepare(`SELECT id FROM users WHERE role_code IN ('it_manager','admin') LIMIT 1`).get();
    db.prepare(`
      INSERT INTO approvals (entity_type, entity_id, entity_number, title, approval_stage, requester_id, approver_id, approver_role, status, business_justification)
      VALUES ('change', ?, ?, ?, 'CAB Approval', ?, ?, 'it_manager', 'Pending', ?)
    `).run(id, number, b.title, req.user.id, approver?.id || null, b.business_justification || b.description);
    if (approver) {
      notifyAndPush({ userId: approver.id, type: 'change', title: `CAB Approval Needed: ${number}`, message: b.title, entityType: 'change', entityId: id, entityNumber: number });
    }
  }
  logAudit({ user: req.user, action: 'CHANGE_CREATED', entityType: 'change', entityId: id, entityNumber: number, details: { change_type: changeType }, ip: req.ip });
  res.status(201).json(db.prepare(`SELECT * FROM changes WHERE id = ?`).get(id));
});

app.put('/api/changes/:id', requireAuth, requireRoles(...STAFF_ROLES), (req, res) => {
  const id = Number(req.params.id);
  const c = db.prepare(`SELECT * FROM changes WHERE id = ?`).get(id);
  if (!c) return res.status(404).json({ error: 'Change not found' });
  const b = req.body || {};
  const newStatus = b.status || c.status;
  const closedAt = newStatus === 'Closed' ? new Date().toISOString() : c.closed_at;
  db.prepare(`
    UPDATE changes SET status = ?, cab_status = ?, cab_notes = ?, risk_level = ?, implementation_plan = ?, backout_plan = ?, closed_at = ?, updated_at = datetime('now')
    WHERE id = ?
  `).run(newStatus, b.cab_status ?? c.cab_status, b.cab_notes ?? c.cab_notes, b.risk_level ?? c.risk_level, b.implementation_plan ?? c.implementation_plan, b.backout_plan ?? c.backout_plan, closedAt, id);
  logAudit({ user: req.user, action: 'CHANGE_UPDATED', entityType: 'change', entityId: id, entityNumber: c.number, details: { status: newStatus }, ip: req.ip });
  res.json(db.prepare(`SELECT * FROM changes WHERE id = ?`).get(id));
});

// =====================================================================
// ASSETS & CMDB
// =====================================================================
app.get('/api/assets', requireAuth, (req, res) => {
  const { type, status, search, scope } = req.query;
  const clauses = ['1=1'];
  const params = [];
  if (!isStaff(req.user) && !isManager(req.user) || scope === 'mine') {
    clauses.push('a.assigned_user_id = ?');
    params.push(req.user.id);
  }
  if (type && type !== 'all') { clauses.push('a.asset_type = ?'); params.push(type); }
  if (status && status !== 'all') { clauses.push('a.status = ?'); params.push(status); }
  if (search) {
    const like = `%${String(search).trim()}%`;
    clauses.push('(a.asset_tag LIKE ? OR a.name LIKE ? OR a.serial_number LIKE ? OR u.name LIKE ?)');
    params.push(like, like, like, like);
  }
  const rows = db.prepare(`
    SELECT a.*, u.name AS assigned_user_name, d.name AS department_name, l.name AS location_name,
           (SELECT COUNT(*) FROM incidents i WHERE i.asset_id = a.id) AS incident_count
    FROM assets a
    LEFT JOIN users u ON u.id = a.assigned_user_id
    LEFT JOIN departments d ON d.id = a.department_id
    LEFT JOIN locations l ON l.id = a.location_id
    WHERE ${clauses.join(' AND ')}
    ORDER BY a.id DESC
  `).all(...params);
  res.json(rows);
});

app.post('/api/assets', requireAuth, requireRoles(...STAFF_ROLES), (req, res) => {
  const b = req.body || {};
  if (!b.name || !b.asset_type) return res.status(400).json({ error: 'Asset name and type are required.' });
  const tag = nextNumber('AST');
  const info = db.prepare(`
    INSERT INTO assets (asset_tag, serial_number, name, asset_type, manufacturer, model, assigned_user_id, department_id, location_id, purchase_date, warranty_expiry, status, operating_system, installed_software, config_details)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `).run(tag, b.serial_number || `SN-${Date.now()}`, b.name, b.asset_type, b.manufacturer || '', b.model || '', b.assigned_user_id || null, b.department_id || null, b.location_id || null, b.purchase_date || null, b.warranty_expiry || null, b.status || 'In Use', b.operating_system || '', b.installed_software || '', b.config_details || '');
  const id = Number(info.lastInsertRowid);
  logAudit({ user: req.user, action: 'ASSET_CREATED', entityType: 'asset', entityId: id, entityNumber: tag, ip: req.ip });
  res.status(201).json(db.prepare(`SELECT * FROM assets WHERE id = ?`).get(id));
});

app.put('/api/assets/:id', requireAuth, requireRoles(...STAFF_ROLES), (req, res) => {
  const id = Number(req.params.id);
  const a = db.prepare(`SELECT * FROM assets WHERE id = ?`).get(id);
  if (!a) return res.status(404).json({ error: 'Asset not found' });
  const b = req.body || {};
  db.prepare(`
    UPDATE assets SET name = ?, status = ?, assigned_user_id = ?, department_id = ?, location_id = ?,
           operating_system = ?, installed_software = ?, config_details = ?, updated_at = datetime('now')
    WHERE id = ?
  `).run(b.name ?? a.name, b.status ?? a.status, b.assigned_user_id !== undefined ? b.assigned_user_id : a.assigned_user_id, b.department_id ?? a.department_id, b.location_id ?? a.location_id, b.operating_system ?? a.operating_system, b.installed_software ?? a.installed_software, b.config_details ?? a.config_details, id);
  res.json(db.prepare(`SELECT * FROM assets WHERE id = ?`).get(id));
});

app.get('/api/cmdb', requireAuth, requireRoles(...STAFF_ROLES), (_req, res) => {
  const items = db.prepare(`
    SELECT ci.*, sg.name AS owner_group_name, a.asset_tag,
           (SELECT COUNT(*) FROM incidents i WHERE i.ci_id = ci.id AND i.status NOT IN ('Resolved','Closed')) AS active_incidents,
           (SELECT COUNT(*) FROM changes c WHERE c.affected_ci_id = ci.id AND c.status NOT IN ('Closed')) AS active_changes
    FROM configuration_items ci
    LEFT JOIN support_groups sg ON sg.id = ci.owner_group_id
    LEFT JOIN assets a ON a.id = ci.asset_id
    ORDER BY ci.ci_type, ci.name
  `).all();
  const relationships = db.prepare(`
    SELECT r.*, s.name AS source_name, s.ci_code AS source_code, t.name AS target_name, t.ci_code AS target_code
    FROM ci_relationships r
    JOIN configuration_items s ON s.id = r.source_ci_id
    JOIN configuration_items t ON t.id = r.target_ci_id
  `).all();
  res.json({ items, relationships });
});

app.post('/api/cmdb/items', requireAuth, requireRoles(...STAFF_ROLES), (req, res) => {
  const b = req.body || {};
  if (!b.name || !b.ci_type) return res.status(400).json({ error: 'CI name and type are required.' });
  const code = b.ci_code || `CI-${b.ci_type.slice(0, 3).toUpperCase()}-${Math.floor(100 + Math.random() * 899)}`;
  const info = db.prepare(`
    INSERT INTO configuration_items (ci_code, name, ci_type, environment, status, criticality, owner_group_id, ip_address, version, description)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `).run(code, b.name, b.ci_type, b.environment || 'Production', b.status || 'Operational', b.criticality || 'Medium', b.owner_group_id || null, b.ip_address || '', b.version || '', b.description || '');
  res.status(201).json(db.prepare(`SELECT * FROM configuration_items WHERE id = ?`).get(Number(info.lastInsertRowid)));
});

app.post('/api/cmdb/relationships', requireAuth, requireRoles(...STAFF_ROLES), (req, res) => {
  const { source_ci_id, target_ci_id, relationship_type } = req.body || {};
  if (!source_ci_id || !target_ci_id || !relationship_type) return res.status(400).json({ error: 'Source, target, and relationship type are required.' });
  db.prepare(`INSERT OR IGNORE INTO ci_relationships (source_ci_id, target_ci_id, relationship_type) VALUES (?, ?, ?)`).run(Number(source_ci_id), Number(target_ci_id), relationship_type);
  res.status(201).json({ ok: true });
});

// =====================================================================
// KNOWLEDGE BASE
// =====================================================================
app.get('/api/kb', requireAuth, (req, res) => {
  const { category, search, status } = req.query;
  const clauses = [isStaff(req.user) ? '1=1' : "k.status = 'Published'"];
  const params = [];
  if (category && category !== 'all') { clauses.push('k.category = ?'); params.push(category); }
  if (status && status !== 'all' && isStaff(req.user)) { clauses.push('k.status = ?'); params.push(status); }
  if (search) {
    const like = `%${String(search).trim()}%`;
    clauses.push('(k.number LIKE ? OR k.title LIKE ? OR k.tags LIKE ? OR k.summary LIKE ? OR k.content LIKE ?)');
    params.push(like, like, like, like, like);
  }
  const rows = db.prepare(`
    SELECT k.*, u.name AS author_name
    FROM knowledge_articles k
    LEFT JOIN users u ON u.id = k.author_id
    WHERE ${clauses.join(' AND ')}
    ORDER BY k.views DESC, k.id DESC
  `).all(...params);
  res.json(rows);
});

app.get('/api/kb/:id', requireAuth, (req, res) => {
  const id = Number(req.params.id);
  const art = db.prepare(`SELECT k.*, u.name AS author_name FROM knowledge_articles k LEFT JOIN users u ON u.id = k.author_id WHERE k.id = ?`).get(id);
  if (!art) return res.status(404).json({ error: 'Article not found' });
  db.prepare(`UPDATE knowledge_articles SET views = views + 1 WHERE id = ?`).run(id);
  const versions = db.prepare(`SELECT v.*, u.name AS edited_by_name FROM kb_versions v LEFT JOIN users u ON u.id = v.edited_by WHERE v.article_id = ? ORDER BY v.version DESC`).all(id);
  res.json({ ...art, views: art.views + 1, versions });
});

app.post('/api/kb', requireAuth, requireRoles(...STAFF_ROLES), (req, res) => {
  const b = req.body || {};
  if (!b.title || !b.content || !b.category) return res.status(400).json({ error: 'Title, category, and content are required.' });
  const number = nextNumber('KB');
  const status = isManager(req.user) ? (b.status || 'Published') : 'Pending Approval';
  const info = db.prepare(`
    INSERT INTO knowledge_articles (number, title, category, tags, summary, content, status, version, author_id)
    VALUES (?, ?, ?, ?, ?, ?, ?, 1, ?)
  `).run(number, b.title, b.category, b.tags || '', b.summary || '', b.content, status, req.user.id);
  const id = Number(info.lastInsertRowid);
  db.prepare(`INSERT INTO kb_versions (article_id, version, title, content, edited_by, change_summary) VALUES (?, 1, ?, ?, ?, 'Initial creation')`).run(id, b.title, b.content, req.user.id);
  res.status(201).json(db.prepare(`SELECT * FROM knowledge_articles WHERE id = ?`).get(id));
});

app.put('/api/kb/:id', requireAuth, requireRoles(...STAFF_ROLES), (req, res) => {
  const id = Number(req.params.id);
  const a = db.prepare(`SELECT * FROM knowledge_articles WHERE id = ?`).get(id);
  if (!a) return res.status(404).json({ error: 'Not found' });
  const b = req.body || {};
  const nextVer = a.version + 1;
  db.prepare(`
    UPDATE knowledge_articles SET title = ?, category = ?, tags = ?, summary = ?, content = ?, status = ?, version = ?, updated_at = datetime('now')
    WHERE id = ?
  `).run(b.title ?? a.title, b.category ?? a.category, b.tags ?? a.tags, b.summary ?? a.summary, b.content ?? a.content, b.status ?? a.status, nextVer, id);
  db.prepare(`INSERT INTO kb_versions (article_id, version, title, content, edited_by, change_summary) VALUES (?, ?, ?, ?, ?, ?)`).run(id, nextVer, b.title ?? a.title, b.content ?? a.content, req.user.id, b.change_summary || 'Updated article');
  res.json(db.prepare(`SELECT * FROM knowledge_articles WHERE id = ?`).get(id));
});

app.post('/api/kb/:id/vote', requireAuth, (req, res) => {
  const id = Number(req.params.id);
  const helpful = Boolean(req.body?.helpful);
  db.prepare(`UPDATE knowledge_articles SET ${helpful ? 'helpful_count = helpful_count + 1' : 'not_helpful_count = not_helpful_count + 1'} WHERE id = ?`).run(id);
  res.json(db.prepare(`SELECT id, helpful_count, not_helpful_count FROM knowledge_articles WHERE id = ?`).get(id));
});

// =====================================================================
// COMMENTS, ATTACHMENTS & FEEDBACK
// =====================================================================
app.post('/api/comments', requireAuth, (req, res) => {
  const { entity_type, entity_id, body, is_internal } = req.body || {};
  if (!entity_type || !entity_id || !body?.trim()) return res.status(400).json({ error: 'Comment body is required.' });
  const internalFlag = is_internal && isStaff(req.user) ? 1 : 0;
  const info = db.prepare(`INSERT INTO comments (entity_type, entity_id, author_id, body, is_internal) VALUES (?, ?, ?, ?, ?)`).run(entity_type, Number(entity_id), req.user.id, body.trim(), internalFlag);
  const created = db.prepare(`
    SELECT c.*, u.name AS author_name, u.role_code AS author_role, u.avatar_color AS author_color
    FROM comments c JOIN users u ON u.id = c.author_id WHERE c.id = ?
  `).get(Number(info.lastInsertRowid));
  if (entity_type === 'incident') {
    db.prepare(`UPDATE incidents SET updated_at = datetime('now') WHERE id = ?`).run(Number(entity_id));
  }
  broadcastAll({ type: 'comment_added', entity_type, entity_id: Number(entity_id), comment: created });
  res.status(201).json(created);
});

app.post('/api/attachments', requireAuth, upload.single('file'), (req, res) => {
  if (!req.file) return res.status(400).json({ error: 'No file uploaded.' });
  const { entity_type, entity_id } = req.body || {};
  const info = db.prepare(`
    INSERT INTO attachments (entity_type, entity_id, filename, stored_name, mime_type, size_bytes, uploaded_by)
    VALUES (?, ?, ?, ?, ?, ?, ?)
  `).run(entity_type || 'incident', Number(entity_id || 0), req.file.originalname, req.file.filename, req.file.mimetype, req.file.size, req.user.id);
  res.status(201).json(db.prepare(`SELECT * FROM attachments WHERE id = ?`).get(Number(info.lastInsertRowid)));
});

app.get('/api/attachments/:id/download', requireAuth, (req, res) => {
  const att = db.prepare(`SELECT * FROM attachments WHERE id = ?`).get(Number(req.params.id));
  if (!att) return res.status(404).json({ error: 'File not found' });
  const fullPath = path.join(UPLOADS_DIR, path.basename(att.stored_name));
  if (!fs.existsSync(fullPath)) return res.status(404).json({ error: 'File missing on server' });
  res.download(fullPath, att.filename);
});

app.post('/api/feedback', requireAuth, (req, res) => {
  const { entity_type, entity_id, entity_number, rating, comment } = req.body || {};
  const r = Number(rating);
  if (!entity_type || !entity_id || r < 1 || r > 5) return res.status(400).json({ error: 'Rating between 1 and 5 is required.' });
  db.prepare(`INSERT INTO feedback (entity_type, entity_id, entity_number, user_id, rating, comment) VALUES (?, ?, ?, ?, ?, ?)`).run(entity_type, Number(entity_id), entity_number || '', req.user.id, r, comment || '');
  if (entity_type === 'incident') {
    db.prepare(`UPDATE incidents SET csat_rating = ?, csat_comment = ? WHERE id = ?`).run(r, comment || '', Number(entity_id));
  } else if (entity_type === 'request') {
    db.prepare(`UPDATE service_requests SET csat_rating = ?, csat_comment = ? WHERE id = ?`).run(r, comment || '', Number(entity_id));
  }
  logAudit({ user: req.user, action: 'FEEDBACK_SUBMITTED', entityType: entity_type, entityId: Number(entity_id), entityNumber: entity_number, details: { rating: r }, ip: req.ip });
  res.status(201).json({ ok: true, rating: r });
});

// =====================================================================
// LIVE CHAT (REST + WEBSOCKET)
// =====================================================================
app.get('/api/chat/conversations', requireAuth, (req, res) => {
  const staff = isStaff(req.user) || isManager(req.user);
  const rows = db.prepare(`
    SELECT c.*, req.name AS requester_name, req.avatar_color AS requester_color,
           ag.name AS agent_name, ag.availability AS agent_availability,
           inc.number AS incident_number,
           (SELECT body FROM chat_messages m WHERE m.conversation_id = c.id ${staff ? '' : 'AND m.is_internal = 0'} ORDER BY m.id DESC LIMIT 1) AS last_message,
           (SELECT COUNT(*) FROM chat_messages m WHERE m.conversation_id = c.id AND m.is_read = 0 AND m.sender_id != ? ${staff ? '' : 'AND m.is_internal = 0'}) AS unread_count
    FROM chat_conversations c
    LEFT JOIN users req ON req.id = c.requester_id
    LEFT JOIN users ag ON ag.id = c.assigned_agent_id
    LEFT JOIN incidents inc ON inc.id = c.incident_id
    ${staff ? '' : 'WHERE c.requester_id = ?'}
    ORDER BY c.updated_at DESC, c.id DESC
  `).all(...(staff ? [req.user.id] : [req.user.id, req.user.id]));
  res.json(rows);
});

app.post('/api/chat/conversations', requireAuth, (req, res) => {
  const { title, initial_message, incident_id, conv_type } = req.body || {};
  const agent = db.prepare(`SELECT id, name FROM users WHERE role_code = 'agent_l1' AND is_active = 1 ORDER BY CASE availability WHEN 'online' THEN 1 ELSE 2 END LIMIT 1`).get();
  const group = db.prepare(`SELECT id FROM support_groups WHERE code = 'GRP-SD'`).get();
  const info = db.prepare(`
    INSERT INTO chat_conversations (title, conv_type, requester_id, assigned_agent_id, support_group_id, incident_id, status)
    VALUES (?, ?, ?, ?, ?, ?, 'Open')
  `).run(title || 'Live IT Support Chat', conv_type || 'support', req.user.id, agent?.id || null, group?.id || null, incident_id ? Number(incident_id) : null);
  const convId = Number(info.lastInsertRowid);

  if (initial_message?.trim()) {
    db.prepare(`INSERT INTO chat_messages (conversation_id, sender_id, sender_name, sender_role, body, is_read) VALUES (?, ?, ?, ?, ?, 0)`).run(convId, req.user.id, req.user.name, req.user.role_code, initial_message.trim());
    const aiCfg = getSetting('ai_features', { ai_chatbot: true });
    if (aiCfg.ai_chatbot !== false) {
      const reply = generateAiAssistantReply(initial_message);
      db.prepare(`INSERT INTO chat_messages (conversation_id, sender_id, sender_name, sender_role, body, is_read) VALUES (?, NULL, 'NexusDesk AI Assistant', 'ai', ?, 1)`).run(convId, reply);
    }
  }
  broadcastAll({ type: 'chat_updated', conversation_id: convId });
  res.status(201).json(db.prepare(`SELECT * FROM chat_conversations WHERE id = ?`).get(convId));
});

app.get('/api/chat/conversations/:id/messages', requireAuth, (req, res) => {
  const convId = Number(req.params.id);
  const conv = db.prepare(`SELECT * FROM chat_conversations WHERE id = ?`).get(convId);
  if (!conv) return res.status(404).json({ error: 'Conversation not found' });
  const staff = isStaff(req.user) || isManager(req.user);
  if (!staff && conv.requester_id !== req.user.id) return res.status(403).json({ error: 'Forbidden' });

  db.prepare(`UPDATE chat_messages SET is_read = 1 WHERE conversation_id = ? AND sender_id != ?`).run(convId, req.user.id);
  const messages = db.prepare(`
    SELECT * FROM chat_messages
    WHERE conversation_id = ? ${staff ? '' : 'AND is_internal = 0'}
    ORDER BY id ASC
  `).all(convId);
  res.json(messages);
});

app.post('/api/chat/conversations/:id/messages', requireAuth, (req, res) => {
  const convId = Number(req.params.id);
  const { body, is_internal, ask_ai } = req.body || {};
  if (!body?.trim()) return res.status(400).json({ error: 'Message body is required.' });
  const conv = db.prepare(`SELECT * FROM chat_conversations WHERE id = ?`).get(convId);
  if (!conv) return res.status(404).json({ error: 'Conversation not found' });
  const staff = isStaff(req.user) || isManager(req.user);
  const internalFlag = is_internal && staff ? 1 : 0;

  const info = db.prepare(`
    INSERT INTO chat_messages (conversation_id, sender_id, sender_name, sender_role, body, is_internal, is_read)
    VALUES (?, ?, ?, ?, ?, ?, 0)
  `).run(convId, req.user.id, req.user.name, req.user.role_code, body.trim(), internalFlag);
  db.prepare(`UPDATE chat_conversations SET updated_at = datetime('now') WHERE id = ?`).run(convId);

  const msg = db.prepare(`SELECT * FROM chat_messages WHERE id = ?`).get(Number(info.lastInsertRowid));
  broadcastAll({ type: 'chat_message', conversation_id: convId, message: msg }, (m) => {
    if (internalFlag) return isStaff(m.user) || isManager(m.user);
    return true;
  });

  if (!internalFlag) {
    const targetUser = staff ? conv.requester_id : conv.assigned_agent_id;
    if (targetUser && targetUser !== req.user.id) {
      notifyAndPush({ userId: targetUser, type: 'chat', title: `New message from ${req.user.name}`, message: body.trim().slice(0, 100), entityType: 'chat', entityId: convId, entityNumber: conv.title });
    }
  }

  let aiMsg = null;
  if (ask_ai && !staff) {
    const reply = generateAiAssistantReply(body);
    const aiInfo = db.prepare(`INSERT INTO chat_messages (conversation_id, sender_id, sender_name, sender_role, body, is_read) VALUES (?, NULL, 'NexusDesk AI Assistant', 'ai', ?, 1)`).run(convId, reply);
    aiMsg = db.prepare(`SELECT * FROM chat_messages WHERE id = ?`).get(Number(aiInfo.lastInsertRowid));
    broadcastAll({ type: 'chat_message', conversation_id: convId, message: aiMsg });
  }
  res.status(201).json({ message: msg, aiMessage: aiMsg });
});

app.post('/api/chat/conversations/:id/convert-to-incident', requireAuth, (req, res) => {
  const convId = Number(req.params.id);
  const conv = db.prepare(`SELECT * FROM chat_conversations WHERE id = ?`).get(convId);
  if (!conv) return res.status(404).json({ error: 'Conversation not found' });
  if (conv.incident_id) {
    return res.json(db.prepare(`${incidentSelectBase()} WHERE i.id = ?`).get(conv.incident_id));
  }
  const transcript = db.prepare(`SELECT sender_name, body, created_at FROM chat_messages WHERE conversation_id = ? AND is_internal = 0 ORDER BY id ASC`).all(convId)
    .map((m) => `[${m.sender_name}]: ${m.body}`).join('\n');
  const triage = aiTriageText(`${conv.title} ${transcript}`);
  const number = nextNumber('INC');
  const { responseDue, resolutionDue } = computeSlaDueDates(triage.priority);
  const group = autoRouteGroup(triage.category, triage.priority);
  const info = db.prepare(`
    INSERT INTO incidents (number, short_description, description, requester_id, category, impact, urgency, priority, status, assigned_group_id, assigned_agent_id, escalation_level, sla_response_due, sla_resolution_due, ai_confidence)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'Assigned', ?, ?, ?, ?, ?, ?)
  `).run(number, conv.title, `Converted from Live Chat #${convId}:\n\n${transcript}`, conv.requester_id, triage.category, triage.impact, triage.urgency, triage.priority, group?.id || null, conv.assigned_agent_id || null, conv.escalation_level || 'L1', responseDue, resolutionDue, triage.confidence);
  const incId = Number(info.lastInsertRowid);
  db.prepare(`UPDATE chat_conversations SET incident_id = ?, updated_at = datetime('now') WHERE id = ?`).run(incId, convId);
  db.prepare(`INSERT INTO chat_messages (conversation_id, sender_id, sender_name, sender_role, body, is_read) VALUES (?, NULL, 'System', 'system', ?, 1)`).run(convId, `This chat has been converted to incident **${number}** with full conversation history attached.`);
  broadcastAll({ type: 'chat_updated', conversation_id: convId });
  logAudit({ user: req.user, action: 'CHAT_CONVERTED_TO_INCIDENT', entityType: 'incident', entityId: incId, entityNumber: number, ip: req.ip });
  res.status(201).json(db.prepare(`${incidentSelectBase()} WHERE i.id = ?`).get(incId));
});

app.post('/api/chat/conversations/:id/escalate', requireAuth, requireRoles(...STAFF_ROLES), (req, res) => {
  const convId = Number(req.params.id);
  const conv = db.prepare(`SELECT * FROM chat_conversations WHERE id = ?`).get(convId);
  if (!conv) return res.status(404).json({ error: 'Not found' });
  const nextLevel = conv.escalation_level === 'L1' ? 'L2' : 'L3';
  const target = db.prepare(`SELECT id, name FROM users WHERE role_code = 'engineer_l2' LIMIT 1`).get();
  db.prepare(`UPDATE chat_conversations SET escalation_level = ?, assigned_agent_id = COALESCE(?, assigned_agent_id), updated_at = datetime('now') WHERE id = ?`).run(nextLevel, target?.id || null, convId);
  db.prepare(`INSERT INTO chat_messages (conversation_id, sender_id, sender_name, sender_role, body, is_read) VALUES (?, NULL, 'System', 'system', ?, 1)`).run(convId, `Chat escalated to **${nextLevel}** support${target ? ` (${target.name})` : ''}.`);
  broadcastAll({ type: 'chat_updated', conversation_id: convId });
  res.json(db.prepare(`SELECT * FROM chat_conversations WHERE id = ?`).get(convId));
});

// =====================================================================
// NOTIFICATIONS
// =====================================================================
app.get('/api/notifications', requireAuth, (req, res) => {
  const items = db.prepare(`SELECT * FROM notifications WHERE user_id = ? ORDER BY id DESC LIMIT 30`).all(req.user.id);
  const unread = db.prepare(`SELECT COUNT(*) AS c FROM notifications WHERE user_id = ? AND is_read = 0`).get(req.user.id).c;
  res.json({ items, unread });
});

app.put('/api/notifications/:id/read', requireAuth, (req, res) => {
  db.prepare(`UPDATE notifications SET is_read = 1 WHERE id = ? AND user_id = ?`).run(Number(req.params.id), req.user.id);
  res.json({ ok: true });
});

app.post('/api/notifications/read-all', requireAuth, (req, res) => {
  db.prepare(`UPDATE notifications SET is_read = 1 WHERE user_id = ?`).run(req.user.id);
  res.json({ ok: true });
});

app.get('/api/notification-preferences', requireAuth, (req, res) => {
  db.prepare(`INSERT OR IGNORE INTO notification_preferences (user_id) VALUES (?)`).run(req.user.id);
  res.json(db.prepare(`SELECT * FROM notification_preferences WHERE user_id = ?`).get(req.user.id));
});

app.put('/api/notification-preferences', requireAuth, (req, res) => {
  const b = req.body || {};
  db.prepare(`
    UPDATE notification_preferences SET
      email_enabled = ?, in_app_enabled = ?, ticket_assigned = ?, status_changed = ?,
      sla_breach = ?, approval_alerts = ?, chat_messages = ?, daily_summary = ?
    WHERE user_id = ?
  `).run(b.email_enabled ? 1 : 0, b.in_app_enabled ? 1 : 0, b.ticket_assigned ? 1 : 0, b.status_changed ? 1 : 0, b.sla_breach ? 1 : 0, b.approval_alerts ? 1 : 0, b.chat_messages ? 1 : 0, b.daily_summary ? 1 : 0, req.user.id);
  res.json(db.prepare(`SELECT * FROM notification_preferences WHERE user_id = ?`).get(req.user.id));
});

// =====================================================================
// EXECUTIVE & MANAGEMENT ANALYTICS
// =====================================================================
app.get('/api/analytics', requireAuth, requireRoles(...MANAGER_ROLES, ...STAFF_ROLES), (req, res) => {
  const { department_id, group_id } = req.query;
  const incClauses = ['1=1'];
  const incParams = [];
  if (department_id && department_id !== 'all') { incClauses.push('i.department_id = ?'); incParams.push(Number(department_id)); }
  if (group_id && group_id !== 'all') { incClauses.push('i.assigned_group_id = ?'); incParams.push(Number(group_id)); }

  const incidents = db.prepare(`
    SELECT i.*, d.name AS department_name, sg.name AS group_name
    FROM incidents i
    LEFT JOIN departments d ON d.id = i.department_id
    LEFT JOIN support_groups sg ON sg.id = i.assigned_group_id
    WHERE ${incClauses.join(' AND ')}
  `).all(...incParams);

  const totalRequests = db.prepare(`SELECT COUNT(*) AS c FROM service_requests`).get().c;
  const totalProblems = db.prepare(`SELECT COUNT(*) AS c FROM problems`).get().c;
  const totalChanges = db.prepare(`SELECT COUNT(*) AS c FROM changes`).get().c;
  const emergencyChanges = db.prepare(`SELECT COUNT(*) AS c FROM changes WHERE change_type = 'Emergency'`).get().c;
  const successfulChanges = db.prepare(`SELECT COUNT(*) AS c FROM changes WHERE cab_status = 'Approved' OR status = 'Closed'`).get().c;

  const breachedCount = incidents.filter((i) => checkSlaBreach(i)).length;
  const withinSla = Math.max(0, incidents.length - breachedCount);
  const slaCompliance = incidents.length ? Math.round((withinSla / incidents.length) * 100) : 100;
  const reopenedCount = incidents.filter((i) => i.reopen_count > 0).length;
  const resolvedCount = incidents.filter((i) => ['Resolved', 'Closed'].includes(i.status)).length;
  const fcrPct = resolvedCount ? Math.round(((resolvedCount - Math.min(resolvedCount, reopenedCount)) / resolvedCount) * 100) : 92;

  const csatRows = db.prepare(`SELECT AVG(rating) AS avg_r, COUNT(*) AS cnt FROM feedback`).get();
  const avgCsat = csatRows.avg_r ? Number(csatRows.avg_r.toFixed(2)) : 4.7;

  const countBy = (arr, keyFn) => {
    const map = {};
    for (const item of arr) {
      const k = keyFn(item) || 'Unassigned';
      map[k] = (map[k] || 0) + 1;
    }
    return Object.entries(map).map(([name, value]) => ({ name, value })).sort((a, b) => b.value - a.value);
  };

  const priorityOrder = ['P1', 'P2', 'P3', 'P4'];
  const byPriority = priorityOrder.map((p) => {
    const count = incidents.filter((i) => i.priority === p).length;
    return { name: p, count, pct: incidents.length ? Math.round((count / incidents.length) * 100) : 0 };
  });

  const agentProductivity = db.prepare(`
    SELECT u.name, u.role_code,
           SUM(CASE WHEN i.status IN ('Resolved','Closed') THEN 1 ELSE 0 END) AS resolved,
           SUM(CASE WHEN i.status NOT IN ('Resolved','Closed') THEN 1 ELSE 0 END) AS active
    FROM users u
    LEFT JOIN incidents i ON i.assigned_agent_id = u.id
    WHERE u.role_code IN ('agent_l1','engineer_l2')
    GROUP BY u.id
    ORDER BY resolved DESC
  `).all();

  const requestsByCategory = db.prepare(`SELECT category AS name, COUNT(*) AS value FROM service_requests GROUP BY category ORDER BY value DESC`).all();

  // Monthly trend summary
  const monthlyTrend = [
    { month: 'Jul', incidents: 28, requests: 44, resolved: 26 },
    { month: 'Aug', incidents: 34, requests: 52, resolved: 33 },
    { month: 'Sep', incidents: 29, requests: 49, resolved: 28 },
    { month: 'Oct', incidents: 38, requests: 61, resolved: 36 },
    { month: 'Nov', incidents: 31, requests: 58, resolved: 30 },
    { month: 'Dec', incidents: incidents.length, requests: totalRequests, resolved: resolvedCount },
  ];

  res.json({
    kpis: {
      serviceRequests: totalRequests,
      incidents: incidents.length,
      problems: totalProblems,
      changes: totalChanges,
      resolvedWithinSla: withinSla,
      slaBreaches: breachedCount,
      slaCompliance,
      emergencyChanges,
      changeSuccessRate: totalChanges ? Math.round((successfulChanges / totalChanges) * 100) : 100,
      avgResponseMinutes: 24,
      avgResolutionHours: 4.6,
      fcrPct,
      reopenedCount,
      avgCsat,
      csatResponses: csatRows.cnt || 0,
    },
    byPriority,
    byCategory: countBy(incidents, (i) => i.category),
    byDepartment: countBy(incidents, (i) => i.department_name),
    bySupportGroup: countBy(incidents, (i) => i.group_name),
    requestsByCategory,
    agentProductivity,
    monthlyTrend,
  });
});

// =====================================================================
// ADMINISTRATION: USERS, DEPARTMENTS, SLAs, SETTINGS, AUDIT LOGS
// =====================================================================
app.get('/api/admin/users', requireAuth, requireRoles(...ADMIN_ROLES), (_req, res) => {
  const rows = db.prepare(`
    SELECT u.id, u.employee_id, u.name, u.email, u.role_code, r.name AS role_name,
           u.department_id, d.name AS department_name, u.location_id, l.name AS location_name,
           u.job_title, u.phone, u.avatar_color, u.availability, u.is_active, u.mfa_enabled, u.last_login_at
    FROM users u
    LEFT JOIN roles r ON r.code = u.role_code
    LEFT JOIN departments d ON d.id = u.department_id
    LEFT JOIN locations l ON l.id = u.location_id
    ORDER BY u.id ASC
  `).all();
  res.json(rows);
});

app.post('/api/admin/users', requireAuth, requireRoles(...ADMIN_ROLES), (req, res) => {
  const b = req.body || {};
  if (!b.name || !b.email || !b.role_code) return res.status(400).json({ error: 'Name, email, and role are required.' });
  const empId = b.employee_id || `EMP${Math.floor(1100 + Math.random() * 8800)}`;
  const colors = ['#2563EB', '#059669', '#7C3AED', '#D97706', '#0EA5E9', '#EC4899'];
  const color = colors[Math.floor(Math.random() * colors.length)];
  try {
    const info = db.prepare(`
      INSERT INTO users (employee_id, name, email, password_hash, role_code, department_id, location_id, job_title, phone, avatar_color, is_active, mfa_enabled)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1, ?)
    `).run(empId, b.name.trim(), b.email.trim().toLowerCase(), hashPassword(b.password || 'Password@123'), b.role_code, b.department_id ? Number(b.department_id) : null, b.location_id ? Number(b.location_id) : null, b.job_title || '', b.phone || '', color, b.mfa_enabled ? 1 : 0);
    const id = Number(info.lastInsertRowid);
    db.prepare(`INSERT OR IGNORE INTO notification_preferences (user_id) VALUES (?)`).run(id);
    logAudit({ user: req.user, action: 'USER_CREATED', entityType: 'user', entityId: id, entityNumber: empId, details: { email: b.email, role: b.role_code }, ip: req.ip });
    res.status(201).json(getUserById(id));
  } catch (err) {
    res.status(400).json({ error: err.message.includes('UNIQUE') ? 'Email or Employee ID already exists.' : err.message });
  }
});

app.put('/api/admin/users/:id', requireAuth, requireRoles(...ADMIN_ROLES), (req, res) => {
  const id = Number(req.params.id);
  const existing = db.prepare(`SELECT * FROM users WHERE id = ?`).get(id);
  if (!existing) return res.status(404).json({ error: 'User not found' });
  const b = req.body || {};
  db.prepare(`
    UPDATE users SET name = ?, role_code = ?, department_id = ?, job_title = ?, is_active = ?, mfa_enabled = ?
    WHERE id = ?
  `).run(b.name ?? existing.name, b.role_code ?? existing.role_code, b.department_id ?? existing.department_id, b.job_title ?? existing.job_title, b.is_active !== undefined ? (b.is_active ? 1 : 0) : existing.is_active, b.mfa_enabled !== undefined ? (b.mfa_enabled ? 1 : 0) : existing.mfa_enabled, id);
  logAudit({ user: req.user, action: 'USER_UPDATED', entityType: 'user', entityId: id, entityNumber: existing.employee_id, details: { role: b.role_code }, ip: req.ip });
  res.json(getUserById(id));
});

app.post('/api/admin/departments', requireAuth, requireRoles(...ADMIN_ROLES), (req, res) => {
  const b = req.body || {};
  if (!b.name || !b.code) return res.status(400).json({ error: 'Name and code are required.' });
  const info = db.prepare(`INSERT INTO departments (name, code, description, cost_center) VALUES (?, ?, ?, ?)`).run(b.name, b.code.toUpperCase(), b.description || '', b.cost_center || '');
  res.status(201).json(db.prepare(`SELECT * FROM departments WHERE id = ?`).get(Number(info.lastInsertRowid)));
});

app.put('/api/admin/sla/:priority', requireAuth, requireRoles(...ADMIN_ROLES), (req, res) => {
  const { response_minutes, resolution_minutes, business_hours_only, escalation_after_pct } = req.body || {};
  db.prepare(`
    UPDATE sla_policies SET response_minutes = ?, resolution_minutes = ?, business_hours_only = ?, escalation_after_pct = ?
    WHERE priority = ?
  `).run(Number(response_minutes), Number(resolution_minutes), business_hours_only ? 1 : 0, Number(escalation_after_pct || 80), req.params.priority);
  logAudit({ user: req.user, action: 'SLA_UPDATED', entityType: 'sla', entityNumber: req.params.priority, details: req.body, ip: req.ip });
  res.json(db.prepare(`SELECT * FROM sla_policies WHERE priority = ?`).get(req.params.priority));
});

app.put('/api/admin/settings/:key', requireAuth, requireRoles(...ADMIN_ROLES), (req, res) => {
  const key = req.params.key;
  db.prepare(`INSERT OR REPLACE INTO app_settings (key, value_json, updated_at) VALUES (?, ?, datetime('now'))`).run(key, JSON.stringify(req.body || {}));
  logAudit({ user: req.user, action: 'SETTINGS_UPDATED', entityType: 'settings', entityNumber: key, details: req.body, ip: req.ip });
  res.json({ key, value: req.body });
});

app.get('/api/admin/audit-logs', requireAuth, requireRoles(...ADMIN_ROLES), (req, res) => {
  const limit = Math.min(200, Number(req.query.limit || 100));
  res.json(db.prepare(`SELECT * FROM audit_logs ORDER BY id DESC LIMIT ?`).all(limit));
});

// =====================================================================
// SERVE BUILT FRONTEND
// =====================================================================
const frontendDist = path.resolve(__dirname, '../../frontend/dist');
if (fs.existsSync(frontendDist)) {
  app.use(express.static(frontendDist));
  app.get('*', (req, res, next) => {
    if (req.path.startsWith('/api') || req.path.startsWith('/ws')) return next();
    res.sendFile(path.join(frontendDist, 'index.html'));
  });
}

// Global error handler
app.use((err, _req, res, _next) => {
  console.error('API Error:', err.message);
  res.status(err.status || 400).json({ error: err.message || 'Unexpected server error' });
});

const PORT = Number(process.env.PORT || 4000);
server.listen(PORT, () => {
  console.log(`NexusDesk ITSM Server listening on http://localhost:${PORT}`);
});
