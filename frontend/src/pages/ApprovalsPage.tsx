import { useEffect, useState } from 'react';
import { CheckCircle2, XCircle, ShieldCheck } from 'lucide-react';
import { api, isManagerRole, timeAgo } from '../api';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { ApprovalItem } from '../types';
import { StatusPill } from '../components/StatusBadge';

export function ApprovalsPage() {
  const { user } = useAuth();
  const toast = useToast();
  const manager = isManagerRole(user?.role_code);
  const [rows, setRows] = useState<ApprovalItem[]>([]);
  const [filter, setFilter] = useState<'all' | 'Pending' | 'Approved' | 'Rejected'>('all');
  const [notes, setNotes] = useState<Record<number, string>>({});

  const load = () => api<ApprovalItem[]>('/api/approvals').then(setRows).catch(() => {});
  useEffect(() => { load(); }, []);

  const decide = async (id: number, decision: 'Approved' | 'Rejected') => {
    try {
      await api(`/api/approvals/${id}/decide`, {
        method: 'POST',
        body: JSON.stringify({ decision, comments: notes[id] || '' }),
      });
      toast.push(`Approval ${decision.toLowerCase()} & requester notified`);
      load();
    } catch (err: any) {
      toast.push(err.message, 'error');
    }
  };

  const pendingCount = rows.filter((r) => r.status === 'Pending').length;
  const visible = filter === 'all' ? rows : rows.filter((r) => r.status === filter);

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold text-slate-900 dark:text-white flex items-center gap-2">
            <ShieldCheck className="w-5 h-5 text-purple-600" /> Approvals Center
          </h1>
          <p className="text-xs text-slate-500">Review business justifications for software installs, hardware, privileged access & CAB changes.</p>
        </div>
        <div className="inline-flex rounded-lg bg-slate-200/70 dark:bg-slate-800 p-1 text-xs font-medium">
          {(['all', 'Pending', 'Approved', 'Rejected'] as const).map((f) => (
            <button key={f} onClick={() => setFilter(f)} className={`px-3 py-1.5 rounded-md transition ${filter === f ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-sm' : 'text-slate-600 dark:text-slate-400'}`}>
              {f === 'all' ? `All (${rows.length})` : f === 'Pending' ? `Pending (${pendingCount})` : f}
            </button>
          ))}
        </div>
      </div>

      <div className="space-y-3">
        {visible.map((a) => (
          <div key={a.id} className="card-surface p-5 space-y-3">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <div className="flex items-center gap-2 mb-1">
                  <span className="font-mono text-xs font-bold text-purple-600">{a.entity_number}</span>
                  <span className="text-[10px] font-semibold uppercase px-2 py-0.5 rounded bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300">{a.approval_stage}</span>
                  <StatusPill status={a.status} />
                </div>
                <h3 className="text-sm font-semibold text-slate-900 dark:text-white">{a.title}</h3>
                <p className="text-xs text-slate-500 mt-0.5">
                  Requested by <strong>{a.requester_name}</strong> ({a.department_name || 'Enterprise'}) · {timeAgo(a.created_at)}
                </p>
              </div>
              {a.decided_at && (
                <span className="text-[11px] text-slate-400">Decided by {a.approver_name} · {timeAgo(a.decided_at)}</span>
              )}
            </div>

            {a.business_justification && (
              <div className="rounded-lg bg-slate-50 dark:bg-slate-800/50 p-3 text-xs">
                <span className="text-[10px] font-semibold uppercase text-slate-400 block mb-0.5">Business Justification</span>
                <p className="text-slate-700 dark:text-slate-200">{a.business_justification}</p>
              </div>
            )}

            {a.decision_comments && (
              <p className="text-xs italic text-slate-500">Decision note: “{a.decision_comments}”</p>
            )}

            {a.status === 'Pending' && manager && (
              <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-slate-100 dark:border-slate-800">
                <input
                  className="input-field py-1.5 text-xs flex-1 min-w-[200px]"
                  placeholder="Optional approval / rejection comment..."
                  value={notes[a.id] || ''}
                  onChange={(e) => setNotes({ ...notes, [a.id]: e.target.value })}
                />
                <button onClick={() => decide(a.id, 'Approved')} className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold px-3.5 py-1.5 transition">
                  <CheckCircle2 className="w-4 h-4" /> Approve
                </button>
                <button onClick={() => decide(a.id, 'Rejected')} className="inline-flex items-center gap-1.5 rounded-lg bg-rose-600 hover:bg-rose-700 text-white text-xs font-semibold px-3.5 py-1.5 transition">
                  <XCircle className="w-4 h-4" /> Reject
                </button>
              </div>
            )}
          </div>
        ))}
        {visible.length === 0 && <div className="card-surface p-10 text-center text-xs text-slate-400">No approval records found.</div>}
      </div>
    </div>
  );
}
