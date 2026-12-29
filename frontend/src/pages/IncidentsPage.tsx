import { useEffect, useState } from 'react';
import {
  Plus, Download, Search, AlertCircle, UserCheck, Inbox, Flame,
  Clock, PauseCircle, CheckCircle2, Layers, Filter,
} from 'lucide-react';
import { api, getToken, timeAgo } from '../api';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { Avatar, PriorityBadge, SlaBadge, StatusPill } from '../components/StatusBadge';
import { Incident } from '../types';

interface Props {
  onOpenIncident: (id: number) => void;
  onCreateIncident: () => void;
  refreshKey: number;
}

const QUEUES = [
  { id: 'open', label: 'All open', icon: Inbox },
  { id: 'assigned_me', label: 'Assigned to me', icon: UserCheck },
  { id: 'unassigned', label: 'Unassigned', icon: AlertCircle },
  { id: 'critical', label: 'Critical / Major', icon: Flame },
  { id: 'sla_risk', label: 'SLA At Risk', icon: Clock },
  { id: 'pending', label: 'Waiting / Pending', icon: PauseCircle },
  { id: 'resolved', label: 'Resolved / Closed', icon: CheckCircle2 },
  { id: 'all', label: 'All incidents', icon: Layers },
];

export function IncidentsPage({ onOpenIncident, onCreateIncident, refreshKey }: Props) {
  const { meta } = useAuth();
  const toast = useToast();
  const [queue, setQueue] = useState('open');
  const [rows, setRows] = useState<Incident[]>([]);
  const [stats, setStats] = useState<any>(null);
  const [search, setSearch] = useState('');
  const [priorityFilter, setPriorityFilter] = useState('all');
  const [selected, setSelected] = useState<number[]>([]);
  const [bulkStatus, setBulkStatus] = useState('In Progress');
  const [bulkAgent, setBulkAgent] = useState('');

  const load = async () => {
    const params = new URLSearchParams({ queue });
    if (priorityFilter !== 'all') params.set('priority', priorityFilter);
    if (search.trim()) params.set('search', search.trim());
    const [list, dash] = await Promise.all([
      api<Incident[]>(`/api/incidents?${params.toString()}`),
      api('/api/dashboard/agent'),
    ]);
    setRows(list);
    setStats(dash.stats);
  };

  useEffect(() => {
    load().catch(() => {});
  }, [queue, priorityFilter, refreshKey]);

  const toggleAll = () => {
    if (selected.length === rows.length) setSelected([]);
    else setSelected(rows.map((r) => r.id));
  };

  const toggleOne = (id: number) => {
    setSelected((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]));
  };

  const applyBulk = async (action: 'status' | 'assign') => {
    if (selected.length === 0) return;
    try {
      await api('/api/incidents/bulk', {
        method: 'POST',
        body: JSON.stringify({
          ids: selected,
          action,
          status: action === 'status' ? bulkStatus : undefined,
          assigned_agent_id: action === 'assign' && bulkAgent ? Number(bulkAgent) : undefined,
        }),
      });
      toast.push(`Updated ${selected.length} incident(s)`);
      setSelected([]);
      load();
    } catch (err: any) {
      toast.push(err.message, 'error');
    }
  };

  const exportCsv = () => {
    const token = getToken();
    fetch('/api/incidents/export/csv', { headers: { Authorization: `Bearer ${token}` } })
      .then((r) => r.blob())
      .then((blob) => {
        const a = document.createElement('a');
        a.href = URL.createObjectURL(blob);
        a.download = 'nexusdesk-incidents.csv';
        a.click();
      });
  };

  const queueCounts: Record<string, number | undefined> = {
    open: stats?.open,
    assigned_me: stats?.assignedToMe,
    unassigned: stats?.unassigned,
    critical: stats?.critical,
    sla_risk: stats?.slaBreaches,
    pending: stats?.pendingUser,
  };

  return (
    <div className="space-y-5">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold text-slate-900 dark:text-white">Service Desk — Incident Queues</h1>
          <p className="text-xs text-slate-500">ITIL incident workspace with live SLA timers, auto-routing, bulk updates & escalations.</p>
        </div>
        <div className="flex items-center gap-2">
          <button onClick={exportCsv} className="btn-secondary text-xs"><Download className="w-3.5 h-3.5" /> Export CSV</button>
          <button onClick={onCreateIncident} className="btn-primary text-xs bg-emerald-600 hover:bg-emerald-700"><Plus className="w-4 h-4" /> New Incident</button>
        </div>
      </div>

      {/* Agent KPI Row */}
      {stats && (
        <div className="grid grid-cols-2 sm:grid-cols-3 xl:grid-cols-6 gap-3">
          {[
            { label: 'Open Queue', val: stats.open, cls: 'text-slate-900 dark:text-white' },
            { label: 'Unassigned', val: stats.unassigned, cls: 'text-amber-600' },
            { label: 'Critical / P1', val: stats.critical, cls: 'text-rose-600' },
            { label: 'SLA Breaches', val: stats.slaBreaches, cls: 'text-rose-600' },
            { label: 'Pending User', val: stats.pendingUser, cls: 'text-blue-600' },
            { label: 'Active Chats', val: stats.openChats, cls: 'text-emerald-600' },
          ].map((k) => (
            <div key={k.label} className="card-surface px-4 py-3">
              <p className="text-[11px] text-slate-500">{k.label}</p>
              <p className={`text-xl font-bold mt-0.5 ${k.cls}`}>{k.val}</p>
            </div>
          ))}
        </div>
      )}

      {/* Jira SM inspired Split Queue Sidebar + Dense Table */}
      <div className="grid grid-cols-1 lg:grid-cols-5 gap-4">
        <aside className="card-surface p-2.5 h-fit space-y-0.5">
          <p className="text-[10px] font-semibold uppercase tracking-wider text-slate-400 px-2.5 py-1.5">Queues</p>
          {QUEUES.map((q) => {
            const Icon = q.icon;
            const active = queue === q.id;
            return (
              <button
                key={q.id}
                onClick={() => { setQueue(q.id); setSelected([]); }}
                className={`w-full flex items-center justify-between gap-2 px-2.5 py-2 rounded-lg text-xs font-medium transition ${active ? 'bg-emerald-50 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300' : 'text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800'}`}
              >
                <span className="flex items-center gap-2 truncate"><Icon className="w-3.5 h-3.5 shrink-0" />{q.label}</span>
                {queueCounts[q.id] !== undefined && (
                  <span className={`text-[10px] font-semibold px-1.5 py-0.5 rounded-full ${active ? 'bg-emerald-100 dark:bg-emerald-900' : 'bg-slate-100 dark:bg-slate-800 text-slate-500'}`}>
                    {queueCounts[q.id]}
                  </span>
                )}
              </button>
            );
          })}
        </aside>

        <div className="lg:col-span-4 space-y-3">
          {/* Toolbar */}
          <div className="card-surface p-3 flex flex-wrap items-center justify-between gap-2">
            <form onSubmit={(e) => { e.preventDefault(); load(); }} className="relative flex-1 min-w-[200px] max-w-sm">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-2.5" />
              <input className="input-field pl-8 py-1.5 text-xs" placeholder="Search key, summary, requester..." value={search} onChange={(e) => setSearch(e.target.value)} />
            </form>
            <div className="flex items-center gap-2">
              <Filter className="w-3.5 h-3.5 text-slate-400" />
              <select className="input-field py-1.5 text-xs w-32" value={priorityFilter} onChange={(e) => setPriorityFilter(e.target.value)}>
                <option value="all">All Priorities</option>
                <option value="P1">P1 Critical</option>
                <option value="P2">P2 High</option>
                <option value="P3">P3 Medium</option>
                <option value="P4">P4 Low</option>
              </select>
            </div>
          </div>

          {/* Bulk action bar */}
          {selected.length > 0 && (
            <div className="rounded-xl bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800 px-4 py-2.5 flex flex-wrap items-center justify-between gap-3 text-xs">
              <span className="font-semibold text-emerald-800 dark:text-emerald-200">{selected.length} incident(s) selected</span>
              <div className="flex flex-wrap items-center gap-2">
                <select className="input-field py-1 text-xs w-36" value={bulkStatus} onChange={(e) => setBulkStatus(e.target.value)}>
                  {['Assigned', 'In Progress', 'Pending User', 'Pending Vendor', 'Resolved', 'Closed'].map((s) => <option key={s}>{s}</option>)}
                </select>
                <button onClick={() => applyBulk('status')} className="btn-secondary py-1 px-2.5 text-xs">Update Status</button>
                <select className="input-field py-1 text-xs w-40" value={bulkAgent} onChange={(e) => setBulkAgent(e.target.value)}>
                  <option value="">Assign agent...</option>
                  {(meta?.agents || []).map((a) => <option key={a.id} value={a.id}>{a.name}</option>)}
                </select>
                <button onClick={() => applyBulk('assign')} className="btn-primary py-1 px-2.5 text-xs bg-emerald-600 hover:bg-emerald-700">Assign</button>
              </div>
            </div>
          )}

          {/* High-density Jira SM style table */}
          <div className="card-surface overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-50 dark:bg-slate-800/60 text-slate-500 uppercase text-[10px] tracking-wider border-b border-slate-200 dark:border-slate-800">
                <tr>
                  <th className="px-3 py-3 w-8"><input type="checkbox" checked={rows.length > 0 && selected.length === rows.length} onChange={toggleAll} /></th>
                  <th className="px-3 py-3 font-semibold">Key</th>
                  <th className="px-3 py-3 font-semibold">Summary</th>
                  <th className="px-3 py-3 font-semibold">Reporter</th>
                  <th className="px-3 py-3 font-semibold">Assignee</th>
                  <th className="px-3 py-3 font-semibold">Priority</th>
                  <th className="px-3 py-3 font-semibold">Status</th>
                  <th className="px-3 py-3 font-semibold">SLA Target</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {rows.map((inc) => (
                  <tr key={inc.id} className="hover:bg-slate-50/90 dark:hover:bg-slate-800/40 transition">
                    <td className="px-3 py-2.5" onClick={(e) => e.stopPropagation()}>
                      <input type="checkbox" checked={selected.includes(inc.id)} onChange={() => toggleOne(inc.id)} />
                    </td>
                    <td className="px-3 py-2.5 cursor-pointer font-mono font-semibold text-blue-600 whitespace-nowrap" onClick={() => onOpenIncident(inc.id)}>
                      {inc.number}
                      {inc.is_major ? <span className="ml-1.5 text-[9px] bg-rose-600 text-white px-1 py-0.5 rounded uppercase">Major</span> : null}
                    </td>
                    <td className="px-3 py-2.5 cursor-pointer max-w-[280px]" onClick={() => onOpenIncident(inc.id)}>
                      <p className="font-medium text-slate-800 dark:text-slate-100 truncate">{inc.short_description}</p>
                      <p className="text-[10px] text-slate-400 truncate">{inc.category} · {inc.assigned_group_name || 'Unrouted'} · {timeAgo(inc.created_at)}</p>
                    </td>
                    <td className="px-3 py-2.5 whitespace-nowrap">
                      <div className="flex items-center gap-1.5">
                        <Avatar name={inc.requester_name} color={inc.requester_color} size="xs" />
                        <span className="text-slate-600 dark:text-slate-300">{inc.requester_name}</span>
                      </div>
                    </td>
                    <td className="px-3 py-2.5 whitespace-nowrap">
                      {inc.assigned_agent_name ? (
                        <div className="flex items-center gap-1.5">
                          <Avatar name={inc.assigned_agent_name} color={inc.assigned_agent_color} size="xs" />
                          <span className="text-slate-700 dark:text-slate-200">{inc.assigned_agent_name}</span>
                        </div>
                      ) : (
                        <span className="text-amber-600 italic font-medium">Unassigned</span>
                      )}
                    </td>
                    <td className="px-3 py-2.5"><PriorityBadge priority={inc.priority} /></td>
                    <td className="px-3 py-2.5"><StatusPill status={inc.status} /></td>
                    <td className="px-3 py-2.5"><SlaBadge dueIso={inc.sla_resolution_due} status={inc.status} paused={inc.sla_paused} /></td>
                  </tr>
                ))}
                {rows.length === 0 && (
                  <tr><td colSpan={8} className="text-center py-12 text-slate-400">No incidents in this queue.</td></tr>
                )}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    </div>
  );
}
