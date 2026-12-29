# NexusDesk — Enterprise IT Service Management (ITSM) & Incident Management Portal

A full-stack, ITIL-aligned Enterprise ITSM & Incident Management Portal inspired by **ServiceNow**, **Jira Service Management**, and **Freshservice**. Built with **three primary role-aware workspaces** (Employee, Service Desk, Administration), real-time WebSocket live chat, AI triage & recommendations, business-hour SLA tracking, approval workflows, CMDB topology, and executive SLA analytics.

## 1. Three Workspaces

| Workspace | Accent | Purpose |
|---|---|---|
| **Employee** | Blue | Self-service portal with AI Assist hero bar, quick resources, service catalogue, ticket tracking, live support chat & knowledge base. |
| **Service Desk** | Green | Jira SM-style incident queues, bulk assignment/status updates, SLA countdowns, live chat console, Problems & KEDB, Change Enablement (CAB), Assets & CMDB topology. |
| **Administration** | Purple | Executive SLA Performance Overview & Recharts analytics, Approvals Center, User/Role/Group management, SLA matrix config, AI toggles & immutable audit logs. |

## 2. Demo Accounts

All demo accounts share password: **`Password@123`** (one-click sign-in buttons are also provided on the login screen):

| Email | Name | Role | Default Workspace |
|---|---|---|---|
| `employee@nexusdesk.com` | Priya Sharma | Employee / End User | Employee |
| `agent@nexusdesk.com` | Marcus Vance | Service Desk Agent (L1) | Service Desk |
| `engineer@nexusdesk.com` | Elena Rostova | Technical Support Engineer (L2/L3) | Service Desk |
| `manager@nexusdesk.com` | David Chen | IT Manager / Service Desk Manager | Administration |
| `approver@nexusdesk.com` | Sarah Jenkins | Approver / Department Manager | Administration |
| `admin@nexusdesk.com` | Alex Mercer | System Administrator | Administration |

## 3. Architecture & Tech Stack

- **Frontend:** React 18, TypeScript, Vite, Tailwind CSS, Lucide Icons, Recharts (Light & Dark mode, responsive desktop/tablet/mobile).
- **Backend:** Node.js (v24+), Express REST API, WebSocket server (`ws`) for real-time chat, typing indicators, read receipts, and instant notifications.
- **Database:** Built-in `node:sqlite` (persistent WAL-mode relational SQLite DB at `backend/data/itsm.db`) with 25+ normalized tables, foreign keys, indexes, and automatic seed data. Zero external database setup needed for local runs.
- **Security:** `scrypt` salted password hashing with timing-safe verification, HMAC-SHA256 JWT tokens, strict frontend & backend RBAC, internal work note isolation, safe file upload whitelist & size cap (10 MB), mandatory approval workflow before software/privileged access fulfilment, security headers, and full audit logging.

## 4. Quick Start (Local)

> **Note:** On Windows, run scripts from PowerShell/Node directly if your path contains `&`.

```bash
# 1. Install dependencies
npm --prefix backend install
npm --prefix frontend install

# 2. Build frontend production bundle (served automatically by the backend)
cd frontend
node node_modules/typescript/bin/tsc -b
node node_modules/vite/bin/vite.js build
cd ..

# 3. Start unified API + WebSocket + Frontend server on http://localhost:4000
npm start
```

Open **http://localhost:4000** in your browser.

To reset & re-seed sample data at any time:
```bash
node backend/src/seed.js --force
```

### Development Mode (Hot Reload)
Run in two terminals:
```bash
npm run dev:backend   # http://localhost:4000 (API + WS)
npm run dev:frontend  # http://localhost:5173 (Vite dev proxy)
```

### Docker Deployment
```bash
docker compose up --build
```
The full platform will be available at **http://localhost:4000** with persistent volumes for database and attachments.

## 5. End-to-End Automated Tests

With the server running on `http://localhost:4000`, execute:
```bash
npm run test:e2e
```
Validates RBAC enforcement, incident creation & auto-routing, Impact × Urgency priority calculation, internal work note isolation, L1→L2 escalation, mandatory approval gating for software requests, approval decisions & notifications, fulfilment, live chat-to-incident conversion, CSAT feedback, SLA analytics, CMDB topology, universal search, and audit logs.

## 6. Key REST API Endpoints

| Module | Endpoints |
|---|---|
| Auth | `POST /api/auth/login`, `GET /api/auth/me`, `GET /api/auth/demo-users`, `PUT /api/auth/availability` |
| Dashboards | `GET /api/dashboard/employee`, `GET /api/dashboard/agent`, `GET /api/analytics` |
| AI & Search | `POST /api/ai/triage`, `GET /api/search?q=...` |
| Incidents | `GET/POST /api/incidents`, `GET/PUT/DELETE /api/incidents/:id`, `POST /api/incidents/bulk`, `GET /api/incidents/export/csv` |
| Requests & Catalogue | `GET/POST /api/catalogue`, `GET/POST /api/requests`, `GET/PUT /api/requests/:id` |
| Approvals | `GET /api/approvals`, `POST /api/approvals/:id/decide` |
| Problems & Changes | `GET/POST/PUT /api/problems`, `GET/POST/PUT /api/changes` |
| Assets & CMDB | `GET/POST/PUT /api/assets`, `GET /api/cmdb`, `POST /api/cmdb/items`, `POST /api/cmdb/relationships` |
| Knowledge Base | `GET/POST /api/kb`, `GET/PUT /api/kb/:id`, `POST /api/kb/:id/vote` |
| Live Chat & WS | `GET/POST /api/chat/conversations`, `GET/POST /api/chat/conversations/:id/messages`, `POST .../convert-to-incident`, `POST .../escalate`, `WS /ws?token=...` |
| Collaboration | `POST /api/comments`, `POST /api/attachments`, `GET /api/attachments/:id/download`, `POST /api/feedback` |
| Notifications | `GET /api/notifications`, `PUT /api/notifications/:id/read`, `POST /api/notifications/read-all`, `GET/PUT /api/notification-preferences` |
| Admin | `GET/POST/PUT /api/admin/users`, `POST /api/admin/departments`, `PUT /api/admin/sla/:priority`, `PUT /api/admin/settings/:key`, `GET /api/admin/audit-logs` |
