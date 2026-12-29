import { db } from './db.js';

// ITIL Impact x Urgency -> Priority Matrix
export function calculatePriority(impact, urgency) {
  const i = String(impact || 'Medium').toLowerCase();
  const u = String(urgency || 'Medium').toLowerCase();
  if (i === 'high' && u === 'high') return 'P1';
  if ((i === 'high' && u === 'medium') || (i === 'medium' && u === 'high')) return 'P2';
  if ((i === 'high' && u === 'low') || (i === 'low' && u === 'high')) return 'P3';
  if (i === 'medium' && u === 'medium') return 'P3';
  return 'P4';
}

export function computeSlaDueDates(priority, fromDate = new Date()) {
  const policy = db.prepare(`SELECT * FROM sla_policies WHERE priority = ?`).get(priority) || {
    response_minutes: 240,
    resolution_minutes: 1440,
  };
  const responseDue = new Date(fromDate.getTime() + policy.response_minutes * 60 * 1000).toISOString();
  const resolutionDue = new Date(fromDate.getTime() + policy.resolution_minutes * 60 * 1000).toISOString();
  return { responseDue, resolutionDue, policy };
}

export function checkSlaBreach(record) {
  if (!record) return false;
  if (['Resolved', 'Closed', 'Completed', 'Cancelled'].includes(record.status)) {
    if (record.sla_resolved_at && record.sla_resolution_due) {
      return new Date(record.sla_resolved_at).getTime() > new Date(record.sla_resolution_due).getTime();
    }
    return Boolean(record.sla_breached);
  }
  if (record.sla_paused) return false;
  const due = record.sla_resolution_due || record.sla_due_at;
  if (!due) return false;
  return Date.now() > new Date(due).getTime();
}

const CATEGORY_GROUP_MAP = {
  'Hardware Failure': 'GRP-EUC',
  'Printer Issues': 'GRP-EUC',
  'Operating System Issues': 'GRP-EUC',
  'Software Issues': 'GRP-SD',
  'Email Issues': 'GRP-SD',
  'Microsoft 365 Issues': 'GRP-SD',
  'Other IT Issues': 'GRP-SD',
  'Network Connectivity': 'GRP-NET',
  'VPN Issues': 'GRP-NET',
  'Server Issues': 'GRP-INFRA',
  'Database Issues': 'GRP-INFRA',
  'Performance Issues': 'GRP-INFRA',
  'Application Errors': 'GRP-APP',
  'Security Incidents': 'GRP-SEC',
};

export function autoRouteGroup(category, priority) {
  let code = CATEGORY_GROUP_MAP[category] || 'GRP-SD';
  if (priority === 'P1' && code === 'GRP-SD') {
    code = 'GRP-INFRA';
  }
  const group = db.prepare(`SELECT * FROM support_groups WHERE code = ?`).get(code)
    || db.prepare(`SELECT * FROM support_groups LIMIT 1`).get();
  return group;
}

export function pickRoundRobinAgent(groupId) {
  if (!groupId) return null;
  const members = db.prepare(`
    SELECT u.id, u.name,
           (SELECT COUNT(*) FROM incidents i WHERE i.assigned_agent_id = u.id AND i.status NOT IN ('Resolved','Closed')) AS open_count
    FROM support_group_members sgm
    JOIN users u ON u.id = sgm.user_id
    WHERE sgm.group_id = ? AND u.is_active = 1
    ORDER BY open_count ASC, u.id ASC
    LIMIT 1
  `).get(groupId);
  return members || null;
}

export function aiTriageText(text = '') {
  const lower = String(text).toLowerCase();
  let category = 'Other IT Issues';
  let impact = 'Low';
  let urgency = 'Medium';
  let confidence = 0.72;
  let suggestedResolution = 'Check the relevant knowledge base article and gather error screenshots.';

  const rules = [
    { keys: ['vpn', 'cisco anyconnect', 'globalprotect', 'remote tunnel'], category: 'VPN Issues', impact: 'Medium', urgency: 'High', conf: 0.94, tip: 'Reset the VPN profile cache, verify MFA token sync, and test UDP/443 connectivity.' },
    { keys: ['wifi', 'wi-fi', 'network', 'ethernet', 'dns', 'no internet', 'packet loss', 'lan'], category: 'Network Connectivity', impact: 'Medium', urgency: 'High', conf: 0.91, tip: 'Flush DNS cache (`ipconfig /flushdns`), renew DHCP lease, and verify switch port status.' },
    { keys: ['outlook', 'email', 'mailbox', 'smtp', 'exchange', 'bounce'], category: 'Email Issues', impact: 'Medium', urgency: 'Medium', conf: 0.92, tip: 'Recreate the Outlook OST profile, confirm Exchange Online service health, and verify mailbox quota.' },
    { keys: ['teams', 'onedrive', 'sharepoint', 'excel', 'word', 'office', '365', 'm365', 'powerpoint'], category: 'Microsoft 365 Issues', impact: 'Low', urgency: 'Medium', conf: 0.89, tip: 'Clear Microsoft 365 credential cache and run Quick Repair from Installed Apps.' },
    { keys: ['laptop', 'battery', 'screen', 'keyboard', 'mouse', 'monitor', 'dock', 'blue screen', 'bsod', 'motherboard', 'overheat'], category: 'Hardware Failure', impact: 'Medium', urgency: 'High', conf: 0.90, tip: 'Run hardware diagnostics (ePSA/BIOS check) and verify warranty eligibility for depot repair or swap.' },
    { keys: ['printer', 'print', 'toner', 'paper jam', 'scanner', 'spooler'], category: 'Printer Issues', impact: 'Low', urgency: 'Low', conf: 0.95, tip: 'Restart the Print Spooler service, clear stuck queue jobs, and ping the printer IP.' },
    { keys: ['database', 'sql', 'postgres', 'oracle', 'deadlock', 'replica', 'query slow'], category: 'Database Issues', impact: 'High', urgency: 'High', conf: 0.93, tip: 'Check connection pool saturation, long-running locks, and replica lag in DB telemetry.' },
    { keys: ['server', 'outage', 'down', 'crash', '502', '503', 'cluster', 'kubernetes', 'disk full'], category: 'Server Issues', impact: 'High', urgency: 'High', conf: 0.95, tip: 'Initiate Major Incident checklist, inspect CPU/memory/disk alerts, and verify recent deployments.' },
    { keys: ['phishing', 'malware', 'ransomware', 'breach', 'suspicious', 'hacked', 'unauthorized', 'virus'], category: 'Security Incidents', impact: 'High', urgency: 'High', conf: 0.97, tip: 'Isolate the endpoint immediately via EDR, revoke active SSO tokens, and escalate to SecOps.' },
    { keys: ['windows', 'macos', 'os update', 'reboot', 'boot loop', 'patch'], category: 'Operating System Issues', impact: 'Medium', urgency: 'Medium', conf: 0.87, tip: 'Inspect Event Viewer critical logs and roll back the latest KB patch if crash started post-update.' },
    { keys: ['slow', 'lag', 'freeze', 'performance', 'latency', 'cpu 100'], category: 'Performance Issues', impact: 'Medium', urgency: 'Medium', conf: 0.84, tip: 'Capture Task Manager / Activity Monitor snapshot and check background antivirus scans.' },
    { keys: ['erp', 'crm', 'sap', 'salesforce', 'jira', 'portal', 'app error', 'exception', 'bug'], category: 'Application Errors', impact: 'Medium', urgency: 'High', conf: 0.88, tip: 'Collect correlation ID / browser console log and verify backend API status.' },
    { keys: ['install', 'software', 'license', 'adobe', 'docker', 'vscode', 'ide', 'python'], category: 'Software Issues', impact: 'Low', urgency: 'Medium', conf: 0.86, tip: 'Check if a software installation request in the Service Catalogue is required for licensing approval.' },
  ];

  for (const r of rules) {
    if (r.keys.some((k) => lower.includes(k))) {
      category = r.category;
      impact = r.impact;
      urgency = r.urgency;
      confidence = r.conf;
      suggestedResolution = r.tip;
      break;
    }
  }

  if (/\b(all users|entire company|production down|critical outage|cannot work|urgent|p1)\b/.test(lower)) {
    impact = 'High';
    urgency = 'High';
    confidence = Math.min(0.98, confidence + 0.04);
  }

  const priority = calculatePriority(impact, urgency);
  const group = autoRouteGroup(category, priority);
  const duplicates = findPotentialDuplicates(text, category);
  const kbSuggestions = suggestKnowledgeArticles(text, category);

  return {
    category,
    impact,
    urgency,
    priority,
    confidence,
    recommended_group: group ? { id: group.id, name: group.name, tier: group.tier } : null,
    suggested_resolution: suggestedResolution,
    duplicates,
    kb_suggestions: kbSuggestions,
  };
}

export function findPotentialDuplicates(text = '', category = '', excludeId = null) {
  const words = String(text)
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, ' ')
    .split(/\s+/)
    .filter((w) => w.length >= 4);

  if (words.length === 0 && !category) return [];

  const openIncidents = db.prepare(`
    SELECT id, number, short_description, category, status, priority, created_at
    FROM incidents
    WHERE status NOT IN ('Closed')
    ORDER BY id DESC
    LIMIT 60
  `).all();

  const scored = [];
  for (const inc of openIncidents) {
    if (excludeId && inc.id === Number(excludeId)) continue;
    const hay = `${inc.short_description} ${inc.category}`.toLowerCase();
    let score = 0;
    if (category && inc.category === category) score += 2;
    for (const w of words) {
      if (hay.includes(w)) score += 1;
    }
    if (score >= 3) {
      scored.push({ ...inc, similarity_score: score });
    }
  }
  return scored.sort((a, b) => b.similarity_score - a.similarity_score).slice(0, 4);
}

export function suggestKnowledgeArticles(text = '', category = '') {
  const words = String(text)
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, ' ')
    .split(/\s+/)
    .filter((w) => w.length >= 3);

  const articles = db.prepare(`
    SELECT id, number, title, category, summary, views, helpful_count, tags
    FROM knowledge_articles
    WHERE status = 'Published'
    ORDER BY views DESC
  `).all();

  const scored = articles.map((a) => {
    const hay = `${a.title} ${a.category} ${a.summary || ''} ${a.tags || ''}`.toLowerCase();
    let score = 0;
    if (category && a.category.toLowerCase().includes(category.split(' ')[0].toLowerCase())) {
      score += 3;
    }
    for (const w of words) {
      if (hay.includes(w)) score += 1;
    }
    return { ...a, relevance: score };
  });

  const hits = scored.filter((s) => s.relevance > 0).sort((a, b) => b.relevance - a.relevance);
  return (hits.length > 0 ? hits : scored).slice(0, 4);
}

export function generateAiAssistantReply(message = '') {
  const lower = String(message).toLowerCase();
  const triage = aiTriageText(message);
  const kb = triage.kb_suggestions[0];

  if (lower.includes('password') || lower.includes('unlock') || lower.includes('locked')) {
    return `I can help with your account right away. For security, please use the **Password Reset / Account Unlock** item in the Service Catalogue (verified via MFA), or wait for an L1 agent. ${kb ? `Recommended guide: **${kb.title}** (${kb.number}).` : ''}`;
  }
  if (lower.includes('vpn')) {
    return `Here are quick steps for **VPN Issues**: 1) Confirm your internet connection is active. 2) Restart the VPN client and re-authenticate with MFA. 3) Switch gateway from Primary to Backup (EU/US/APAC). ${kb ? `See **${kb.title}** (${kb.number}).` : ''} Would you like me to convert this chat into a priority incident?`;
  }
  if (lower.includes('install') || lower.includes('software') || lower.includes('license')) {
    return `Software installations and licenses require **Manager & IT Approval** for compliance. You can submit a request from the **Service Catalogue -> Software Requests** tab. If a live agent needs to assist with an error during installation, click **Convert to Incident** above.`;
  }
  if (lower.includes('status') || lower.includes('ticket')) {
    return `You can check all live ticket statuses and SLA countdowns under **My Tickets** in the left navigation bar, or press **Ctrl+K** to search by ticket number (e.g., INC000101 or REQ000101).`;
  }

  return `Thanks for reaching out! Based on your message, I categorized this as **${triage.category}** (Suggested Priority: **${triage.priority}**, Team: **${triage.recommended_group?.name || 'Service Desk L1'}**). Quick tip: ${triage.suggested_resolution}${kb ? ` Related article: **${kb.title}** (${kb.number}).` : ''} Click **Convert to Incident** anytime to open a tracked ticket with this full conversation attached.`;
}
