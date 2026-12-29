import { db, initSchema } from './db.js';
import { hashPassword } from './auth.js';

function hoursFromNow(h) {
  return new Date(Date.now() + h * 3600 * 1000).toISOString();
}
function daysAgo(d) {
  return new Date(Date.now() - d * 24 * 3600 * 1000).toISOString();
}

export function seedDatabase({ force = false } = {}) {
  initSchema();

  const existing = db.prepare(`SELECT COUNT(*) AS c FROM users`).get().c;
  if (existing > 0 && !force) {
    return false;
  }

  if (force) {
    db.exec('PRAGMA foreign_keys = OFF;');
    const tables = [
      'feedback', 'audit_logs', 'notification_preferences', 'notifications',
      'chat_messages', 'chat_conversations', 'kb_versions', 'knowledge_articles',
      'attachments', 'comments', 'approvals', 'changes', 'service_requests',
      'incidents', 'problems', 'ci_relationships', 'configuration_items', 'assets',
      'catalogue_items', 'app_settings', 'business_calendars', 'sla_policies',
      'counters', 'support_group_members', 'support_groups', 'users', 'roles',
      'locations', 'departments',
    ];
    for (const t of tables) {
      db.exec(`DELETE FROM ${t};`);
    }
    db.exec(`DELETE FROM sqlite_sequence;`);
    db.exec('PRAGMA foreign_keys = ON;');
  }

  // Departments (multi-department SaaS-ready platform)
  const departments = [
    ['Information Technology', 'IT', 'Enterprise IT & Service Desk', 'CC-1001'],
    ['Engineering', 'ENG', 'Product & Platform Engineering', 'CC-1002'],
    ['Human Resources', 'HR', 'People Operations & Onboarding', 'CC-1003'],
    ['Finance', 'FIN', 'Corporate Finance & Procurement', 'CC-1004'],
    ['Facilities', 'FAC', 'Workplace & Office Operations', 'CC-1005'],
    ['Sales & Marketing', 'SAL', 'Global Revenue & Growth', 'CC-1006'],
  ];
  const deptStmt = db.prepare(`INSERT INTO departments (name, code, description, cost_center) VALUES (?, ?, ?, ?)`);
  for (const d of departments) deptStmt.run(...d);

  // Locations
  const locations = [
    ['Bengaluru HQ', 'Bengaluru', 'India', 'Asia/Kolkata'],
    ['London Office', 'London', 'United Kingdom', 'Europe/London'],
    ['New York Hub', 'New York', 'United States', 'America/New_York'],
    ['Singapore Office', 'Singapore', 'Singapore', 'Asia/Singapore'],
  ];
  const locStmt = db.prepare(`INSERT INTO locations (name, city, country, timezone) VALUES (?, ?, ?, ?)`);
  for (const l of locations) locStmt.run(...l);

  // Roles
  const roles = [
    ['employee', 'Employee / End User', 'Submit tickets, request services, live chat, search KB', '["tickets:create","tickets:read_own","requests:create","chat:use","kb:read","assets:read_own"]'],
    ['agent_l1', 'Service Desk Agent (L1)', 'Triage, assign, resolve L1 incidents, live chat, draft KB', '["tickets:read_all","tickets:update","tickets:assign","chat:agent","kb:create","assets:read"]'],
    ['engineer_l2', 'Technical Support Engineer (L2/L3)', 'Escalated incidents, problems, changes, assets & CMDB', '["tickets:read_all","tickets:update","problems:manage","changes:manage","cmdb:manage","assets:manage","kb:create"]'],
    ['it_manager', 'IT Manager / Service Desk Manager', 'Team oversight, SLA policies, approvals, analytics & reports', '["tickets:read_all","tickets:manage","approvals:decide","reports:read","sla:manage","problems:manage","changes:manage"]'],
    ['approver', 'Approver / Department Manager', 'Approve software, hardware, and privileged access requests', '["tickets:read_own","requests:create","approvals:decide","kb:read","chat:use"]'],
    ['admin', 'System Administrator', 'Full platform administration, users, roles, workflows, audit logs', '["*"]'],
  ];
  const roleStmt = db.prepare(`INSERT INTO roles (code, name, description, permissions_json) VALUES (?, ?, ?, ?)`);
  for (const r of roles) roleStmt.run(...r);

  const deptMap = Object.fromEntries(db.prepare(`SELECT code, id FROM departments`).all().map((r) => [r.code, r.id]));
  const locMap = Object.fromEntries(db.prepare(`SELECT name, id FROM locations`).all().map((r) => [r.name, r.id]));

  const pwHash = hashPassword('Password@123');

  const users = [
    ['EMP1001', 'Priya Sharma', 'employee@nexusdesk.com', pwHash, 'employee', deptMap.ENG, locMap['Bengaluru HQ'], 'Senior Software Engineer', '+91 98450 11001', '#2563EB', 'online', 0],
    ['EMP1002', 'Marcus Vance', 'agent@nexusdesk.com', pwHash, 'agent_l1', deptMap.IT, locMap['London Office'], 'L1 Service Desk Analyst', '+44 20 7946 0102', '#059669', 'online', 1],
    ['EMP1003', 'Elena Rostova', 'engineer@nexusdesk.com', pwHash, 'engineer_l2', deptMap.IT, locMap['New York Hub'], 'Principal Infrastructure Engineer', '+1 212 555 0143', '#0D9488', 'online', 1],
    ['EMP1004', 'David Chen', 'manager@nexusdesk.com', pwHash, 'it_manager', deptMap.IT, locMap['Singapore Office'], 'IT Service Desk Manager', '+65 6789 0104', '#7C3AED', 'online', 1],
    ['EMP1005', 'Sarah Jenkins', 'approver@nexusdesk.com', pwHash, 'approver', deptMap.ENG, locMap['London Office'], 'VP of Engineering', '+44 20 7946 0105', '#D97706', 'away', 1],
    ['EMP1006', 'Alex Mercer', 'admin@nexusdesk.com', pwHash, 'admin', deptMap.IT, locMap['Bengaluru HQ'], 'Enterprise Platform Admin', '+91 98450 11006', '#4F46E5', 'online', 1],
    ['EMP1007', 'Rohan Kapoor', 'rohan.kapoor@nexusdesk.com', pwHash, 'employee', deptMap.FIN, locMap['Bengaluru HQ'], 'Financial Controller', '+91 98450 11007', '#0EA5E9', 'online', 0],
    ['EMP1008', 'Hannah Brooks', 'hannah.brooks@nexusdesk.com', pwHash, 'agent_l1', deptMap.IT, locMap['New York Hub'], 'L1 Support Specialist', '+1 212 555 0188', '#10B981', 'busy', 0],
    ['EMP1009', 'Arjun Mehta', 'arjun.mehta@nexusdesk.com', pwHash, 'engineer_l2', deptMap.IT, locMap['Bengaluru HQ'], 'Network & Security Lead', '+91 98450 11009', '#6366F1', 'online', 1],
    ['EMP1010', 'Maya Patel', 'maya.patel@nexusdesk.com', pwHash, 'employee', deptMap.HR, locMap['Singapore Office'], 'HR Business Partner', '+65 6789 0110', '#EC4899', 'offline', 0],
  ];
  const userStmt = db.prepare(`
    INSERT INTO users (employee_id, name, email, password_hash, role_code, department_id, location_id, job_title, phone, avatar_color, availability, mfa_enabled)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);
  for (const u of users) userStmt.run(...u);

  const uMap = Object.fromEntries(db.prepare(`SELECT email, id FROM users`).all().map((r) => [r.email, r.id]));

  // Notification prefs for all users
  const npStmt = db.prepare(`INSERT OR IGNORE INTO notification_preferences (user_id) VALUES (?)`);
  for (const id of Object.values(uMap)) npStmt.run(id);

  // Support Groups
  const groups = [
    ['Service Desk L1', 'GRP-SD', 'L1', deptMap.IT, 'servicedesk@nexusdesk.com', 'First point of contact for all employee IT incidents and queries.', uMap['manager@nexusdesk.com']],
    ['End-User Computing', 'GRP-EUC', 'L2', deptMap.IT, 'euc@nexusdesk.com', 'Laptops, desktops, printers, OS patching, and hardware swaps.', uMap['agent@nexusdesk.com']],
    ['Network & VPN Operations', 'GRP-NET', 'L2', deptMap.IT, 'netops@nexusdesk.com', 'Corporate Wi-Fi, VPN gateways, firewalls, DNS, and WAN links.', uMap['arjun.mehta@nexusdesk.com']],
    ['Infrastructure & Cloud', 'GRP-INFRA', 'L3', deptMap.IT, 'infra@nexusdesk.com', 'Servers, Kubernetes, PostgreSQL databases, and cloud workloads.', uMap['engineer@nexusdesk.com']],
    ['Enterprise Applications', 'GRP-APP', 'L2', deptMap.IT, 'appsupport@nexusdesk.com', 'ERP, CRM, HRIS, SSO, and internal business applications.', uMap['engineer@nexusdesk.com']],
    ['Security Operations (SecOps)', 'GRP-SEC', 'L3', deptMap.IT, 'secops@nexusdesk.com', 'Security incidents, EDR alerts, phishing, and privileged access.', uMap['arjun.mehta@nexusdesk.com']],
  ];
  const grpStmt = db.prepare(`INSERT INTO support_groups (name, code, tier, department_id, email, description, lead_user_id) VALUES (?, ?, ?, ?, ?, ?, ?)`);
  for (const g of groups) grpStmt.run(...g);

  const gMap = Object.fromEntries(db.prepare(`SELECT code, id FROM support_groups`).all().map((r) => [r.code, r.id]));

  const gmStmt = db.prepare(`INSERT OR IGNORE INTO support_group_members (group_id, user_id) VALUES (?, ?)`);
  gmStmt.run(gMap['GRP-SD'], uMap['agent@nexusdesk.com']);
  gmStmt.run(gMap['GRP-SD'], uMap['hannah.brooks@nexusdesk.com']);
  gmStmt.run(gMap['GRP-EUC'], uMap['agent@nexusdesk.com']);
  gmStmt.run(gMap['GRP-EUC'], uMap['hannah.brooks@nexusdesk.com']);
  gmStmt.run(gMap['GRP-NET'], uMap['arjun.mehta@nexusdesk.com']);
  gmStmt.run(gMap['GRP-NET'], uMap['engineer@nexusdesk.com']);
  gmStmt.run(gMap['GRP-INFRA'], uMap['engineer@nexusdesk.com']);
  gmStmt.run(gMap['GRP-INFRA'], uMap['arjun.mehta@nexusdesk.com']);
  gmStmt.run(gMap['GRP-APP'], uMap['engineer@nexusdesk.com']);
  gmStmt.run(gMap['GRP-SEC'], uMap['arjun.mehta@nexusdesk.com']);

  // SLA Policies
  const slas = [
    ['P1', 'P1 - Critical', 15, 240, 0, 75, '#DC2626'],
    ['P2', 'P2 - High', 30, 480, 1, 80, '#EA580C'],
    ['P3', 'P3 - Medium', 240, 1440, 1, 80, '#2563EB'],
    ['P4', 'P4 - Low', 480, 2880, 1, 85, '#059669'],
  ];
  const slaStmt = db.prepare(`INSERT INTO sla_policies (priority, label, response_minutes, resolution_minutes, business_hours_only, escalation_after_pct, color) VALUES (?, ?, ?, ?, ?, ?, ?)`);
  for (const s of slas) slaStmt.run(...s);

  // Business Calendar
  db.prepare(`
    INSERT INTO business_calendars (name, timezone, work_days, start_hour, end_hour, holidays_json, is_default)
    VALUES (?, ?, ?, ?, ?, ?, 1)
  `).run(
    'Global Enterprise Standard (Mon-Fri 09:00-18:00)',
    'Asia/Kolkata',
    'Mon,Tue,Wed,Thu,Fri',
    '09:00',
    '18:00',
    JSON.stringify(['2027-01-01', '2027-01-26', '2027-05-01', '2027-12-25'])
  );

  // App Settings
  const setStmt = db.prepare(`INSERT INTO app_settings (key, value_json) VALUES (?, ?)`);
  setStmt.run('ai_features', JSON.stringify({
    auto_categorization: true,
    priority_recommendation: true,
    duplicate_detection: true,
    kb_suggestions: true,
    ai_chatbot: true,
    sla_breach_prediction: true,
    auto_routing: true,
  }));
  setStmt.run('security', JSON.stringify({
    mfa_enforced_for_admins: true,
    max_upload_mb: 10,
    allowed_file_types: ['png', 'jpg', 'jpeg', 'pdf', 'txt', 'log', 'csv', 'xlsx', 'docx'],
    session_timeout_hours: 24,
    sso_provider: 'Microsoft Entra ID (Ready)',
  }));

  // Service Catalogue (18 rich items across Software, Hardware, Access, General, HR, Finance, Facilities)
  const catItems = [
    ['CAT-001', 'Adobe Creative Cloud', 'IT', 'Software Licenses', 'software', 'Design suite license including Photoshop, Illustrator & Acrobat Pro.', 'Palette', '$55/mo', 24, 1, 1, gMap['GRP-SD'], 94],
    ['CAT-002', 'JetBrains All Products / VS Code Pro', 'IT', 'Software Installation', 'software', 'IDE and development tools installation with enterprise license.', 'Code2', '$28/mo', 12, 1, 1, gMap['GRP-EUC'], 128],
    ['CAT-003', 'Microsoft 365 Copilot / E5 Upgrade', 'IT', 'Software Licenses', 'software', 'Upgrade office suite to E5 with Copilot & Power BI Pro.', 'FileSpreadsheet', '$36/mo', 24, 1, 1, gMap['GRP-APP'], 112],
    ['CAT-004', 'Docker Desktop & WSL2 Toolkit', 'IT', 'Software Installation', 'software', 'Managed container runtime installation for developers.', 'Box', 'Licensed', 12, 1, 1, gMap['GRP-EUC'], 86],
    ['CAT-005', 'Database Client (DBeaver / DataGrip)', 'IT', 'Software Installation', 'software', 'Approved SQL client and secure read-only drivers.', 'Database', 'Free', 8, 0, 1, gMap['GRP-APP'], 67],
    ['CAT-006', 'Developer Laptop (MacBook Pro / ThinkPad)', 'IT', 'Hardware Requests', 'hardware', 'High-spec laptop with 32GB RAM, 1TB SSD, pre-imaged with EDR.', 'Laptop', '$2,199', 72, 1, 1, gMap['GRP-EUC'], 145],
    ['CAT-007', 'UltraWide 34" QHD Monitor', 'IT', 'Hardware Requests', 'hardware', 'USB-C curved monitor with built-in docking hub for desk setups.', 'Monitor', '$540', 48, 1, 0, gMap['GRP-EUC'], 98],
    ['CAT-008', 'Mechanical Keyboard & Ergonomic Mouse', 'IT', 'Hardware Requests', 'hardware', 'Wireless productivity bundle with wrist rest and USB-C charging.', 'Keyboard', '$165', 24, 0, 0, gMap['GRP-EUC'], 164],
    ['CAT-009', 'USB-C Docking Station & Headset', 'IT', 'Hardware Requests', 'hardware', 'Dual-4K dock and noise-cancelling Teams-certified headset.', 'Headphones', '$290', 24, 0, 0, gMap['GRP-EUC'], 89],
    ['CAT-010', 'Corporate VPN Remote Access', 'IT', 'Access Management', 'access', 'Enable encrypted GlobalProtect VPN access with MFA token.', 'ShieldCheck', 'Standard', 8, 1, 1, gMap['GRP-NET'], 156],
    ['CAT-011', 'Production Database Access (Read-Only)', 'IT', 'Access Management', 'access', 'Time-bound RBAC access to analytics or production replica DB.', 'KeyRound', 'Privileged', 16, 1, 1, gMap['GRP-SEC'], 73],
    ['CAT-012', 'Shared Drive / SharePoint Site Access', 'IT', 'Access Management', 'access', 'Grant contributor or viewer role on department shared folders.', 'FolderLock', 'Standard', 8, 1, 0, gMap['GRP-APP'], 102],
    ['CAT-013', 'Password Reset / Account Unlock', 'IT', 'Account & Security', 'general', 'Self-service verified unlock or corporate password reset.', 'LockOpen', 'Free', 2, 0, 0, gMap['GRP-SD'], 231],
    ['CAT-014', 'New Employee IT Onboarding Pack', 'HR', 'Onboarding & Exit', 'general', 'Provision laptop, SSO email, Slack/Teams, badges & apps for new hire.', 'UserPlus', 'Standard', 48, 1, 1, gMap['GRP-SD'], 91],
    ['CAT-015', 'Data Backup & File Restoration', 'IT', 'Data & Backup', 'general', 'Restore deleted files or cloud mailbox items from immutable backup.', 'HardDriveDownload', 'Standard', 12, 0, 1, gMap['GRP-INFRA'], 58],
    ['CAT-016', 'SSL / TLS Certificate Renewal', 'IT', 'Account & Security', 'general', 'Request certificate issuance or renewal for internal/external services.', 'Award', 'Standard', 24, 0, 1, gMap['GRP-SEC'], 42],
    ['CAT-017', 'Expense Software / PO Approval', 'Finance', 'Finance Services', 'general', 'Submit vendor renewal or department IT purchase order review.', 'Receipt', 'Approval', 48, 1, 0, gMap['GRP-APP'], 49],
    ['CAT-018', 'Access Badge & Desk Allocation', 'Facilities', 'Workplace & Facilities', 'general', 'Request smart building access card or ergonomic desk adjustment.', 'Building2', 'Standard', 24, 0, 0, gMap['GRP-EUC'], 63],
  ];
  const catStmt = db.prepare(`
    INSERT INTO catalogue_items (code, name, department_scope, category, request_type, short_description, icon, cost_label, sla_hours, requires_manager_approval, requires_it_approval, support_group_id, popularity)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);
  for (const c of catItems) catStmt.run(...c);

  const catMap = Object.fromEntries(db.prepare(`SELECT code, id FROM catalogue_items`).all().map((r) => [r.code, r.id]));

  // Assets (12)
  const assets = [
    ['AST000101', 'SN-MAC-88412', 'MacBook Pro 16" M3 Max', 'Laptop', 'Apple', 'MacBook Pro 16', uMap['employee@nexusdesk.com'], deptMap.ENG, locMap['Bengaluru HQ'], '2025-03-12', '2028-03-12', 'In Use', 'macOS 15.2', 'VS Code, Docker, Slack, Chrome, CrowdStrike', '36GB RAM / 1TB SSD'],
    ['AST000102', 'SN-DEL-77219', 'Dell UltraSharp U3423WE', 'Monitor', 'Dell', 'U3423WE 34"', uMap['employee@nexusdesk.com'], deptMap.ENG, locMap['Bengaluru HQ'], '2025-03-12', '2028-03-12', 'In Use', 'N/A', 'Firmware v2.1', '3440x1440 IPS Black USB-C'],
    ['AST000103', 'SN-LEN-55102', 'ThinkPad X1 Carbon Gen 12', 'Laptop', 'Lenovo', 'X1 Carbon G12', uMap['agent@nexusdesk.com'], deptMap.IT, locMap['London Office'], '2024-09-01', '2027-09-01', 'In Use', 'Windows 11 Enterprise', 'Teams, ServiceDesk Pro, GlobalProtect', '32GB RAM / 512GB SSD'],
    ['AST000104', 'SN-HP-44021', 'HP EliteBook 840 G10', 'Laptop', 'HP', 'EliteBook 840', uMap['rohan.kapoor@nexusdesk.com'], deptMap.FIN, locMap['Bengaluru HQ'], '2024-06-15', '2027-06-15', 'In Repair', 'Windows 11 Enterprise', 'Excel, SAP GUI, Outlook, Defender', '16GB RAM / 512GB SSD'],
    ['AST000105', 'SN-SRV-99001', 'prod-app-cluster-01', 'Server', 'AWS / Dell', 'PowerEdge R750', uMap['engineer@nexusdesk.com'], deptMap.IT, locMap['New York Hub'], '2024-01-10', '2029-01-10', 'In Use', 'Ubuntu 24.04 LTS', 'Kubernetes 1.31, Envoy, Datadog Agent', '64 vCPU / 256GB RAM'],
    ['AST000106', 'SN-SRV-99002', 'prod-pg-primary-01', 'Server', 'Dell', 'PowerEdge R760xs', uMap['engineer@nexusdesk.com'], deptMap.IT, locMap['New York Hub'], '2024-02-20', '2029-02-20', 'In Use', 'Ubuntu 24.04 LTS', 'PostgreSQL 16.4, PgBouncer, Patroni', '96 vCPU / 512GB RAM / 8TB NVMe'],
    ['AST000107', 'SN-NET-33010', 'hq-core-fw-01', 'Network Equipment', 'Palo Alto', 'PA-1420', uMap['arjun.mehta@nexusdesk.com'], deptMap.IT, locMap['Bengaluru HQ'], '2024-05-05', '2028-05-05', 'In Use', 'PAN-OS 11.1', 'GlobalProtect Gateway, Threat Prevention', 'HA Active-Passive Cluster'],
    ['AST000108', 'SN-PRN-22014', 'BLR-FL4-ColorLaser', 'Printer', 'HP', 'LaserJet Enterprise M555', null, deptMap.FAC, locMap['Bengaluru HQ'], '2023-11-11', '2026-11-11', 'Maintenance', 'FutureSmart 5', 'Print Driver v7.1', 'Floor 4 East Wing - IP 10.20.4.18'],
    ['AST000109', 'SN-MAC-66320', 'MacBook Air 15" M3', 'Laptop', 'Apple', 'MacBook Air 15', uMap['maya.patel@nexusdesk.com'], deptMap.HR, locMap['Singapore Office'], '2025-01-18', '2028-01-18', 'In Use', 'macOS 15.1', 'Workday, M365, Zoom, Okta Verify', '16GB RAM / 512GB SSD'],
    ['AST000110', 'SN-VM-71004', 'ci-runner-vm-eu-02', 'Virtual Machine', 'Azure', 'D16s_v5', uMap['engineer@nexusdesk.com'], deptMap.ENG, locMap['London Office'], '2025-04-01', '2027-04-01', 'In Use', 'Ubuntu 22.04 LTS', 'GitHub Runner, Docker, Trivy', '16 vCPU / 64GB RAM'],
    ['AST000111', 'SN-MOB-11902', 'iPhone 15 Pro Corporate', 'Mobile Devices', 'Apple', 'iPhone 15 Pro', uMap['approver@nexusdesk.com'], deptMap.ENG, locMap['London Office'], '2024-10-03', '2026-10-03', 'In Use', 'iOS 18.2', 'Intune Company Portal, Outlook, Duo', '256GB / MDM Enrolled'],
    ['AST000112', 'SN-LIC-50001', 'Microsoft 365 E5 Pool (500 Seats)', 'Software Licences', 'Microsoft', 'M365 E5 Enterprise', uMap['manager@nexusdesk.com'], deptMap.IT, locMap['Singapore Office'], '2025-01-01', '2027-12-31', 'In Use', 'Cloud SaaS', '442 Assigned / 58 Available', 'Annual Enterprise Agreement'],
  ];
  const astStmt = db.prepare(`
    INSERT INTO assets (asset_tag, serial_number, name, asset_type, manufacturer, model, assigned_user_id, department_id, location_id, purchase_date, warranty_expiry, status, operating_system, installed_software, config_details)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);
  for (const a of assets) astStmt.run(...a);

  const aMap = Object.fromEntries(db.prepare(`SELECT asset_tag, id FROM assets`).all().map((r) => [r.asset_tag, r.id]));

  // CMDB Configuration Items (10)
  const cis = [
    ['CI-APP-001', 'Customer ERP Portal', 'Application', 'Production', 'Operational', 'Critical', gMap['GRP-APP'], null, '10.10.2.15', 'v4.12.0', 'Core billing, order management, and inventory portal.'],
    ['CI-APP-002', 'Microsoft 365 & Exchange', 'Application', 'Production', 'Degraded', 'Critical', gMap['GRP-APP'], aMap.AST000112, 'saas.microsoft.com', 'Cloud', 'Enterprise email, Teams, OneDrive, and SharePoint suite.'],
    ['CI-APP-003', 'Identity & SSO (Entra ID)', 'Application', 'Production', 'Operational', 'Critical', gMap['GRP-SEC'], null, 'login.microsoftonline.com', 'v2.0', 'Central SAML/OIDC identity provider and MFA enforcement.'],
    ['CI-APP-004', 'HRIS & Payroll Platform', 'Application', 'Production', 'Operational', 'High', gMap['GRP-APP'], null, '10.10.4.22', 'v2026.2', 'Employee lifecycle, leave management, and payroll system.'],
    ['CI-SRV-001', 'prod-app-cluster-01', 'Server', 'Production', 'Operational', 'Critical', gMap['GRP-INFRA'], aMap.AST000105, '10.10.10.11', 'K8s 1.31', 'Primary Kubernetes cluster hosting ERP & API microservices.'],
    ['CI-SRV-002', 'prod-pg-primary-01', 'Database', 'Production', 'Operational', 'Critical', gMap['GRP-INFRA'], aMap.AST000106, '10.10.20.5', 'PG 16.4', 'Primary transactional PostgreSQL cluster with streaming replica.'],
    ['CI-SRV-003', 'prod-redis-cache-01', 'Server', 'Production', 'Operational', 'High', gMap['GRP-INFRA'], null, '10.10.20.12', 'Redis 7.4', 'Session cache, rate limiting, and real-time pub/sub broker.'],
    ['CI-NET-001', 'BLR Core Firewall HA', 'Network', 'Production', 'Operational', 'Critical', gMap['GRP-NET'], aMap.AST000107, '10.20.0.1', 'PAN-OS 11.1', 'Perimeter firewall and GlobalProtect VPN concentrator.'],
    ['CI-NET-002', 'Global VPN Gateway EU', 'Network', 'Production', 'Degraded', 'High', gMap['GRP-NET'], null, '185.44.12.8', 'v6.1', 'Primary EMEA remote access gateway for hybrid workforce.'],
    ['CI-VM-001', 'CI/CD Runner Pool EU', 'Virtual Machine', 'Staging', 'Operational', 'Medium', gMap['GRP-INFRA'], aMap.AST000110, '10.30.1.9', 'Ubuntu 22', 'Automated build and container scanning runner fleet.'],
  ];
  const ciStmt = db.prepare(`
    INSERT INTO configuration_items (ci_code, name, ci_type, environment, status, criticality, owner_group_id, asset_id, ip_address, version, description)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);
  for (const c of cis) ciStmt.run(...c);

  const ciMap = Object.fromEntries(db.prepare(`SELECT ci_code, id FROM configuration_items`).all().map((r) => [r.ci_code, r.id]));

  const rels = [
    ['CI-APP-001', 'CI-SRV-001', 'Runs On'],
    ['CI-APP-001', 'CI-SRV-002', 'Reads/Writes'],
    ['CI-APP-001', 'CI-SRV-003', 'Uses Cache'],
    ['CI-APP-001', 'CI-APP-003', 'Authenticates Via'],
    ['CI-APP-002', 'CI-APP-003', 'Authenticates Via'],
    ['CI-APP-004', 'CI-SRV-002', 'Stores Data In'],
    ['CI-APP-004', 'CI-APP-003', 'Authenticates Via'],
    ['CI-SRV-001', 'CI-SRV-002', 'Depends On'],
    ['CI-SRV-001', 'CI-NET-001', 'Routes Through'],
    ['CI-NET-002', 'CI-NET-001', 'Replicates Policy'],
    ['CI-NET-002', 'CI-APP-003', 'Authenticates Via'],
    ['CI-VM-001', 'CI-NET-002', 'Connects Via'],
  ];
  const relStmt = db.prepare(`INSERT INTO ci_relationships (source_ci_id, target_ci_id, relationship_type) VALUES (?, ?, ?)`);
  for (const [s, t, r] of rels) relStmt.run(ciMap[s], ciMap[t], r);

  // Problems (4)
  const problems = [
    ['PRB000101', 'Recurring GlobalProtect VPN Drops on macOS 15.2', 'Multiple employees on macOS 15.2 report VPN tunnel disconnects every 45 minutes with TLS handshake timeout.', 'Root Cause Analysis', 'P2', 'VPN Issues', uMap['arjun.mehta@nexusdesk.com'], gMap['GRP-NET'], 1, 'Incompatible MTU negotiation (1400 vs 1280) after macOS 15.2 network stack update.', 'Manually lower tunnel MTU to 1280 in GlobalProtect client preferences.', 'Roll out gateway profile update v6.2 pushing MTU=1280 automatically (tracked under CHG000102).', ciMap['CI-NET-002'], daysAgo(9)],
    ['PRB000102', 'Intermittent Outlook Search Index Corruption', 'Windows 11 workstations experience blank search results in Outlook after monthly cumulative patch.', 'Known Error', 'P3', 'Email Issues', uMap['agent@nexusdesk.com'], gMap['GRP-EUC'], 1, 'Windows Search service index locks during simultaneous OneDrive sync.', 'Rebuild Outlook indexing catalog via Control Panel -> Indexing Options.', 'Deploying updated Intune GPO excluding OST temp locks during sync window.', ciMap['CI-APP-002'], daysAgo(15)],
    ['PRB000103', 'Peak-Hour Connection Pool Exhaustion on ERP DB', 'ERP API latency spikes above 4s between 10:00 and 11:30 UTC during month-end invoicing.', 'Investigating', 'P1', 'Database Issues', uMap['engineer@nexusdesk.com'], gMap['GRP-INFRA'], 0, 'Unindexed composite query on invoice_audit table saturating PgBouncer pool.', 'Temporarily increase PgBouncer max_client_conn from 500 to 800.', 'Pending database migration CHG000104 adding covering index.', ciMap['CI-SRV-002'], daysAgo(4)],
    ['PRB000104', 'HP LaserJet Floor 4 Recurring Spooler Hang', 'Network printer stops accepting queued PDFs with embedded fonts.', 'Resolved', 'P4', 'Printer Issues', uMap['hannah.brooks@nexusdesk.com'], gMap['GRP-EUC'], 1, 'Outdated PCL6 driver memory leak in FutureSmart 5.0.', 'Restart Print Spooler service and purge stuck SPL files.', 'Upgraded fleet to Universal Print Driver v7.1 across all workstations.', ciMap['CI-NET-001'], daysAgo(22)],
  ];
  const prbStmt = db.prepare(`
    INSERT INTO problems (number, title, description, status, priority, category, owner_id, support_group_id, is_known_error, root_cause, workaround, permanent_resolution, affected_ci_id, created_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);
  for (const p of problems) prbStmt.run(...p);

  const pMap = Object.fromEntries(db.prepare(`SELECT number, id FROM problems`).all().map((r) => [r.number, r.id]));

  // Incidents (14 rich tickets across statuses, priorities, SLAs, parent/child, major, problems)
  const incData = [
    ['INC000101', 'VPN disconnects every 45 mins on macOS 15.2', 'After upgrading to macOS 15.2, GlobalProtect drops connection repeatedly during engineering standups and git pushes. Error code: GP-TLS-1042.', uMap['employee@nexusdesk.com'], deptMap.ENG, locMap['Bengaluru HQ'], 'Global VPN Gateway EU', 'VPN Issues', 'Disconnect / Drop', 'Medium', 'High', 'P2', 'Department', 'Blocks remote deployments and code reviews', 'employee@nexusdesk.com | Ext 1001', 'In Progress', 0, gMap['GRP-NET'], uMap['arjun.mehta@nexusdesk.com'], null, pMap.PRB000101, aMap.AST000101, ciMap['CI-NET-002'], 'L2', hoursFromNow(-1), hoursFromNow(3.5), hoursFromNow(-1.5), null, 0, 0, null, null, null, 0, null, 0.94, daysAgo(1)],
    ['INC000102', 'ERP Portal returning 504 Gateway Timeout during invoicing', 'Finance team across Bengaluru and London cannot post Q4 invoices. Latency spikes above 10 seconds followed by HTTP 504 errors.', uMap['rohan.kapoor@nexusdesk.com'], deptMap.FIN, locMap['Bengaluru HQ'], 'Customer ERP Portal', 'Database Issues', 'Performance / Timeout', 'High', 'High', 'P1', 'Organization', 'Month-end close blocked for 65 finance users', 'rohan.kapoor@nexusdesk.com | +91 98450 11007', 'In Progress', 1, gMap['GRP-INFRA'], uMap['engineer@nexusdesk.com'], null, pMap.PRB000103, aMap.AST000106, ciMap['CI-SRV-002'], 'L3', hoursFromNow(-2.5), hoursFromNow(1.2), hoursFromNow(-2.8), null, 0, 0, 'Connection pool exhaustion on prod-pg-primary-01', null, null, 0, null, 0.96, daysAgo(0.3)],
    ['INC000103', 'Outlook desktop search returns no results after Win11 patch', 'Searching emails from last 30 days shows "Something went wrong and your search couldn\'t be completed." Webmail works fine.', uMap['maya.patel@nexusdesk.com'], deptMap.HR, locMap['Singapore Office'], 'Microsoft 365 & Exchange', 'Email Issues', 'Search / Indexing', 'Low', 'Medium', 'P4', 'Single User', 'Slows HR candidate correspondence lookup', 'maya.patel@nexusdesk.com', 'Pending User', 0, gMap['GRP-EUC'], uMap['agent@nexusdesk.com'], null, pMap.PRB000102, aMap.AST000109, ciMap['CI-APP-002'], 'L1', hoursFromNow(-5), hoursFromNow(22), hoursFromNow(-10), null, 1, 0, null, null, null, 0, null, 0.92, daysAgo(2)],
    ['INC000104', 'HP EliteBook battery swelling & thermal shutdown', 'Laptop shuts down unexpectedly at 40% battery and trackpad area feels elevated. Needs urgent safe hardware replacement.', uMap['rohan.kapoor@nexusdesk.com'], deptMap.FIN, locMap['Bengaluru HQ'], 'Hardware Fleet', 'Hardware Failure', 'Battery / Power', 'Medium', 'High', 'P2', 'Single User', 'Safety hazard and user unable to work unplugged', 'rohan.kapoor@nexusdesk.com', 'Pending Vendor', 0, gMap['GRP-EUC'], uMap['agent@nexusdesk.com'], null, null, aMap.AST000104, null, 'L2', hoursFromNow(-12), hoursFromNow(-2), hoursFromNow(-14), null, 0, 1, null, null, null, 0, null, 0.91, daysAgo(3)],
    ['INC000105', 'Suspicious phishing email impersonating CFO wire request', 'Received external spoofed email requesting urgent vendor bank change from finance-alerts@external-domain.co.', uMap['rohan.kapoor@nexusdesk.com'], deptMap.FIN, locMap['Bengaluru HQ'], 'Identity & SSO', 'Security Incidents', 'Phishing / Spoofing', 'High', 'High', 'P1', 'Department', 'Potential BEC fraud risk affecting Finance', 'rohan.kapoor@nexusdesk.com', 'Assigned', 1, gMap['GRP-SEC'], uMap['arjun.mehta@nexusdesk.com'], null, null, null, ciMap['CI-APP-003'], 'L3', hoursFromNow(0.2), hoursFromNow(3.8), null, null, 0, 0, null, null, null, 0, null, 0.98, daysAgo(0.1)],
    ['INC000106', 'Cannot connect to office Wi-Fi "CorpNet-5G" on Floor 3', 'Authentication succeeds briefly then drops to No Internet on both laptop and mobile.', uMap['employee@nexusdesk.com'], deptMap.ENG, locMap['Bengaluru HQ'], 'BLR Core Firewall HA', 'Network Connectivity', 'Wi-Fi / Auth', 'Medium', 'Medium', 'P3', 'Single User', 'Using personal hotspot temporarily', 'employee@nexusdesk.com', 'New', 0, gMap['GRP-NET'], null, null, null, aMap.AST000101, ciMap['CI-NET-001'], 'L1', hoursFromNow(3.5), hoursFromNow(18), null, null, 0, 0, null, null, null, 0, null, 0.90, daysAgo(0.2)],
    ['INC000107', 'Microsoft Teams screen share freezes after 2 minutes', 'During client demos, Teams video continues but shared screen becomes pixelated and unresponsive.', uMap['approver@nexusdesk.com'], deptMap.ENG, locMap['London Office'], 'Microsoft 365 & Exchange', 'Microsoft 365 Issues', 'Teams / Media', 'Medium', 'Medium', 'P3', 'Single User', 'Impacts external partner calls', 'approver@nexusdesk.com', 'Assigned', 0, gMap['GRP-SD'], uMap['hannah.brooks@nexusdesk.com'], null, null, aMap.AST000111, ciMap['CI-APP-002'], 'L1', hoursFromNow(2), hoursFromNow(15), hoursFromNow(-0.5), null, 0, 0, null, null, null, 0, null, 0.89, daysAgo(1)],
    ['INC000108', 'Floor 4 Color Laser Printer jamming on duplex PDFs', 'Tray 2 reports paper jam even after clearing feed rollers; 14 jobs stuck in queue.', uMap['maya.patel@nexusdesk.com'], deptMap.HR, locMap['Bengaluru HQ'], 'Office Print Service', 'Printer Issues', 'Paper Jam', 'Low', 'Low', 'P4', 'Team', 'Minor inconvenience; Floor 3 printer available', 'maya.patel@nexusdesk.com', 'New', 0, gMap['GRP-EUC'], null, null, pMap.PRB000104, aMap.AST000108, null, 'L1', hoursFromNow(7), hoursFromNow(40), null, null, 0, 0, null, null, null, 0, null, 0.95, daysAgo(0.5)],
    ['INC000109', 'VPN client throws certificate error after OS update', 'MacBook Air prompts "Gateway certificate untrusted" when connecting to EU gateway.', uMap['maya.patel@nexusdesk.com'], deptMap.HR, locMap['Singapore Office'], 'Global VPN Gateway EU', 'VPN Issues', 'Certificate', 'Medium', 'Medium', 'P3', 'Single User', 'Remote access blocked while traveling', 'maya.patel@nexusdesk.com', 'In Progress', 0, gMap['GRP-NET'], uMap['arjun.mehta@nexusdesk.com'], 1, pMap.PRB000101, aMap.AST000109, ciMap['CI-NET-002'], 'L2', hoursFromNow(-4), hoursFromNow(6), hoursFromNow(-5), null, 0, 0, null, null, null, 0, null, 0.93, daysAgo(1.2)],
    ['INC000110', 'Docker Desktop fails to start on Windows 11 after reboot', 'WSL2 virtualization engine throws HCS_E_SERVICE_NOT_AVAILABLE.', uMap['employee@nexusdesk.com'], deptMap.ENG, locMap['Bengaluru HQ'], 'Developer Tooling', 'Software Issues', 'Container Runtime', 'Low', 'Medium', 'P3', 'Single User', 'Cannot run local integration test stack', 'employee@nexusdesk.com', 'Resolved', 0, gMap['GRP-EUC'], uMap['agent@nexusdesk.com'], null, null, aMap.AST000101, null, 'L1', daysAgo(4), daysAgo(3), daysAgo(4), daysAgo(3.4), 0, 0, 'Hyper-V feature flag reset after KB5048667 update', 'Configuration Change', 'Re-enabled VirtualMachinePlatform via DISM and updated WSL kernel to 2.3.26.', 0, 5, daysAgo(4.2)],
    ['INC000111', 'Unable to approve PO in Finance ERP module', 'Clicking Approve throws JS TypeError: Cannot read properties of undefined (reading budgetCode).', uMap['rohan.kapoor@nexusdesk.com'], deptMap.FIN, locMap['Bengaluru HQ'], 'Customer ERP Portal', 'Application Errors', 'UI Exception', 'Medium', 'High', 'P2', 'Department', 'Blocks vendor payment approvals', 'rohan.kapoor@nexusdesk.com', 'Resolved', 0, gMap['GRP-APP'], uMap['engineer@nexusdesk.com'], null, null, null, ciMap['CI-APP-001'], 'L2', daysAgo(5), daysAgo(4.5), daysAgo(5), daysAgo(4.7), 0, 0, 'Null cost center field on newly imported vendor entity', 'Hotfix Deployed', 'Patched ERP frontend validator and backfilled missing cost center mapping.', 0, 4, daysAgo(5.2)],
    ['INC000112', 'Password expired while working outside corporate network', 'Unable to sync new Okta/Entra password back to macOS keychain.', uMap['approver@nexusdesk.com'], deptMap.ENG, locMap['London Office'], 'Identity & SSO', 'Operating System Issues', 'Auth Sync', 'Low', 'Medium', 'P4', 'Single User', 'Frequent keychain prompts', 'approver@nexusdesk.com', 'Closed', 0, gMap['GRP-SD'], uMap['hannah.brooks@nexusdesk.com'], null, null, aMap.AST000111, ciMap['CI-APP-003'], 'L1', daysAgo(8), daysAgo(6), daysAgo(8), daysAgo(7.5), 0, 0, 'Stale Platform SSO ticket on macOS', 'User Guidance', 'Guided user through Keychain token refresh and re-enrolled Platform SSO.', 0, 5, daysAgo(8.2)],
    ['INC000113', 'CI/CD runner build queue backed up over 45 minutes', 'GitHub Actions EU runners stuck in Queued state after nightly image rebuild.', uMap['employee@nexusdesk.com'], deptMap.ENG, locMap['Bengaluru HQ'], 'CI/CD Runner Pool EU', 'Performance Issues', 'Compute Saturation', 'Medium', 'Medium', 'P3', 'Team', 'Slows pull request merges for 12 devs', 'employee@nexusdesk.com', 'Resolved', 0, gMap['GRP-INFRA'], uMap['engineer@nexusdesk.com'], null, null, aMap.AST000110, ciMap['CI-VM-001'], 'L3', daysAgo(7), daysAgo(6), daysAgo(7), daysAgo(6.5), 0, 0, 'Disk space filled by dangling Docker layers', 'Cleanup & Automation', 'Pruned 420GB of stale images and scheduled nightly docker system prune cron.', 1, 4, daysAgo(7.1)],
    ['INC000114', 'HRIS payroll export CSV generates garbled UTF-8 characters', 'Special accents in employee names display incorrectly when opened in Excel.', uMap['maya.patel@nexusdesk.com'], deptMap.HR, locMap['Singapore Office'], 'HRIS & Payroll Platform', 'Application Errors', 'Data Export', 'Low', 'Medium', 'P4', 'Single User', 'Manual cleanup needed before payroll run', 'maya.patel@nexusdesk.com', 'Closed', 0, gMap['GRP-APP'], uMap['engineer@nexusdesk.com'], null, null, null, ciMap['CI-APP-004'], 'L2', daysAgo(12), daysAgo(10), daysAgo(12), daysAgo(11), 0, 0, 'Missing UTF-8 BOM header in export stream', 'Patch Applied', 'Enabled UTF-8 BOM option in HRIS export generator profile.', 0, 5, daysAgo(12.2)],
  ];

  const incStmt = db.prepare(`
    INSERT INTO incidents (
      number, short_description, description, requester_id, department_id, location_id,
      affected_service, category, subcategory, impact, urgency, priority, affected_users,
      business_impact, contact_info, status, is_major, assigned_group_id, assigned_agent_id,
      parent_incident_id, problem_id, asset_id, ci_id, escalation_level,
      sla_response_due, sla_resolution_due, sla_responded_at, sla_resolved_at,
      sla_paused, sla_breached, root_cause, resolution_code, resolution_notes,
      reopen_count, csat_rating, ai_confidence, created_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);
  for (const i of incData) incStmt.run(...i);

  const iMap = Object.fromEntries(db.prepare(`SELECT number, id FROM incidents`).all().map((r) => [r.number, r.id]));

  // Service Requests (8)
  const reqData = [
    ['REQ000101', catMap['CAT-001'], 'software', 'IT', 'Software Licenses', 'Adobe Creative Cloud License for Priya Sharma', 'Need Illustrator and Acrobat Pro to produce architecture diagrams and RFP PDFs.', 'Q1 product documentation & design review deliverables.', uMap['employee@nexusdesk.com'], uMap['employee@nexusdesk.com'], deptMap.ENG, 'P3', 'Pending Approval', 'Pending', gMap['GRP-SD'], uMap['agent@nexusdesk.com'], hoursFromNow(48), hoursFromNow(24), 0, JSON.stringify({ software_name: 'Adobe Creative Cloud', software_version: '2026', os: 'macOS 15.2', asset_id: 'AST000101', install_type: 'Self-Service MDM', licence_required: true })],
    ['REQ000102', catMap['CAT-006'], 'hardware', 'IT', 'Hardware Requests', 'Replacement Laptop for Rohan Kapoor (Battery Safety)', 'Requesting new ThinkPad / HP laptop to replace AST000104 experiencing battery swelling.', 'Required to maintain uninterrupted financial close operations.', uMap['rohan.kapoor@nexusdesk.com'], uMap['rohan.kapoor@nexusdesk.com'], deptMap.FIN, 'P2', 'Pending Approval', 'Pending', gMap['GRP-EUC'], uMap['agent@nexusdesk.com'], hoursFromNow(72), hoursFromNow(40), 0, JSON.stringify({ hardware_type: 'Laptop', preferred_model: 'ThinkPad X1 Carbon Gen 12', asset_to_replace: 'AST000104', shipping_location: 'Bengaluru HQ' })],
    ['REQ000103', catMap['CAT-011'], 'access', 'IT', 'Access Management', 'Read-Only Access to Production Analytics DB', 'Need SELECT access on reporting schema for Q4 cohort retention analysis.', 'Approved analytics sprint — temporary 30-day access.', uMap['employee@nexusdesk.com'], uMap['employee@nexusdesk.com'], deptMap.ENG, 'P2', 'Pending Approval', 'Pending', gMap['GRP-SEC'], uMap['arjun.mehta@nexusdesk.com'], hoursFromNow(16), hoursFromNow(12), 0, JSON.stringify({ system_name: 'prod-pg-primary-01', access_level: 'Read-Only (30 days)', environment: 'Production', privileged: true })],
    ['REQ000104', catMap['CAT-008'], 'hardware', 'IT', 'Hardware Requests', 'Ergonomic Wireless Keyboard & Mouse Bundle', 'Requesting wireless keyboard/mouse set for hybrid home desk.', 'Improve posture and productivity on extended shifts.', uMap['maya.patel@nexusdesk.com'], uMap['maya.patel@nexusdesk.com'], deptMap.HR, 'P4', 'In Progress', 'Approved', gMap['GRP-EUC'], uMap['hannah.brooks@nexusdesk.com'], hoursFromNow(24), hoursFromNow(18), 0, JSON.stringify({ hardware_type: 'Keyboard & Mouse', delivery: 'Singapore Office Locker 12' })],
    ['REQ000105', catMap['CAT-002'], 'software', 'IT', 'Software Installation', 'JetBrains DataGrip License Renewal', 'Annual renewal of JetBrains license for database schema work.', 'Continued engineering tooling access.', uMap['employee@nexusdesk.com'], uMap['employee@nexusdesk.com'], deptMap.ENG, 'P3', 'Approved', 'Approved', gMap['GRP-EUC'], uMap['agent@nexusdesk.com'], hoursFromNow(12), hoursFromNow(8), 0, JSON.stringify({ software_name: 'JetBrains DataGrip', software_version: '2025.3', os: 'macOS', licence_required: true })],
    ['REQ000106', catMap['CAT-014'], 'general', 'HR', 'Onboarding & Exit', 'New Hire IT Onboarding — Lucas Rivera (Starts Jan 5)', 'Full starter kit: MacBook Pro, Entra ID, Slack, Jira, GitHub, Building Badge.', 'New Senior Data Engineer joining Platform Analytics.', uMap['maya.patel@nexusdesk.com'], null, deptMap.ENG, 'P3', 'In Progress', 'Approved', gMap['GRP-SD'], uMap['hannah.brooks@nexusdesk.com'], hoursFromNow(96), hoursFromNow(72), 0, JSON.stringify({ start_date: '2027-01-05', department: 'Engineering', role: 'Senior Data Engineer', location: 'London Office' })],
    ['REQ000107', catMap['CAT-010'], 'access', 'IT', 'Access Management', 'Corporate VPN Access for Traveling Analyst', 'Enable GlobalProtect VPN with EU/APAC gateways.', 'International client site visit.', uMap['rohan.kapoor@nexusdesk.com'], uMap['rohan.kapoor@nexusdesk.com'], deptMap.FIN, 'P3', 'Completed', 'Approved', gMap['GRP-NET'], uMap['arjun.mehta@nexusdesk.com'], daysAgo(3), daysAgo(3), 0, JSON.stringify({ access_level: 'GlobalProtect Standard', gateways: 'EU, APAC' })],
    ['REQ000108', catMap['CAT-013'], 'general', 'IT', 'Account & Security', 'Self-Service Account Unlock', 'Account locked after 5 failed password attempts while returning from leave.', 'Restore immediate access to Outlook and Teams.', uMap['approver@nexusdesk.com'], uMap['approver@nexusdesk.com'], deptMap.ENG, 'P3', 'Completed', 'Not Required', gMap['GRP-SD'], uMap['agent@nexusdesk.com'], daysAgo(6), daysAgo(6), 0, JSON.stringify({ verification: 'MFA Push Verified' })],
  ];

  const reqStmt = db.prepare(`
    INSERT INTO service_requests (
      number, catalogue_item_id, request_type, department_scope, category, title, description,
      business_justification, requester_id, requested_for_id, department_id, priority, status,
      approval_status, assigned_group_id, assigned_agent_id, target_date, sla_due_at, sla_breached, details_json
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);
  for (const r of reqData) reqStmt.run(...r);

  const rMap = Object.fromEntries(db.prepare(`SELECT number, id FROM service_requests`).all().map((r) => [r.number, r.id]));

  // Changes (5)
  const chgData = [
    ['CHG000101', 'Upgrade Kubernetes Control Plane to v1.32', 'Rolling upgrade of prod-app-cluster-01 worker nodes and API server.', 'Normal', 'Approval', 'P2', 'High', 'Security patches and EOL remediation for K8s 1.31.', 'Brief pod rescheduling (<30s per service); zero expected user downtime.', '1. Snapshot etcd 2. Upgrade control plane 3. Cordon/drain nodes 1 by 1 4. Smoke test ERP API.', 'Revert node group launch template to v1.31 AMI and restore etcd snapshot if errors >1%.', 'Run full synthetic transaction suite on staging and production canary.', hoursFromNow(48), hoursFromNow(52), uMap['engineer@nexusdesk.com'], gMap['GRP-INFRA'], uMap['manager@nexusdesk.com'], 1, 'Pending', null, ciMap['CI-SRV-001']],
    ['CHG000102', 'GlobalProtect VPN Gateway MTU Profile v6.2', 'Set default tunnel MTU to 1280 to resolve macOS 15.2 disconnect problem (PRB000101).', 'Standard', 'Scheduled', 'P2', 'Low', 'Eliminates recurring VPN drops affecting ~140 macOS engineers.', 'Sub-second tunnel renegotiation on next reconnect.', 'Push policy template v6.2 via Panorama to EU & APAC gateways.', 'Roll back Panorama template commit to v6.1.', 'Test macOS 15.2, Windows 11, and iOS clients for 2-hour stability.', hoursFromNow(6), hoursFromNow(7), uMap['arjun.mehta@nexusdesk.com'], gMap['GRP-NET'], uMap['manager@nexusdesk.com'], 0, 'Approved', 'Standard pre-approved network policy change.', ciMap['CI-NET-002']],
    ['CHG000103', 'Emergency Patch: OpenSSL TLS Vulnerability Remediation', 'Deploy critical CVE patch across perimeter load balancers and API nodes.', 'Emergency', 'Implementation', 'P1', 'High', 'Critical CVSS 9.1 security advisory requires patching within 24 hours.', 'Active connections may reset once during nginx reload.', 'Apply package upgrade sequentially with drain checks via Ansible playbook.', 'Restore previous container image tag and reload ingress.', 'Verify TLS 1.3 handshake and run Qualys vulnerability scan.', hoursFromNow(-1), hoursFromNow(2), uMap['arjun.mehta@nexusdesk.com'], gMap['GRP-SEC'], uMap['admin@nexusdesk.com'], 1, 'Approved', 'Emergency CAB approved via war-room bridge.', ciMap['CI-NET-001']],
    ['CHG000104', 'Add Composite Index to ERP invoice_audit Table', 'Create concurrent index to eliminate month-end DB pool exhaustion (PRB000103).', 'Normal', 'Assessment', 'P2', 'Medium', 'Drops invoice query time from 4.2s to 45ms.', 'CREATE INDEX CONCURRENTLY avoids table write locks.', 'Execute migration script 20261229_idx_invoice_audit.sql during low-traffic window.', 'DROP INDEX CONCURRENTLY if replication lag exceeds 5s.', 'EXPLAIN ANALYZE verification on staging replica with prod-sized dataset.', hoursFromNow(24), hoursFromNow(26), uMap['engineer@nexusdesk.com'], gMap['GRP-INFRA'], uMap['manager@nexusdesk.com'], 1, 'Pending', null, ciMap['CI-SRV-002']],
    ['CHG000105', 'Deploy Universal Print Driver v7.1 via Intune', 'Replace legacy PCL6 driver causing Floor 4 spooler hangs.', 'Standard', 'Closed', 'P4', 'Low', 'Resolves PRB000104 permanently.', 'No downtime; applies silently on reboot.', 'Assign Intune Win32 app package to All Corporate Workstations.', 'Re-target legacy driver package.', 'Verified PDF duplex print across 5 test laptops.', daysAgo(14), daysAgo(13.5), uMap['agent@nexusdesk.com'], gMap['GRP-EUC'], uMap['manager@nexusdesk.com'], 0, 'Approved', 'Completed with zero errors.', null],
  ];
  const chgStmt = db.prepare(`
    INSERT INTO changes (
      number, title, description, change_type, status, priority, risk_level,
      business_justification, impact_analysis, implementation_plan, backout_plan, testing_plan,
      planned_start, planned_end, owner_id, support_group_id, approver_id,
      cab_required, cab_status, cab_notes, affected_ci_id
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);
  for (const c of chgData) chgStmt.run(...c);

  const chgMap = Object.fromEntries(db.prepare(`SELECT number, id FROM changes`).all().map((r) => [r.number, r.id]));

  // Approvals (5 pending + 2 decided)
  const appStmt = db.prepare(`
    INSERT INTO approvals (entity_type, entity_id, entity_number, title, approval_stage, requester_id, approver_id, approver_role, status, business_justification, decision_comments, decided_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);
  appStmt.run('request', rMap.REQ000101, 'REQ000101', 'Adobe Creative Cloud License for Priya Sharma', 'Manager Approval', uMap['employee@nexusdesk.com'], uMap['approver@nexusdesk.com'], 'approver', 'Pending', 'Q1 product documentation & design review deliverables.', null, null);
  appStmt.run('request', rMap.REQ000102, 'REQ000102', 'Replacement Laptop for Rohan Kapoor (Battery Safety)', 'Manager Approval', uMap['rohan.kapoor@nexusdesk.com'], uMap['manager@nexusdesk.com'], 'it_manager', 'Pending', 'Safety replacement for swelling battery on AST000104.', null, null);
  appStmt.run('request', rMap.REQ000103, 'REQ000103', 'Read-Only Access to Production Analytics DB', 'Security & Privileged Access Approval', uMap['employee@nexusdesk.com'], uMap['approver@nexusdesk.com'], 'approver', 'Pending', 'Temporary 30-day access for Q4 cohort retention analysis.', null, null);
  appStmt.run('change', chgMap.CHG000101, 'CHG000101', 'Upgrade Kubernetes Control Plane to v1.32', 'CAB Approval', uMap['engineer@nexusdesk.com'], uMap['manager@nexusdesk.com'], 'it_manager', 'Pending', 'Security patches and EOL remediation for K8s 1.31.', null, null);
  appStmt.run('request', rMap.REQ000105, 'REQ000105', 'JetBrains DataGrip License Renewal', 'Manager Approval', uMap['employee@nexusdesk.com'], uMap['approver@nexusdesk.com'], 'approver', 'Approved', 'Continued engineering tooling access.', 'Approved — active backend engineer budget.', daysAgo(2));
  appStmt.run('request', rMap.REQ000107, 'REQ000107', 'Corporate VPN Access for Traveling Analyst', 'IT Security Approval', uMap['rohan.kapoor@nexusdesk.com'], uMap['manager@nexusdesk.com'], 'it_manager', 'Approved', 'International client site visit.', 'Approved with MFA enforcement.', daysAgo(4));

  // Knowledge Base Articles (10)
  const kbData = [
    ['KB000101', 'How to Fix GlobalProtect VPN Disconnects on macOS 15', 'VPN Troubleshooting', 'vpn,macos,globalprotect,mtu,disconnect', 'Step-by-step workaround for recurring VPN drops after updating to macOS 15.2.', '## Symptoms\nVPN tunnel drops every 30–45 minutes with error **GP-TLS-1042**.\n\n## Resolution / Workaround\n1. Open **GlobalProtect** → Menu → **Settings**.\n2. Under **Connection**, verify your gateway is set to `eu-backup.nexusdesk.com`.\n3. Restart the client service (`sudo launchctl kickstart -k system/com.paloaltonetworks.gp.pangpsd`).\n4. Re-authenticate using your corporate SSO + MFA push.\n\n## Permanent Fix\nNetwork Ops is rolling out Gateway Profile v6.2 automatically via **CHG000102**.', 'Published', 2, uMap['arjun.mehta@nexusdesk.com'], uMap['manager@nexusdesk.com'], 482, 94, 5],
    ['KB000102', 'Rebuild Outlook Search Index on Windows 11', 'Outlook Configuration', 'outlook,search,windows,indexing,email', 'Fix missing or incomplete search results in classic and new Outlook.', '## Cause\nCumulative Windows updates can lock the local Windows Search index alongside OneDrive sync.\n\n## Steps\n1. Close Outlook completely.\n2. Open **Control Panel** → **Indexing Options**.\n3. Click **Advanced** → **Troubleshooting** → **Rebuild**.\n4. Allow 15–30 minutes for re-indexing to complete.\n\n> Tip: Use Outlook Web (OWA) while the desktop index rebuilds.', 'Published', 1, uMap['agent@nexusdesk.com'], uMap['manager@nexusdesk.com'], 361, 72, 4],
    ['KB000103', 'Self-Service Password Reset & Account Unlock Guide', 'Password Management', 'password,reset,unlock,mfa,sso,okta', 'Reset your corporate password or unlock your account in under 2 minutes.', '## Steps\n1. Visit the **NexusDesk Service Catalogue** and select **Password Reset / Account Unlock**.\n2. Verify your identity via **Microsoft Authenticator / Duo MFA push**.\n3. Choose a passphrase with at least **14 characters** including uppercase, number, and symbol.\n4. Wait 60 seconds for Entra ID sync across devices.\n\nIf you remain locked out, start a **Live Chat** with Service Desk L1.', 'Published', 3, uMap['agent@nexusdesk.com'], uMap['manager@nexusdesk.com'], 895, 210, 6],
    ['KB000104', 'Troubleshooting Corporate Wi-Fi (CorpNet-5G) Drops', 'Network Connectivity', 'wifi,network,dns,corpnet,dhcp', 'Quick diagnostics for Wi-Fi authentication loops and DNS failures.', '## Quick Checklist\n1. Toggle Wi-Fi off for 10 seconds and reconnect to **CorpNet-5G**.\n2. Forget saved network profile and re-import certificate via Company Portal.\n3. Flush DNS cache:\n   - Windows: `ipconfig /flushdns`\n   - macOS: `sudo dscacheutil -flushcache; sudo killall -HUP mDNSResponder`\n4. Confirm corporate proxy auto-config is enabled.', 'Published', 1, uMap['arjun.mehta@nexusdesk.com'], uMap['manager@nexusdesk.com'], 294, 58, 3],
    ['KB000105', 'Software Installation Approval Policy & Supported Apps', 'Software Installation', 'software,install,license,approval,policy', 'Understand which apps require manager approval and how automated MDM deployment works.', '## Policy Overview\nAll licensed software and privileged developer tools require:\n- **Line Manager Approval** (cost & business justification)\n- **IT Security Review** (version & vulnerability verification)\n\nOnce approved, applications deploy automatically via **Jamf / Intune Self-Service** within 24 hours.', 'Published', 1, uMap['manager@nexusdesk.com'], uMap['admin@nexusdesk.com'], 418, 86, 2],
    ['KB000106', 'Fix Microsoft Teams Screen Share Freezing or Low Quality', 'Microsoft Office', 'teams,office,365,screen share,video', 'Clear Teams cache and optimize hardware acceleration for crisp presentations.', '## Steps\n1. Quit Microsoft Teams completely.\n2. Clear cache folder:\n   - Windows: `%appdata%\\Microsoft\\Teams`\n   - macOS: `~/Library/Caches/com.microsoft.teams2`\n3. Relaunch Teams and disable **GPU hardware acceleration** under Settings → General.\n4. Ensure QoS UDP ports 3478–3481 are allowed.', 'Published', 2, uMap['hannah.brooks@nexusdesk.com'], uMap['manager@nexusdesk.com'], 276, 61, 4],
    ['KB000107', 'Identifying & Reporting Phishing or Spoofed Emails', 'Security Guidelines', 'phishing,security,email,spoof,bec', 'What to do immediately if you receive a suspicious invoice or credential prompt.', '## Red Flags\n- Urgent wire transfers or changed vendor bank details\n- External lookalike sender domains\n- Unexpected MFA approval prompts\n\n## Immediate Actions\n1. **Do NOT click links or download attachments.**\n2. Forward the email using the **Report Phishing** ribbon button.\n3. Raise a **P1 Security Incident** immediately if credentials were entered.', 'Published', 2, uMap['arjun.mehta@nexusdesk.com'], uMap['admin@nexusdesk.com'], 539, 134, 1],
    ['KB000108', 'Docker Desktop & WSL2 Startup Troubleshooting', 'Windows Troubleshooting', 'docker,wsl2,windows,hyper-v,virtualization', 'Resolve HCS_E_SERVICE_NOT_AVAILABLE after Windows cumulative updates.', '## Fix\nOpen PowerShell as Administrator:\n```powershell\ndism.exe /online /enable-feature /featurename:VirtualMachinePlatform /all /norestart\nwsl --update\n```\nReboot your workstation and launch Docker Desktop. If error persists, run `wsl --set-default-version 2`.', 'Published', 1, uMap['agent@nexusdesk.com'], uMap['manager@nexusdesk.com'], 198, 49, 2],
    ['KB000109', 'Battery Safety & Hardware Replacement Procedure', 'Hardware Troubleshooting', 'hardware,battery,laptop,warranty,replacement', 'Steps to safely handle swollen batteries or overheating laptops.', '## Safety Warning\nStop charging immediately and power down the device if the trackpad lifts or chassis bulges.\n\n1. Move laptop to a non-flammable surface.\n2. Raise a **Hardware Failure** incident and a **Replacement Laptop** request.\n3. IT will arrange an insured courier pickup and loaner laptop within 4 hours.', 'Published', 1, uMap['agent@nexusdesk.com'], uMap['manager@nexusdesk.com'], 165, 44, 0],
    ['KB000110', 'ERP Portal Error Codes & Escalation Contacts', 'Application Support', 'erp,504,timeout,billing,application', 'Reference guide for common Customer ERP Portal errors and escalation matrix.', '## Common Codes\n- **HTTP 504 Gateway Timeout**: Indicates DB connection pool saturation. Escalate to Infrastructure L3.\n- **ERR-FIN-401**: Missing cost center code on vendor entity. Assign to Enterprise Applications.\n- **SSO-LOOP**: Clear browser cookies and re-initiate Entra ID login.', 'Published', 1, uMap['engineer@nexusdesk.com'], uMap['manager@nexusdesk.com'], 212, 53, 2],
  ];
  const kbStmt = db.prepare(`
    INSERT INTO knowledge_articles (number, title, category, tags, summary, content, status, version, author_id, approver_id, views, helpful_count, not_helpful_count)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);
  for (const k of kbData) kbStmt.run(...k);

  // Comments & Work Notes
  const comStmt = db.prepare(`INSERT INTO comments (entity_type, entity_id, author_id, body, is_internal, created_at) VALUES (?, ?, ?, ?, ?, ?)`);
  comStmt.run('incident', iMap.INC000101, uMap['employee@nexusdesk.com'], 'This happens on both office Wi-Fi and home broadband after the macOS 15.2 update yesterday.', 0, daysAgo(0.9));
  comStmt.run('incident', iMap.INC000101, uMap['arjun.mehta@nexusdesk.com'], 'Confirmed MTU mismatch in GlobalProtect telemetry. Linked to Problem PRB000101.', 1, daysAgo(0.7));
  comStmt.run('incident', iMap.INC000101, uMap['arjun.mehta@nexusdesk.com'], 'Hi Priya, we have switched your profile to the backup EU gateway while CHG000102 rolls out tonight. Please test and let us know.', 0, daysAgo(0.5));
  comStmt.run('incident', iMap.INC000102, uMap['engineer@nexusdesk.com'], 'Major incident bridge opened. Seeing 790/800 active connections in PgBouncer pool.', 1, daysAgo(0.25));
  comStmt.run('incident', iMap.INC000102, uMap['engineer@nexusdesk.com'], 'Finance team: we increased pool capacity temporarily as mitigation; invoice posting is recovering. Permanent index fix tracked in CHG000104.', 0, daysAgo(0.15));
  comStmt.run('incident', iMap.INC000104, uMap['agent@nexusdesk.com'], 'Safety advisory sent to user. Ordered warranty depot battery replacement from HP (case #HP-99412).', 1, daysAgo(2));

  // Chat Conversations & Messages
  const c1 = db.prepare(`
    INSERT INTO chat_conversations (title, conv_type, requester_id, assigned_agent_id, support_group_id, incident_id, status, escalation_level)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?)
  `).run('VPN dropping on macOS 15.2', 'support', uMap['employee@nexusdesk.com'], uMap['agent@nexusdesk.com'], gMap['GRP-SD'], iMap.INC000101, 'Open', 'L2');
  const conv1Id = Number(c1.lastInsertRowid);

  const msgStmt = db.prepare(`
    INSERT INTO chat_messages (conversation_id, sender_id, sender_name, sender_role, body, is_internal, is_read, created_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?)
  `);
  msgStmt.run(conv1Id, uMap['employee@nexusdesk.com'], 'Priya Sharma', 'employee', 'Hi team, my GlobalProtect VPN keeps disconnecting every 45 minutes since I updated to macOS 15.2.', 0, 1, daysAgo(0.4));
  msgStmt.run(conv1Id, null, 'NexusDesk AI Assistant', 'ai', 'I categorized this as **VPN Issues** (Priority **P2**). Recommended guide: **How to Fix GlobalProtect VPN Disconnects on macOS 15** (KB000101). Connecting you to an agent now.', 0, 1, daysAgo(0.39));
  msgStmt.run(conv1Id, uMap['agent@nexusdesk.com'], 'Marcus Vance', 'agent_l1', 'Hi Priya! I see we have an active known error (PRB000101) for this exact macOS build. I linked this chat to INC000101 and escalated it to our Network Ops team.', 0, 1, daysAgo(0.35));
  msgStmt.run(conv1Id, uMap['agent@nexusdesk.com'], 'Marcus Vance', 'agent_l1', 'Internal note: Arjun confirmed user profile moved to backup gateway pool.', 1, 1, daysAgo(0.34));

  const c2 = db.prepare(`
    INSERT INTO chat_conversations (title, conv_type, requester_id, assigned_agent_id, support_group_id, status, escalation_level)
    VALUES (?, ?, ?, ?, ?, ?, ?)
  `).run('Need help installing DBeaver', 'support', uMap['rohan.kapoor@nexusdesk.com'], uMap['hannah.brooks@nexusdesk.com'], gMap['GRP-SD'], 'Open', 'L1');
  const conv2Id = Number(c2.lastInsertRowid);
  msgStmt.run(conv2Id, uMap['rohan.kapoor@nexusdesk.com'], 'Rohan Kapoor', 'employee', 'Hey, can someone help me get DBeaver installed for checking our analytics CSV exports?', 0, 1, daysAgo(0.1));
  msgStmt.run(conv2Id, uMap['hannah.brooks@nexusdesk.com'], 'Hannah Brooks', 'agent_l1', 'Sure Rohan! You can request it via Service Catalogue → Database Client (DBeaver). It only needs quick IT review.', 0, 0, daysAgo(0.05));

  // Notifications
  const notStmt = db.prepare(`
    INSERT INTO notifications (user_id, type, title, message, entity_type, entity_id, entity_number, is_read)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?)
  `);
  notStmt.run(uMap['employee@nexusdesk.com'], 'status', 'Incident INC000101 Updated', 'Arjun Mehta moved your VPN issue to backup EU gateway.', 'incident', iMap.INC000101, 'INC000101', 0);
  notStmt.run(uMap['employee@nexusdesk.com'], 'approval', 'Request REQ000105 Approved', 'Your JetBrains DataGrip renewal has been approved by Sarah Jenkins.', 'request', rMap.REQ000105, 'REQ000105', 0);
  notStmt.run(uMap['agent@nexusdesk.com'], 'sla', 'SLA Breach Alert: INC000104', 'Hardware failure ticket INC000104 has exceeded its resolution target.', 'incident', iMap.INC000104, 'INC000104', 0);
  notStmt.run(uMap['agent@nexusdesk.com'], 'assign', 'New P1 Security Incident INC000105', 'Phishing email impersonating CFO wire request requires attention.', 'incident', iMap.INC000105, 'INC000105', 0);
  notStmt.run(uMap['approver@nexusdesk.com'], 'approval', '2 Pending Approvals Waiting', 'REQ000101 (Adobe CC) and REQ000103 (Prod DB Read-Only) await your decision.', 'request', rMap.REQ000101, 'REQ000101', 0);
  notStmt.run(uMap['manager@nexusdesk.com'], 'major', 'Major Incident Active: INC000102', 'ERP Portal 504 errors impacting 65 Finance users.', 'incident', iMap.INC000102, 'INC000102', 0);
  notStmt.run(uMap['admin@nexusdesk.com'], 'change', 'Emergency Change CHG000103 In Implementation', 'OpenSSL TLS patch rollout in progress across perimeter gateways.', 'change', chgMap.CHG000103, 'CHG000103', 0);

  // Feedback
  const fbStmt = db.prepare(`INSERT INTO feedback (entity_type, entity_id, entity_number, user_id, rating, comment) VALUES (?, ?, ?, ?, ?, ?)`);
  fbStmt.run('incident', iMap.INC000110, 'INC000110', uMap['employee@nexusdesk.com'], 5, 'Super fast fix, WSL2 worked immediately after reboot!');
  fbStmt.run('incident', iMap.INC000111, 'INC000111', uMap['rohan.kapoor@nexusdesk.com'], 4, 'Quick hotfix from L2 team.');
  fbStmt.run('incident', iMap.INC000112, 'INC000112', uMap['approver@nexusdesk.com'], 5, 'Clear and polite support.');

  // Audit Logs
  const audStmt = db.prepare(`INSERT INTO audit_logs (user_id, user_name, action, entity_type, entity_id, entity_number, details, ip_address) VALUES (?, ?, ?, ?, ?, ?, ?, ?)`);
  audStmt.run(uMap['employee@nexusdesk.com'], 'Priya Sharma', 'INCIDENT_CREATED', 'incident', iMap.INC000101, 'INC000101', 'Created VPN incident with auto-priority P2', '10.20.14.52');
  audStmt.run(uMap['arjun.mehta@nexusdesk.com'], 'Arjun Mehta', 'INCIDENT_ESCALATED', 'incident', iMap.INC000101, 'INC000101', 'Escalated from L1 to L2 Network & VPN Operations', '10.20.11.18');
  audStmt.run(uMap['engineer@nexusdesk.com'], 'Elena Rostova', 'MAJOR_INCIDENT_DECLARED', 'incident', iMap.INC000102, 'INC000102', 'Declared Major Incident for ERP 504 outage', '10.10.5.90');
  audStmt.run(uMap['approver@nexusdesk.com'], 'Sarah Jenkins', 'APPROVAL_GRANTED', 'request', rMap.REQ000105, 'REQ000105', 'Approved JetBrains DataGrip license renewal', '10.40.2.15');
  audStmt.run(uMap['admin@nexusdesk.com'], 'Alex Mercer', 'CHANGE_APPROVED', 'change', chgMap.CHG000103, 'CHG000103', 'Emergency CAB approval granted for OpenSSL patch', '10.20.1.5');

  // Set counters above seeded records
  const cStmt = db.prepare(`INSERT OR REPLACE INTO counters (prefix, value) VALUES (?, ?)`);
  cStmt.run('INC', 114);
  cStmt.run('REQ', 108);
  cStmt.run('PRB', 104);
  cStmt.run('CHG', 105);
  cStmt.run('AST', 112);
  cStmt.run('KB', 110);

  return true;
}

// Allow direct invocation: `node src/seed.js`
if (process.argv[1] && process.argv[1].endsWith('seed.js')) {
  const force = process.argv.includes('--force');
  const didSeed = seedDatabase({ force });
  console.log(didSeed ? 'Database seeded successfully.' : 'Database already seeded (pass --force to re-seed).');
}
