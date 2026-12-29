import { DatabaseSync } from 'node:sqlite';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

export const DATA_DIR = path.resolve(__dirname, '../data');
export const UPLOADS_DIR = path.resolve(__dirname, '../uploads');
export const DB_PATH = path.join(DATA_DIR, 'itsm.db');

fs.mkdirSync(DATA_DIR, { recursive: true });
fs.mkdirSync(UPLOADS_DIR, { recursive: true });

export const db = new DatabaseSync(DB_PATH);

db.exec('PRAGMA journal_mode = WAL;');
db.exec('PRAGMA foreign_keys = ON;');

export function initSchema() {
  db.exec(`
    CREATE TABLE IF NOT EXISTS departments (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT NOT NULL UNIQUE,
      code TEXT NOT NULL UNIQUE,
      description TEXT,
      cost_center TEXT,
      created_at TEXT DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS locations (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT NOT NULL UNIQUE,
      city TEXT,
      country TEXT,
      timezone TEXT DEFAULT 'UTC'
    );

    CREATE TABLE IF NOT EXISTS roles (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      code TEXT NOT NULL UNIQUE,
      name TEXT NOT NULL,
      description TEXT,
      permissions_json TEXT NOT NULL DEFAULT '[]'
    );

    CREATE TABLE IF NOT EXISTS users (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      employee_id TEXT NOT NULL UNIQUE,
      name TEXT NOT NULL,
      email TEXT NOT NULL UNIQUE,
      password_hash TEXT NOT NULL,
      role_code TEXT NOT NULL,
      department_id INTEGER REFERENCES departments(id),
      location_id INTEGER REFERENCES locations(id),
      job_title TEXT,
      phone TEXT,
      avatar_color TEXT DEFAULT '#2563EB',
      availability TEXT DEFAULT 'online',
      is_active INTEGER DEFAULT 1,
      mfa_enabled INTEGER DEFAULT 0,
      last_login_at TEXT,
      created_at TEXT DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS support_groups (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT NOT NULL UNIQUE,
      code TEXT NOT NULL UNIQUE,
      tier TEXT DEFAULT 'L1',
      department_id INTEGER REFERENCES departments(id),
      email TEXT,
      description TEXT,
      lead_user_id INTEGER REFERENCES users(id)
    );

    CREATE TABLE IF NOT EXISTS support_group_members (
      group_id INTEGER NOT NULL REFERENCES support_groups(id) ON DELETE CASCADE,
      user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      PRIMARY KEY (group_id, user_id)
    );

    CREATE TABLE IF NOT EXISTS counters (
      prefix TEXT PRIMARY KEY,
      value INTEGER NOT NULL DEFAULT 100
    );

    CREATE TABLE IF NOT EXISTS sla_policies (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      priority TEXT NOT NULL UNIQUE,
      label TEXT NOT NULL,
      response_minutes INTEGER NOT NULL,
      resolution_minutes INTEGER NOT NULL,
      business_hours_only INTEGER DEFAULT 1,
      escalation_after_pct INTEGER DEFAULT 80,
      color TEXT DEFAULT '#2563EB'
    );

    CREATE TABLE IF NOT EXISTS business_calendars (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT NOT NULL,
      timezone TEXT DEFAULT 'Asia/Kolkata',
      work_days TEXT DEFAULT 'Mon,Tue,Wed,Thu,Fri',
      start_hour TEXT DEFAULT '09:00',
      end_hour TEXT DEFAULT '18:00',
      holidays_json TEXT DEFAULT '[]',
      is_default INTEGER DEFAULT 1
    );

    CREATE TABLE IF NOT EXISTS app_settings (
      key TEXT PRIMARY KEY,
      value_json TEXT NOT NULL,
      updated_at TEXT DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS catalogue_items (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      code TEXT NOT NULL UNIQUE,
      name TEXT NOT NULL,
      department_scope TEXT DEFAULT 'IT',
      category TEXT NOT NULL,
      request_type TEXT NOT NULL,
      short_description TEXT NOT NULL,
      description TEXT,
      icon TEXT DEFAULT 'Package',
      cost_label TEXT DEFAULT 'Standard',
      sla_hours INTEGER DEFAULT 24,
      requires_manager_approval INTEGER DEFAULT 0,
      requires_it_approval INTEGER DEFAULT 0,
      support_group_id INTEGER REFERENCES support_groups(id),
      is_active INTEGER DEFAULT 1,
      popularity INTEGER DEFAULT 0,
      form_schema_json TEXT DEFAULT '{}'
    );

    CREATE TABLE IF NOT EXISTS assets (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      asset_tag TEXT NOT NULL UNIQUE,
      serial_number TEXT UNIQUE,
      name TEXT NOT NULL,
      asset_type TEXT NOT NULL,
      manufacturer TEXT,
      model TEXT,
      assigned_user_id INTEGER REFERENCES users(id),
      department_id INTEGER REFERENCES departments(id),
      location_id INTEGER REFERENCES locations(id),
      purchase_date TEXT,
      warranty_expiry TEXT,
      status TEXT DEFAULT 'In Use',
      operating_system TEXT,
      installed_software TEXT,
      config_details TEXT,
      created_at TEXT DEFAULT (datetime('now')),
      updated_at TEXT DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS configuration_items (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      ci_code TEXT NOT NULL UNIQUE,
      name TEXT NOT NULL,
      ci_type TEXT NOT NULL,
      environment TEXT DEFAULT 'Production',
      status TEXT DEFAULT 'Operational',
      criticality TEXT DEFAULT 'High',
      owner_group_id INTEGER REFERENCES support_groups(id),
      asset_id INTEGER REFERENCES assets(id),
      ip_address TEXT,
      version TEXT,
      description TEXT,
      created_at TEXT DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS ci_relationships (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      source_ci_id INTEGER NOT NULL REFERENCES configuration_items(id) ON DELETE CASCADE,
      target_ci_id INTEGER NOT NULL REFERENCES configuration_items(id) ON DELETE CASCADE,
      relationship_type TEXT NOT NULL,
      UNIQUE (source_ci_id, target_ci_id, relationship_type)
    );

    CREATE TABLE IF NOT EXISTS problems (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      number TEXT NOT NULL UNIQUE,
      title TEXT NOT NULL,
      description TEXT,
      status TEXT DEFAULT 'New',
      priority TEXT DEFAULT 'P3',
      category TEXT,
      owner_id INTEGER REFERENCES users(id),
      support_group_id INTEGER REFERENCES support_groups(id),
      is_known_error INTEGER DEFAULT 0,
      root_cause TEXT,
      workaround TEXT,
      permanent_resolution TEXT,
      affected_ci_id INTEGER REFERENCES configuration_items(id),
      created_at TEXT DEFAULT (datetime('now')),
      updated_at TEXT DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS incidents (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      number TEXT NOT NULL UNIQUE,
      short_description TEXT NOT NULL,
      description TEXT NOT NULL,
      requester_id INTEGER NOT NULL REFERENCES users(id),
      department_id INTEGER REFERENCES departments(id),
      location_id INTEGER REFERENCES locations(id),
      affected_service TEXT,
      category TEXT NOT NULL,
      subcategory TEXT,
      impact TEXT NOT NULL DEFAULT 'Medium',
      urgency TEXT NOT NULL DEFAULT 'Medium',
      priority TEXT NOT NULL DEFAULT 'P3',
      affected_users TEXT DEFAULT 'Single User',
      business_impact TEXT,
      contact_info TEXT,
      status TEXT NOT NULL DEFAULT 'New',
      is_major INTEGER DEFAULT 0,
      assigned_group_id INTEGER REFERENCES support_groups(id),
      assigned_agent_id INTEGER REFERENCES users(id),
      parent_incident_id INTEGER REFERENCES incidents(id),
      problem_id INTEGER REFERENCES problems(id),
      asset_id INTEGER REFERENCES assets(id),
      ci_id INTEGER REFERENCES configuration_items(id),
      escalation_level TEXT DEFAULT 'L1',
      sla_response_due TEXT,
      sla_resolution_due TEXT,
      sla_responded_at TEXT,
      sla_resolved_at TEXT,
      sla_paused INTEGER DEFAULT 0,
      sla_paused_at TEXT,
      sla_breached INTEGER DEFAULT 0,
      root_cause TEXT,
      resolution_code TEXT,
      resolution_notes TEXT,
      reopen_count INTEGER DEFAULT 0,
      csat_rating INTEGER,
      csat_comment TEXT,
      ai_confidence REAL,
      created_at TEXT DEFAULT (datetime('now')),
      updated_at TEXT DEFAULT (datetime('now')),
      closed_at TEXT
    );

    CREATE TABLE IF NOT EXISTS service_requests (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      number TEXT NOT NULL UNIQUE,
      catalogue_item_id INTEGER REFERENCES catalogue_items(id),
      request_type TEXT NOT NULL,
      department_scope TEXT DEFAULT 'IT',
      category TEXT NOT NULL,
      title TEXT NOT NULL,
      description TEXT NOT NULL,
      business_justification TEXT,
      requester_id INTEGER NOT NULL REFERENCES users(id),
      requested_for_id INTEGER REFERENCES users(id),
      department_id INTEGER REFERENCES departments(id),
      priority TEXT DEFAULT 'P3',
      status TEXT NOT NULL DEFAULT 'Submitted',
      approval_status TEXT DEFAULT 'Not Required',
      assigned_group_id INTEGER REFERENCES support_groups(id),
      assigned_agent_id INTEGER REFERENCES users(id),
      target_date TEXT,
      sla_due_at TEXT,
      sla_breached INTEGER DEFAULT 0,
      details_json TEXT DEFAULT '{}',
      fulfilment_notes TEXT,
      csat_rating INTEGER,
      csat_comment TEXT,
      created_at TEXT DEFAULT (datetime('now')),
      updated_at TEXT DEFAULT (datetime('now')),
      completed_at TEXT
    );

    CREATE TABLE IF NOT EXISTS changes (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      number TEXT NOT NULL UNIQUE,
      title TEXT NOT NULL,
      description TEXT NOT NULL,
      change_type TEXT NOT NULL DEFAULT 'Normal',
      status TEXT NOT NULL DEFAULT 'Draft',
      priority TEXT DEFAULT 'P3',
      risk_level TEXT DEFAULT 'Medium',
      business_justification TEXT,
      impact_analysis TEXT,
      implementation_plan TEXT,
      backout_plan TEXT,
      testing_plan TEXT,
      planned_start TEXT,
      planned_end TEXT,
      owner_id INTEGER REFERENCES users(id),
      support_group_id INTEGER REFERENCES support_groups(id),
      approver_id INTEGER REFERENCES users(id),
      cab_required INTEGER DEFAULT 1,
      cab_status TEXT DEFAULT 'Pending',
      cab_notes TEXT,
      affected_ci_id INTEGER REFERENCES configuration_items(id),
      created_at TEXT DEFAULT (datetime('now')),
      updated_at TEXT DEFAULT (datetime('now')),
      closed_at TEXT
    );

    CREATE TABLE IF NOT EXISTS approvals (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      entity_type TEXT NOT NULL,
      entity_id INTEGER NOT NULL,
      entity_number TEXT NOT NULL,
      title TEXT NOT NULL,
      approval_stage TEXT NOT NULL DEFAULT 'Manager Approval',
      requester_id INTEGER REFERENCES users(id),
      approver_id INTEGER REFERENCES users(id),
      approver_role TEXT,
      status TEXT NOT NULL DEFAULT 'Pending',
      business_justification TEXT,
      decision_comments TEXT,
      decided_at TEXT,
      created_at TEXT DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS comments (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      entity_type TEXT NOT NULL,
      entity_id INTEGER NOT NULL,
      author_id INTEGER NOT NULL REFERENCES users(id),
      body TEXT NOT NULL,
      is_internal INTEGER DEFAULT 0,
      created_at TEXT DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS attachments (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      entity_type TEXT NOT NULL,
      entity_id INTEGER NOT NULL,
      filename TEXT NOT NULL,
      stored_name TEXT NOT NULL,
      mime_type TEXT,
      size_bytes INTEGER,
      uploaded_by INTEGER REFERENCES users(id),
      created_at TEXT DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS knowledge_articles (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      number TEXT NOT NULL UNIQUE,
      title TEXT NOT NULL,
      category TEXT NOT NULL,
      tags TEXT DEFAULT '',
      summary TEXT,
      content TEXT NOT NULL,
      status TEXT DEFAULT 'Published',
      version INTEGER DEFAULT 1,
      author_id INTEGER REFERENCES users(id),
      approver_id INTEGER REFERENCES users(id),
      views INTEGER DEFAULT 0,
      helpful_count INTEGER DEFAULT 0,
      not_helpful_count INTEGER DEFAULT 0,
      created_at TEXT DEFAULT (datetime('now')),
      updated_at TEXT DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS kb_versions (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      article_id INTEGER NOT NULL REFERENCES knowledge_articles(id) ON DELETE CASCADE,
      version INTEGER NOT NULL,
      title TEXT NOT NULL,
      content TEXT NOT NULL,
      edited_by INTEGER REFERENCES users(id),
      change_summary TEXT,
      created_at TEXT DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS chat_conversations (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      title TEXT NOT NULL,
      conv_type TEXT DEFAULT 'support',
      requester_id INTEGER NOT NULL REFERENCES users(id),
      assigned_agent_id INTEGER REFERENCES users(id),
      support_group_id INTEGER REFERENCES support_groups(id),
      incident_id INTEGER REFERENCES incidents(id),
      status TEXT DEFAULT 'Open',
      escalation_level TEXT DEFAULT 'L1',
      created_at TEXT DEFAULT (datetime('now')),
      updated_at TEXT DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS chat_messages (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      conversation_id INTEGER NOT NULL REFERENCES chat_conversations(id) ON DELETE CASCADE,
      sender_id INTEGER REFERENCES users(id),
      sender_name TEXT NOT NULL,
      sender_role TEXT NOT NULL,
      body TEXT NOT NULL,
      is_internal INTEGER DEFAULT 0,
      is_read INTEGER DEFAULT 0,
      attachment_url TEXT,
      attachment_name TEXT,
      created_at TEXT DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS notifications (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      type TEXT NOT NULL,
      title TEXT NOT NULL,
      message TEXT NOT NULL,
      entity_type TEXT,
      entity_id INTEGER,
      entity_number TEXT,
      is_read INTEGER DEFAULT 0,
      created_at TEXT DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS notification_preferences (
      user_id INTEGER PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
      email_enabled INTEGER DEFAULT 1,
      in_app_enabled INTEGER DEFAULT 1,
      ticket_assigned INTEGER DEFAULT 1,
      status_changed INTEGER DEFAULT 1,
      sla_breach INTEGER DEFAULT 1,
      approval_alerts INTEGER DEFAULT 1,
      chat_messages INTEGER DEFAULT 1,
      daily_summary INTEGER DEFAULT 1
    );

    CREATE TABLE IF NOT EXISTS audit_logs (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id INTEGER REFERENCES users(id),
      user_name TEXT,
      action TEXT NOT NULL,
      entity_type TEXT,
      entity_id INTEGER,
      entity_number TEXT,
      details TEXT,
      ip_address TEXT,
      created_at TEXT DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS feedback (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      entity_type TEXT NOT NULL,
      entity_id INTEGER NOT NULL,
      entity_number TEXT NOT NULL,
      user_id INTEGER NOT NULL REFERENCES users(id),
      rating INTEGER NOT NULL CHECK(rating >= 1 AND rating <= 5),
      comment TEXT,
      created_at TEXT DEFAULT (datetime('now'))
    );

    CREATE INDEX IF NOT EXISTS idx_incidents_status ON incidents(status);
    CREATE INDEX IF NOT EXISTS idx_incidents_priority ON incidents(priority);
    CREATE INDEX IF NOT EXISTS idx_incidents_requester ON incidents(requester_id);
    CREATE INDEX IF NOT EXISTS idx_incidents_agent ON incidents(assigned_agent_id);
    CREATE INDEX IF NOT EXISTS idx_incidents_group ON incidents(assigned_group_id);
    CREATE INDEX IF NOT EXISTS idx_requests_status ON service_requests(status);
    CREATE INDEX IF NOT EXISTS idx_requests_requester ON service_requests(requester_id);
    CREATE INDEX IF NOT EXISTS idx_approvals_status ON approvals(status);
    CREATE INDEX IF NOT EXISTS idx_approvals_approver ON approvals(approver_id);
    CREATE INDEX IF NOT EXISTS idx_comments_entity ON comments(entity_type, entity_id);
    CREATE INDEX IF NOT EXISTS idx_notifications_user ON notifications(user_id, is_read);
    CREATE INDEX IF NOT EXISTS idx_chat_messages_conv ON chat_messages(conversation_id);
    CREATE INDEX IF NOT EXISTS idx_audit_entity ON audit_logs(entity_type, entity_id);
  `);
}

export function nextNumber(prefix) {
  db.prepare(`INSERT OR IGNORE INTO counters (prefix, value) VALUES (?, 100)`).run(prefix);
  db.prepare(`UPDATE counters SET value = value + 1 WHERE prefix = ?`).run(prefix);
  const row = db.prepare(`SELECT value FROM counters WHERE prefix = ?`).get(prefix);
  return `${prefix}${String(row.value).padStart(6, '0')}`;
}

export function logAudit({ user, action, entityType, entityId, entityNumber, details, ip }) {
  try {
    db.prepare(`
      INSERT INTO audit_logs (user_id, user_name, action, entity_type, entity_id, entity_number, details, ip_address)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?)
    `).run(
      user?.id ?? null,
      user?.name ?? 'System',
      action,
      entityType ?? null,
      entityId ?? null,
      entityNumber ?? null,
      typeof details === 'string' ? details : JSON.stringify(details ?? {}),
      ip ?? '127.0.0.1'
    );
  } catch (err) {
    console.error('Audit log error:', err.message);
  }
}

export function createNotification({ userId, type, title, message, entityType, entityId, entityNumber }) {
  if (!userId) return null;
  const info = db.prepare(`
    INSERT INTO notifications (user_id, type, title, message, entity_type, entity_id, entity_number)
    VALUES (?, ?, ?, ?, ?, ?, ?)
  `).run(userId, type, title, message, entityType ?? null, entityId ?? null, entityNumber ?? null);
  return db.prepare(`SELECT * FROM notifications WHERE id = ?`).get(Number(info.lastInsertRowid));
}
