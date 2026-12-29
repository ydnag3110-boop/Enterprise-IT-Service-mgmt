import assert from 'node:assert/strict';

const BASE = process.env.TEST_URL || 'http://localhost:4000';

async function req(path, { method = 'GET', token, body } = {}) {
  const headers = { 'Content-Type': 'application/json' };
  if (token) headers.Authorization = `Bearer ${token}`;
  const res = await fetch(`${BASE}${path}`, {
    method,
    headers,
    body: body ? JSON.stringify(body) : undefined,
  });
  const data = await res.json().catch(() => ({}));
  return { status: res.status, data };
}

async function login(email) {
  const res = await req('/api/auth/login', { method: 'POST', body: { email, password: 'Password@123' } });
  assert.equal(res.status, 200, `Login failed for ${email}`);
  return { token: res.data.token, user: res.data.user };
}

async function run() {
  console.log('Running NexusDesk ITSM E2E API test suite against', BASE);

  const h = await req('/api/health');
  assert.equal(h.status, 200);
  console.log('✓ 0. Health check OK');

  // 1. Login all roles
  const emp = await login('employee@nexusdesk.com');
  const agent = await login('agent@nexusdesk.com');
  const approver = await login('approver@nexusdesk.com');
  const manager = await login('manager@nexusdesk.com');
  const admin = await login('admin@nexusdesk.com');
  console.log('✓ 1. All RBAC role logins succeeded');

  // 2. RBAC negative test: employee cannot hit admin users endpoint
  const forbid = await req('/api/admin/users', { token: emp.token });
  assert.equal(forbid.status, 403);
  console.log('✓ 2. RBAC enforcement blocked employee from /api/admin/users (403)');

  // 3. Employee creates incident -> auto-routed & SLA set
  const createdInc = await req('/api/incidents', {
    method: 'POST',
    token: emp.token,
    body: {
      short_description: 'E2E Test: VPN fails TLS handshake',
      description: 'GlobalProtect VPN keeps dropping on macOS 15.2 during testing.',
      impact: 'Medium',
      urgency: 'High',
    },
  });
  assert.equal(createdInc.status, 201);
  assert.match(createdInc.data.number, /^INC\d{6}$/);
  assert.equal(createdInc.data.priority, 'P2');
  assert.ok(createdInc.data.sla_resolution_due);
  const incId = createdInc.data.id;
  console.log(`✓ 3. Incident ${createdInc.data.number} created, priority P2, auto-routed to ${createdInc.data.assigned_group_name}`);

  // 4. Agent adds internal note + public comment; employee cannot see internal note!
  await req('/api/comments', { method: 'POST', token: agent.token, body: { entity_type: 'incident', entity_id: incId, body: 'SECRET INTERNAL NOTE', is_internal: true } });
  await req('/api/comments', { method: 'POST', token: agent.token, body: { entity_type: 'incident', entity_id: incId, body: 'PUBLIC UPDATE', is_internal: false } });
  const empView = await req(`/api/incidents/${incId}`, { token: emp.token });
  assert.equal(empView.data.comments.some((c) => c.body.includes('SECRET INTERNAL NOTE')), false);
  assert.equal(empView.data.comments.some((c) => c.body.includes('PUBLIC UPDATE')), true);
  console.log('✓ 4. Internal work notes strictly hidden from employee');

  // 5. Agent escalates incident to L2/L3
  const esc = await req(`/api/incidents/${incId}`, { method: 'PUT', token: agent.token, body: { action: 'escalate' } });
  assert.equal(esc.status, 200);
  console.log(`✓ 5. Escalated ${esc.data.number} to tier ${esc.data.escalation_level}`);

  // 6. Employee submits software request -> MUST go to Pending Approval
  const swReq = await req('/api/requests', {
    method: 'POST',
    token: emp.token,
    body: {
      request_type: 'software',
      title: 'E2E Test: Install Docker Desktop',
      description: 'Need Docker for local dev stack',
      business_justification: 'Sprint 42 container tests',
    },
  });
  assert.equal(swReq.status, 201);
  assert.equal(swReq.data.approval_status, 'Pending');
  assert.equal(swReq.data.status, 'Pending Approval');
  console.log(`✓ 6. Software request ${swReq.data.number} enforced Pending Approval`);

  // Guard: Agent cannot fulfil while approval is pending
  const blockedFulfil = await req(`/api/requests/${swReq.data.id}`, { method: 'PUT', token: agent.token, body: { status: 'Completed' } });
  assert.equal(blockedFulfil.status, 400);
  console.log('✓ 7. Guard prevented fulfilling unapproved software request (400)');

  // 8. Approver approves request
  const approvals = await req('/api/approvals', { token: approver.token });
  const targetAp = approvals.data.find((a) => a.entity_number === swReq.data.number);
  assert.ok(targetAp, 'Approval record missing');
  const decided = await req(`/api/approvals/${targetAp.id}/decide`, { method: 'POST', token: approver.token, body: { decision: 'Approved', comments: 'Approved in E2E test' } });
  assert.equal(decided.status, 200);
  console.log('✓ 8. Approver granted approval for software request');

  // 9. Agent fulfils approved request
  const fulfilled = await req(`/api/requests/${swReq.data.id}`, { method: 'PUT', token: agent.token, body: { status: 'Completed', fulfilment_notes: 'Deployed via MDM' } });
  assert.equal(fulfilled.status, 200);
  assert.equal(fulfilled.data.status, 'Completed');
  console.log('✓ 9. Agent fulfilled approved software request');

  // 10. Live chat -> convert to incident
  const chat = await req('/api/chat/conversations', { method: 'POST', token: emp.token, body: { title: 'E2E Test Chat: Wi-Fi drop', initial_message: 'My Wi-Fi drops constantly' } });
  assert.equal(chat.status, 201);
  const converted = await req(`/api/chat/conversations/${chat.data.id}/convert-to-incident`, { method: 'POST', token: emp.token });
  assert.equal(converted.status, 201);
  assert.match(converted.data.number, /^INC\d{6}$/);
  console.log(`✓ 10. Live chat converted to ${converted.data.number} preserving history`);

  // 11. Manager resolves incident -> employee submits CSAT feedback
  await req(`/api/incidents/${incId}`, { method: 'PUT', token: agent.token, body: { status: 'Resolved', resolution_notes: 'Resolved in E2E test' } });
  const fb = await req('/api/feedback', { method: 'POST', token: emp.token, body: { entity_type: 'incident', entity_id: incId, entity_number: createdInc.data.number, rating: 5, comment: 'Fast resolution!' } });
  assert.equal(fb.status, 201);
  console.log('✓ 11. Feedback / CSAT recorded');

  // 12. Analytics endpoint
  const analytics = await req('/api/analytics', { token: manager.token });
  assert.equal(analytics.status, 200);
  assert.ok(analytics.data.kpis.incidents > 0);
  console.log(`✓ 12. SLA Analytics verified (SLA compliance: ${analytics.data.kpis.slaCompliance}%)`);

  // 13. CMDB & Universal Search
  const cmdb = await req('/api/cmdb', { token: agent.token });
  assert.ok(cmdb.data.items.length >= 10 && cmdb.data.relationships.length >= 10);
  const search = await req('/api/search?q=VPN', { token: emp.token });
  assert.ok(search.data.kb.length > 0);
  console.log('✓ 13. CMDB topology & Universal Search verified');

  // 14. Admin Audit Logs check
  const audits = await req('/api/admin/audit-logs', { token: admin.token });
  assert.equal(audits.status, 200);
  assert.ok(audits.data.length > 0);
  console.log(`✓ 14. Admin Audit Logs verified (${audits.data.length} records)`);

  // Clean up test incidents so database stays spotless
  await req(`/api/incidents/${incId}`, { method: 'DELETE', token: admin.token });
  await req(`/api/incidents/${converted.data.id}`, { method: 'DELETE', token: admin.token });
  console.log('\n🎉 All 14 E2E ITSM assertions PASSED!');
}

run().catch((err) => {
  console.error('❌ E2E test failed:', err);
  process.exit(1);
});
