export type RoleCode = 'employee' | 'agent_l1' | 'engineer_l2' | 'it_manager' | 'approver' | 'admin';
export type WorkspaceId = 'employee' | 'service-desk' | 'admin';

export interface User {
  id: number;
  employee_id: string;
  name: string;
  email: string;
  role_code: RoleCode;
  role_name?: string;
  department_id?: number;
  department_name?: string;
  location_id?: number;
  location_name?: string;
  job_title?: string;
  phone?: string;
  avatar_color?: string;
  availability?: 'online' | 'away' | 'busy' | 'offline';
  is_active?: number;
  mfa_enabled?: number;
  last_login_at?: string;
}

export interface Incident {
  id: number;
  number: string;
  short_description: string;
  description: string;
  requester_id: number;
  requester_name?: string;
  requester_email?: string;
  requester_employee_id?: string;
  requester_color?: string;
  department_id?: number;
  department_name?: string;
  location_id?: number;
  location_name?: string;
  affected_service?: string;
  category: string;
  subcategory?: string;
  impact: string;
  urgency: string;
  priority: 'P1' | 'P2' | 'P3' | 'P4';
  affected_users?: string;
  business_impact?: string;
  contact_info?: string;
  status: string;
  is_major: number;
  assigned_group_id?: number;
  assigned_group_name?: string;
  assigned_group_tier?: string;
  assigned_agent_id?: number;
  assigned_agent_name?: string;
  assigned_agent_color?: string;
  parent_incident_id?: number;
  parent_incident_number?: string;
  problem_id?: number;
  problem_number?: string;
  problem_title?: string;
  asset_id?: number;
  asset_tag?: string;
  asset_name?: string;
  ci_id?: number;
  ci_code?: string;
  ci_name?: string;
  escalation_level: string;
  sla_response_due?: string;
  sla_resolution_due?: string;
  sla_responded_at?: string;
  sla_resolved_at?: string;
  sla_paused: number;
  sla_breached: number;
  root_cause?: string;
  resolution_code?: string;
  resolution_notes?: string;
  reopen_count: number;
  csat_rating?: number;
  csat_comment?: string;
  ai_confidence?: number;
  created_at: string;
  updated_at: string;
  comments?: CommentItem[];
  attachments?: AttachmentItem[];
  children?: { id: number; number: string; short_description: string; status: string; priority: string }[];
  audit?: AuditLog[];
  kbSuggestions?: KbArticle[];
}

export interface ServiceRequest {
  id: number;
  number: string;
  catalogue_item_id?: number;
  catalogue_item_name?: string;
  catalogue_icon?: string;
  request_type: 'software' | 'hardware' | 'access' | 'general';
  department_scope: string;
  category: string;
  title: string;
  description: string;
  business_justification?: string;
  requester_id: number;
  requester_name?: string;
  requester_email?: string;
  requested_for_name?: string;
  department_name?: string;
  assigned_group_name?: string;
  assigned_agent_name?: string;
  priority: string;
  status: string;
  approval_status: string;
  target_date?: string;
  sla_due_at?: string;
  sla_breached: number;
  details?: Record<string, any>;
  fulfilment_notes?: string;
  csat_rating?: number;
  created_at: string;
  updated_at: string;
  comments?: CommentItem[];
  approvals?: ApprovalItem[];
  attachments?: AttachmentItem[];
}

export interface CatalogueItem {
  id: number;
  code: string;
  name: string;
  department_scope: string;
  category: string;
  request_type: 'software' | 'hardware' | 'access' | 'general';
  short_description: string;
  icon: string;
  cost_label: string;
  sla_hours: number;
  requires_manager_approval: number;
  requires_it_approval: number;
  support_group_name?: string;
  popularity: number;
}

export interface ApprovalItem {
  id: number;
  entity_type: 'request' | 'change';
  entity_id: number;
  entity_number: string;
  title: string;
  approval_stage: string;
  requester_id: number;
  requester_name?: string;
  requester_email?: string;
  department_name?: string;
  approver_id?: number;
  approver_name?: string;
  status: 'Pending' | 'Approved' | 'Rejected';
  business_justification?: string;
  decision_comments?: string;
  decided_at?: string;
  created_at: string;
}

export interface Problem {
  id: number;
  number: string;
  title: string;
  description?: string;
  status: string;
  priority: string;
  category?: string;
  owner_name?: string;
  support_group_name?: string;
  ci_name?: string;
  is_known_error: number;
  root_cause?: string;
  workaround?: string;
  permanent_resolution?: string;
  linked_incidents_count?: number;
  linked_incidents?: { id: number; number: string; short_description: string; status: string; priority: string }[];
  created_at: string;
}

export interface ChangeRequest {
  id: number;
  number: string;
  title: string;
  description: string;
  change_type: 'Standard' | 'Normal' | 'Emergency';
  status: string;
  priority: string;
  risk_level: string;
  business_justification?: string;
  impact_analysis?: string;
  implementation_plan?: string;
  backout_plan?: string;
  testing_plan?: string;
  planned_start?: string;
  planned_end?: string;
  owner_name?: string;
  approver_name?: string;
  support_group_name?: string;
  ci_name?: string;
  cab_required: number;
  cab_status: string;
  cab_notes?: string;
  created_at: string;
}

export interface Asset {
  id: number;
  asset_tag: string;
  serial_number?: string;
  name: string;
  asset_type: string;
  manufacturer?: string;
  model?: string;
  assigned_user_id?: number;
  assigned_user_name?: string;
  department_id?: number;
  department_name?: string;
  location_id?: number;
  location_name?: string;
  purchase_date?: string;
  warranty_expiry?: string;
  status: string;
  operating_system?: string;
  installed_software?: string;
  config_details?: string;
  incident_count?: number;
}

export interface ConfigItem {
  id: number;
  ci_code: string;
  name: string;
  ci_type: string;
  environment: string;
  status: string;
  criticality: string;
  owner_group_name?: string;
  asset_tag?: string;
  ip_address?: string;
  version?: string;
  description?: string;
  active_incidents?: number;
  active_changes?: number;
}

export interface CiRelationship {
  id: number;
  source_ci_id: number;
  target_ci_id: number;
  relationship_type: string;
  source_name: string;
  source_code: string;
  target_name: string;
  target_code: string;
}

export interface KbArticle {
  id: number;
  number: string;
  title: string;
  category: string;
  tags?: string;
  summary?: string;
  content: string;
  status: string;
  version: number;
  author_name?: string;
  views: number;
  helpful_count: number;
  not_helpful_count: number;
  updated_at?: string;
  versions?: { id: number; version: number; title: string; edited_by_name?: string; change_summary?: string; created_at: string }[];
}

export interface CommentItem {
  id: number;
  entity_type: string;
  entity_id: number;
  author_id: number;
  author_name: string;
  author_role: string;
  author_color?: string;
  body: string;
  is_internal: number;
  created_at: string;
}

export interface AttachmentItem {
  id: number;
  filename: string;
  mime_type?: string;
  size_bytes?: number;
  created_at: string;
}

export interface AuditLog {
  id: number;
  user_name?: string;
  action: string;
  entity_type?: string;
  entity_number?: string;
  details?: string;
  ip_address?: string;
  created_at: string;
}

export interface ChatConversation {
  id: number;
  title: string;
  conv_type: string;
  requester_id: number;
  requester_name?: string;
  requester_color?: string;
  assigned_agent_id?: number;
  agent_name?: string;
  agent_availability?: string;
  incident_id?: number;
  incident_number?: string;
  status: string;
  escalation_level: string;
  last_message?: string;
  unread_count?: number;
  updated_at: string;
}

export interface ChatMessage {
  id: number;
  conversation_id: number;
  sender_id?: number;
  sender_name: string;
  sender_role: string;
  body: string;
  is_internal: number;
  is_read: number;
  created_at: string;
}

export interface NotificationItem {
  id: number;
  type: string;
  title: string;
  message: string;
  entity_type?: string;
  entity_id?: number;
  entity_number?: string;
  is_read: number;
  created_at: string;
}

export interface MetaData {
  departments: { id: number; name: string; code: string; description?: string; cost_center?: string }[];
  locations: { id: number; name: string; city: string; country: string }[];
  roles: { code: RoleCode; name: string; description: string }[];
  supportGroups: { id: number; name: string; code: string; tier: string; email: string; lead_name?: string; member_count: number }[];
  slaPolicies: { priority: string; label: string; response_minutes: number; resolution_minutes: number; business_hours_only: number; escalation_after_pct: number; color: string }[];
  calendar?: { name: string; timezone: string; work_days: string; start_hour: string; end_hour: string; holidays: string[] };
  agents: User[];
  users: User[];
  categories: string[];
  aiSettings: Record<string, boolean>;
  securitySettings: Record<string, any>;
}
