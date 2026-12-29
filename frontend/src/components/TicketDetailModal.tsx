import React, { useEffect, useState } from 'react';
import {
  X, Send, Lock, Paperclip, Upload, ArrowUpRight, RotateCcw, Star,
  BookOpen, Clock, ShieldAlert, CheckCircle2, XCircle, Link2, Download,
} from 'lucide-react';
import { api, isStaffRole, isManagerRole, timeAgo, uploadAttachment } from '../api';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { Avatar, PriorityBadge, SlaBadge, StatusPill } from './StatusBadge';

interface Props {
  entityType: 'incident' | 'request' | null;
  entityId: number | null;
  onClose: () => void;
  onUpdated: () => void;
  onOpenKb?: (id: number) => void;
}

const INCIDENT_STATUSES = ['New', 'Assigned', 'In Progress', 'Pending User', 'Pending Vendor', 'Resolved', 'Closed'];
const REQUEST_STATUSES = ['Submitted', 'Pending Approval', 'Approved', 'In Progress', 'Completed', 'Rejected'];

export function TicketDetailModal({ entityType, entityId, onClose, onUpdated, onOpenKb }: Props) {
  const { user, meta } = useAuth();
  const toast = useToast();
  const staff = isStaffRole(user?.role_code);
  const manager = isManagerRole(user?.role_code);

  const [data, setData] = useState<any>(null);
  const [loading, setLoading] = useState(false);
  const [commentBody, setCommentBody] = useState('');
  const [isInternal, setIsInternal] = useState(false);
  const [status, setStatus] = useState('');
  const [assignedAgentId, setAssignedAgentId] = useState<string>('');
  const [assignedGroupId, setAssignedGroupId] = useState<string>('');
  const [resolutionNotes, setResolutionNotes] = useState('');
  const [rootCause, setRootCause] = useState('');
  const [rating, setRating] = useState(5);
  const [fbComment, setFbComment] = useState('');
  const [activeTab, setActiveTab] = useState<'conversation' | 'details' | 'audit'>('conversation');

  const load = async () => {
    if (!entityType || !entityId) return;
    setLoading(true);
    try {
      const endpoint = entityType === 'incident' ? `/api/incidents/${entityId}` : `/api/requests/${entityId}`;
      const res = await api(endpoint);
      setData(res);
      setStatus(res.status);
      setAssignedAgentId(res.assigned_agent_id ? String(res.assigned_agent_id) : '');
      setAssignedGroupId(res.assigned_group_id ? String(res.assigned_group_id) : '');
      setResolutionNotes(res.resolution_notes || res.fulfilment_notes || '');
      setRootCause(res.root_cause || '');
    } catch (err: any) {
      toast.push(err.message, 'error');
      onClose();
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load();
    setActiveTab('conversation');
    setCommentBody('');
    setIsInternal(false);
  }, [entityType, entityId]);

  if (!entityType || !entityId) return null;

  const postComment = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!commentBody.trim()) return;
    try {
      await api('/api/comments', {
        method: 'POST',
        body: JSON.stringify({ entity_type: entityType, entity_id: entityId, body: commentBody, is_internal: isInternal }),
      });
      setCommentBody('');
      toast.push(isInternal ? 'Internal work note added' : 'Comment posted');
      load();
    } catch (err: any) {
      toast.push(err.message, 'error');
    }
  };

  const saveUpdates = async () => {
    try {
      if (entityType === 'incident') {
        await api(`/api/incidents/${entityId}`, {
          method: 'PUT',
          body: JSON.stringify({
            status,
            assigned_agent_id: assignedAgentId ? Number(assignedAgentId) : null,
            assigned_group_id: assignedGroupId ? Number(assignedGroupId) : null,
            resolution_notes: resolutionNotes,
            root_cause: rootCause,
          }),
        });
      } else {
        await api(`/api/requests/${entityId}`, {
          method: 'PUT',
          body: JSON.stringify({
            status,
            assigned_agent_id: assignedAgentId ? Number(assignedAgentId) : null,
            assigned_group_id: assignedGroupId ? Number(assignedGroupId) : null,
            fulfilment_notes: resolutionNotes,
          }),
        });
      }
      toast.push(`${data.number} updated`);
      load();
      onUpdated();
    } catch (err: any) {
      toast.push(err.message, 'error');
    }
  };

  const escalate = async () => {
    try {
      await api(`/api/incidents/${entityId}`, { method: 'PUT', body: JSON.stringify({ action: 'escalate' }) });
      toast.push(`Escalated ${data.number} to next support tier`, 'info');
      load();
      onUpdated();
    } catch (err: any) {
      toast.push(err.message, 'error');
    }
  };

  const reopen = async () => {
    try {
      await api(`/api/incidents/${entityId}`, { method: 'PUT', body: JSON.stringify({ action: 'reopen', reason: 'Issue reoccurred' }) });
      toast.push(`${data.number} reopened`, 'info');
      load();
      onUpdated();
    } catch (err: any) {
      toast.push(err.message, 'error');
    }
  };

  const handleFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const f = e.target.files?.[0];
    if (!f) return;
    try {
      await uploadAttachment(entityType, entityId, f);
      toast.push(`Uploaded ${f.name}`);
      load();
    } catch (err: any) {
      toast.push(err.message, 'error');
    }
  };

  const submitFeedback = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await api('/api/feedback', {
        method: 'POST',
        body: JSON.stringify({ entity_type: entityType, entity_id: entityId, entity_number: data.number, rating, comment: fbComment }),
      });
      toast.push('Thank you for rating our support!');
      load();
      onUpdated();
    } catch (err: any) {
      toast.push(err.message, 'error');
    }
  };

  const decideApproval = async (approvalId: number, decision: 'Approved' | 'Rejected') => {
    try {
      await api(`/api/approvals/${approvalId}/decide`, { method: 'POST', body: JSON.stringify({ decision, comments: `${decision} from ticket view` }) });
      toast.push(`Request ${decision}`);
      load();
      onUpdated();
    } catch (err: any) {
      toast.push(err.message, 'error');
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex justify-end bg-slate-900/45 backdrop-blur-xs" onClick={onClose}>
      <div className="w-full max-w-4xl bg-white dark:bg-slate-900 h-full shadow-soft border-l border-slate-200 dark:border-slate-800 flex flex-col" onClick={(e) => e.stopPropagation()}>
        {/* Header */}
        <div className="px-6 py-4 border-b border-slate-200 dark:border-slate-800 flex items-start justify-between gap-4">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2 mb-1">
              <span className="font-mono text-xs font-bold px-2 py-0.5 rounded bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200">
                {data?.number || '...'}
              </span>
              {data?.is_major ? <span className="text-[10px] font-bold uppercase px-2 py-0.5 rounded bg-rose-600 text-white">Major Incident</span> : null}
              {data && <PriorityBadge priority={data.priority} />}
              {data && <StatusPill status={data.status} />}
              {data && (
                <SlaBadge dueIso={data.sla_resolution_due || data.sla_due_at} status={data.status} paused={data.sla_paused} />
              )}
              {data?.escalation_level && (
                <span className="text-[11px] font-semibold px-2 py-0.5 rounded bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300">
                  Tier {data.escalation_level}
                </span>
              )}
            </div>
            <h2 className="text-base sm:text-lg font-semibold text-slate-900 dark:text-white truncate">
              {data?.short_description || data?.title || 'Loading ticket...'}
            </h2>
          </div>
          <button onClick={onClose} className="p-1.5 rounded-lg text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800 shrink-0">
            <X className="w-5 h-5" />
          </button>
        </div>

        {loading && !data ? (
          <div className="flex-1 flex items-center justify-center text-sm text-slate-400">Loading ticket details...</div>
        ) : data && (
          <div className="flex-1 overflow-y-auto grid grid-cols-1 lg:grid-cols-3 divide-y lg:divide-y-0 lg:divide-x divide-slate-200 dark:divide-slate-800">
            {/* Left main pane */}
            <div className="lg:col-span-2 p-6 space-y-5 overflow-y-auto">
              <div className="rounded-xl bg-slate-50 dark:bg-slate-800/50 p-4 text-sm text-slate-700 dark:text-slate-200 whitespace-pre-wrap leading-relaxed">
                {data.description}
              </div>

              {data.business_justification && (
                <div className="rounded-xl border border-slate-200 dark:border-slate-700 p-3 text-xs">
                  <span className="font-semibold text-slate-500 uppercase tracking-wide block mb-1">Business Justification</span>
                  <span className="text-slate-700 dark:text-slate-200">{data.business_justification}</span>
                </div>
              )}

              {/* Request approvals */}
              {data.approvals?.length > 0 && (
                <div className="space-y-2">
                  <h3 className="text-xs font-semibold uppercase tracking-wide text-slate-500 flex items-center gap-1.5">
                    <ShieldAlert className="w-3.5 h-3.5" /> Approval Workflow
                  </h3>
                  {data.approvals.map((ap: any) => (
                    <div key={ap.id} className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-200 dark:border-slate-700 p-3 text-xs">
                      <div>
                        <span className="font-semibold text-slate-800 dark:text-slate-100">{ap.approval_stage}</span>
                        <span className="text-slate-500 ml-2">Approver: {ap.approver_name || 'Pending assignment'}</span>
                        {ap.decision_comments && <p className="text-slate-500 mt-0.5 italic">“{ap.decision_comments}”</p>}
                      </div>
                      <div className="flex items-center gap-2">
                        <StatusPill status={ap.status} />
                        {ap.status === 'Pending' && manager && (
                          <>
                            <button onClick={() => decideApproval(ap.id, 'Approved')} className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md bg-emerald-600 text-white font-medium hover:bg-emerald-700"><CheckCircle2 className="w-3.5 h-3.5" /> Approve</button>
                            <button onClick={() => decideApproval(ap.id, 'Rejected')} className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md bg-rose-600 text-white font-medium hover:bg-rose-700"><XCircle className="w-3.5 h-3.5" /> Reject</button>
                          </>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              )}

              {/* Tabs */}
              <div className="flex items-center gap-4 border-b border-slate-200 dark:border-slate-800 text-sm">
                <button onClick={() => setActiveTab('conversation')} className={`pb-2.5 font-medium border-b-2 transition ${activeTab === 'conversation' ? 'border-blue-600 text-blue-600' : 'border-transparent text-slate-500'}`}>
                  Activity & Notes ({data.comments?.length || 0})
                </button>
                <button onClick={() => setActiveTab('details')} className={`pb-2.5 font-medium border-b-2 transition ${activeTab === 'details' ? 'border-blue-600 text-blue-600' : 'border-transparent text-slate-500'}`}>
                  Attachments & Links ({data.attachments?.length || 0})
                </button>
                {entityType === 'incident' && (
                  <button onClick={() => setActiveTab('audit')} className={`pb-2.5 font-medium border-b-2 transition ${activeTab === 'audit' ? 'border-blue-600 text-blue-600' : 'border-transparent text-slate-500'}`}>
                    Audit Trail
                  </button>
                )}
              </div>

              {activeTab === 'conversation' && (
                <div className="space-y-4">
                  <form onSubmit={postComment} className="space-y-2">
                    <textarea
                      className="input-field min-h-[75px]"
                      placeholder={isInternal ? 'Add an internal agent-only work note (hidden from employee)...' : 'Add a public comment visible to the requester...'}
                      value={commentBody}
                      onChange={(e) => setCommentBody(e.target.value)}
                    />
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      {staff ? (
                        <label className="inline-flex items-center gap-2 text-xs font-medium text-amber-700 dark:text-amber-300 cursor-pointer">
                          <input type="checkbox" checked={isInternal} onChange={(e) => setIsInternal(e.target.checked)} className="rounded border-amber-400" />
                          <Lock className="w-3.5 h-3.5" /> Internal work note (agents only)
                        </label>
                      ) : <span />}
                      <button type="submit" className="btn-primary py-1.5 px-3 text-xs">
                        <Send className="w-3.5 h-3.5" /> {isInternal ? 'Save Work Note' : 'Send Comment'}
                      </button>
                    </div>
                  </form>

                  <div className="space-y-3">
                    {(data.comments || []).length === 0 && (
                      <p className="text-xs text-slate-400 text-center py-4">No comments yet. Start the conversation above.</p>
                    )}
                    {(data.comments || []).map((c: any) => (
                      <div key={c.id} className={`rounded-xl p-3.5 border text-sm ${c.is_internal ? 'bg-amber-50/80 dark:bg-amber-950/30 border-amber-200 dark:border-amber-800/70' : 'bg-white dark:bg-slate-800/40 border-slate-200 dark:border-slate-800'}`}>
                        <div className="flex items-center justify-between gap-2 mb-1.5">
                          <div className="flex items-center gap-2">
                            <Avatar name={c.author_name} color={c.author_color} size="xs" />
                            <span className="font-semibold text-xs text-slate-800 dark:text-slate-100">{c.author_name}</span>
                            {c.is_internal ? (
                              <span className="inline-flex items-center gap-1 rounded px-1.5 py-0.5 text-[10px] font-semibold bg-amber-200/80 text-amber-900 dark:bg-amber-900 dark:text-amber-200"><Lock className="w-2.5 h-2.5" /> INTERNAL NOTE</span>
                            ) : (
                              <span className="text-[10px] text-slate-400 uppercase">{c.author_role?.replace('_', ' ')}</span>
                            )}
                          </div>
                          <span className="text-[11px] text-slate-400">{timeAgo(c.created_at)}</span>
                        </div>
                        <p className="text-xs text-slate-700 dark:text-slate-200 whitespace-pre-wrap">{c.body}</p>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {activeTab === 'details' && (
                <div className="space-y-4">
                  <label className="inline-flex items-center gap-2 btn-secondary text-xs cursor-pointer">
                    <Upload className="w-3.5 h-3.5" /> Upload Screenshot / Log
                    <input type="file" className="hidden" onChange={handleFile} />
                  </label>
                  <div className="space-y-2">
                    {(data.attachments || []).map((a: any) => (
                      <div key={a.id} className="flex items-center justify-between p-2.5 rounded-lg border border-slate-200 dark:border-slate-700 text-xs">
                        <div className="flex items-center gap-2 truncate"><Paperclip className="w-3.5 h-3.5 text-slate-400" /><span className="font-medium truncate">{a.filename}</span><span className="text-slate-400">({Math.max(1, Math.round((a.size_bytes || 0) / 1024))} KB)</span></div>
                        <a href={`/api/attachments/${a.id}/download`} target="_blank" rel="noreferrer" className="text-blue-600 hover:underline inline-flex items-center gap-1"><Download className="w-3.5 h-3.5" /> Download</a>
                      </div>
                    ))}
                    {(!data.attachments || data.attachments.length === 0) && <p className="text-xs text-slate-400">No attachments uploaded yet.</p>}
                  </div>
                  {data.details && Object.keys(data.details).length > 0 && (
                    <div className="rounded-xl bg-slate-50 dark:bg-slate-800/50 p-3 text-xs space-y-1">
                      <p className="font-semibold text-slate-500 uppercase mb-2">Request Form Metadata</p>
                      {Object.entries(data.details).map(([k, v]) => (
                        <div key={k} className="flex justify-between gap-4 border-b border-slate-200/60 dark:border-slate-700/60 py-1 last:border-0">
                          <span className="text-slate-500 capitalize">{k.replace(/_/g, ' ')}</span>
                          <span className="font-medium text-slate-800 dark:text-slate-100">{String(v)}</span>
                        </div>
                      ))}
                    </div>
                  )}
                  {data.children?.length > 0 && (
                    <div className="space-y-1.5">
                      <p className="text-xs font-semibold text-slate-500 uppercase flex items-center gap-1"><Link2 className="w-3.5 h-3.5" /> Child Incidents</p>
                      {data.children.map((ch: any) => (
                        <div key={ch.id} className="flex items-center justify-between p-2 rounded-lg border border-slate-200 dark:border-slate-700 text-xs">
                          <span><span className="font-mono font-semibold text-blue-600 mr-2">{ch.number}</span>{ch.short_description}</span>
                          <StatusPill status={ch.status} />
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              )}

              {activeTab === 'audit' && (
                <div className="space-y-2">
                  {(data.audit || []).map((a: any) => (
                    <div key={a.id} className="flex items-start justify-between gap-3 p-2.5 rounded-lg bg-slate-50 dark:bg-slate-800/40 text-xs">
                      <div>
                        <span className="font-semibold text-slate-700 dark:text-slate-200">{a.action.replace(/_/g, ' ')}</span>
                        <span className="text-slate-500 ml-1.5">by {a.user_name || 'System'}</span>
                        {a.details && a.details !== '{}' && <p className="text-[11px] text-slate-400 mt-0.5 font-mono truncate max-w-md">{a.details}</p>}
                      </div>
                      <span className="text-[11px] text-slate-400 shrink-0">{timeAgo(a.created_at)}</span>
                    </div>
                  ))}
                </div>
              )}

              {/* CSAT Feedback & Reopen for Resolved/Closed */}
              {['Resolved', 'Closed', 'Completed'].includes(data.status) && (
                <div className="rounded-xl border border-emerald-200 dark:border-emerald-800 bg-emerald-50/50 dark:bg-emerald-950/30 p-4 space-y-3">
                  <div className="flex items-center justify-between gap-2">
                    <p className="text-xs font-semibold text-emerald-900 dark:text-emerald-200">
                      {data.csat_rating ? `Rated ${data.csat_rating}/5 stars — thank you!` : 'Rate Your Support Experience (CSAT)'}
                    </p>
                    {entityType === 'incident' && (
                      <button onClick={reopen} className="inline-flex items-center gap-1 text-xs font-medium text-amber-700 hover:underline">
                        <RotateCcw className="w-3.5 h-3.5" /> Reopen Ticket
                      </button>
                    )}
                  </div>
                  {!data.csat_rating && (
                    <form onSubmit={submitFeedback} className="space-y-2">
                      <div className="flex items-center gap-1">
                        {[1, 2, 3, 4, 5].map((n) => (
                          <button type="button" key={n} onClick={() => setRating(n)} className="p-0.5">
                            <Star className={`w-5 h-5 ${n <= rating ? 'fill-amber-400 text-amber-400' : 'text-slate-300'}`} />
                          </button>
                        ))}
                      </div>
                      <div className="flex gap-2">
                        <input className="input-field py-1.5 text-xs" placeholder="Optional feedback comment..." value={fbComment} onChange={(e) => setFbComment(e.target.value)} />
                        <button type="submit" className="btn-primary py-1.5 text-xs shrink-0">Submit</button>
                      </div>
                    </form>
                  )}
                </div>
              )}
            </div>

            {/* Right sidebar properties & controls */}
            <div className="p-5 space-y-4 bg-slate-50/60 dark:bg-slate-900/60 overflow-y-auto text-xs">
              <div className="space-y-2.5">
                <p className="font-semibold uppercase tracking-wide text-slate-400">Ticket Information</p>
                <div className="flex justify-between gap-2"><span className="text-slate-500">Requester</span><span className="font-medium text-right">{data.requester_name}</span></div>
                <div className="flex justify-between gap-2"><span className="text-slate-500">Department</span><span className="font-medium">{data.department_name || '—'}</span></div>
                <div className="flex justify-between gap-2"><span className="text-slate-500">Category</span><span className="font-medium text-right">{data.category}</span></div>
                {data.affected_service && <div className="flex justify-between gap-2"><span className="text-slate-500">Service</span><span className="font-medium text-right">{data.affected_service}</span></div>}
                {data.asset_tag && <div className="flex justify-between gap-2"><span className="text-slate-500">Asset</span><span className="font-mono font-medium">{data.asset_tag}</span></div>}
                {data.ci_code && <div className="flex justify-between gap-2"><span className="text-slate-500">CMDB CI</span><span className="font-mono font-medium">{data.ci_code}</span></div>}
                {data.problem_number && <div className="flex justify-between gap-2"><span className="text-slate-500">Linked PRB</span><span className="font-mono font-semibold text-purple-600">{data.problem_number}</span></div>}
                <div className="flex justify-between gap-2"><span className="text-slate-500">Created</span><span className="font-medium flex items-center gap-1"><Clock className="w-3 h-3" />{timeAgo(data.created_at)}</span></div>
              </div>

              {staff && (
                <div className="pt-4 border-t border-slate-200 dark:border-slate-800 space-y-3">
                  <p className="font-semibold uppercase tracking-wide text-slate-400">Workflow Actions</p>
                  <div>
                    <label className="label-text">Status</label>
                    <select className="input-field py-1.5 text-xs" value={status} onChange={(e) => setStatus(e.target.value)}>
                      {(entityType === 'incident' ? INCIDENT_STATUSES : REQUEST_STATUSES).map((s) => <option key={s}>{s}</option>)}
                    </select>
                  </div>
                  <div>
                    <label className="label-text">Support Group</label>
                    <select className="input-field py-1.5 text-xs" value={assignedGroupId} onChange={(e) => setAssignedGroupId(e.target.value)}>
                      <option value="">Unassigned</option>
                      {(meta?.supportGroups || []).map((g) => <option key={g.id} value={g.id}>{g.name} ({g.tier})</option>)}
                    </select>
                  </div>
                  <div>
                    <label className="label-text">Assigned Agent</label>
                    <select className="input-field py-1.5 text-xs" value={assignedAgentId} onChange={(e) => setAssignedAgentId(e.target.value)}>
                      <option value="">Unassigned</option>
                      {(meta?.agents || []).map((a) => <option key={a.id} value={a.id}>{a.name} ({a.role_code})</option>)}
                    </select>
                  </div>
                  {entityType === 'incident' && (
                    <div>
                      <label className="label-text">Root Cause</label>
                      <input className="input-field py-1.5 text-xs" value={rootCause} onChange={(e) => setRootCause(e.target.value)} placeholder="Identified root cause..." />
                    </div>
                  )}
                  <div>
                    <label className="label-text">{entityType === 'incident' ? 'Resolution Notes' : 'Fulfilment Notes'}</label>
                    <textarea className="input-field py-1.5 text-xs min-h-[60px]" value={resolutionNotes} onChange={(e) => setResolutionNotes(e.target.value)} placeholder="Summary of fix or fulfilment..." />
                  </div>
                  <div className="flex gap-2">
                    <button onClick={saveUpdates} className="btn-primary flex-1 py-1.5 text-xs">Save Changes</button>
                    {entityType === 'incident' && (
                      <button onClick={escalate} className="btn-secondary py-1.5 px-2.5 text-xs text-amber-700 border-amber-300 hover:bg-amber-50" title="Escalate to next tier">
                        <ArrowUpRight className="w-3.5 h-3.5" /> Escalate
                      </button>
                    )}
                  </div>
                </div>
              )}

              {data.kbSuggestions?.length > 0 && (
                <div className="pt-4 border-t border-slate-200 dark:border-slate-800 space-y-2">
                  <p className="font-semibold uppercase tracking-wide text-slate-400 flex items-center gap-1"><BookOpen className="w-3.5 h-3.5" /> Suggested KB</p>
                  {data.kbSuggestions.slice(0, 3).map((k: any) => (
                    <button
                      key={k.id}
                      onClick={() => { if (onOpenKb) { onOpenKb(k.id); onClose(); } }}
                      className="w-full text-left p-2 rounded-lg bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 hover:border-blue-400 transition"
                    >
                      <span className="font-mono text-[10px] text-blue-600 block">{k.number}</span>
                      <span className="text-xs font-medium text-slate-700 dark:text-slate-200 line-clamp-2">{k.title}</span>
                    </button>
                  ))}
                </div>
              )}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
