import { useEffect, useState } from 'react';
import { Plus, Search } from 'lucide-react';
import { api, timeAgo } from '../api';
import { PriorityBadge, SlaBadge, StatusPill } from '../components/StatusBadge';

interface Props {
  onOpenIncident: (id: number) => void;
  onOpenRequest: (id: number) => void;
  onCreateIncident: () => void;
  refreshKey: number;
}

export function MyTicketsPage({ onOpenIncident, onOpenRequest, onCreateIncident, refreshKey }: Props) {
  const [tab, setTab] = useState<'incidents' | 'requests'>('incidents');
  const [incidents, setIncidents] = useState<any[]>([]);
  const [requests, setRequests] = useState<any[]>([]);
  const [search, setSearch] = useState('');

  useEffect(() => {
    api('/api/incidents?scope=mine').then(setIncidents).catch(() => {});
    api('/api/requests?scope=mine').then(setRequests).catch(() => {});
  }, [refreshKey]);

  const filteredInc = incidents.filter((i) =>
    `${i.number} ${i.short_description} ${i.category} ${i.status}`.toLowerCase().includes(search.toLowerCase())
  );
  const filteredReq = requests.filter((r) =>
    `${r.number} ${r.title} ${r.category} ${r.status}`.toLowerCase().includes(search.toLowerCase())
  );

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold text-slate-900 dark:text-white">My Tickets & Requests</h1>
          <p className="text-xs text-slate-500">Track progress, reply to support engineers, reopen resolved tickets, or submit CSAT feedback.</p>
        </div>
        <button onClick={onCreateIncident} className="btn-primary text-xs"><Plus className="w-4 h-4" /> Report New Incident</button>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="inline-flex rounded-lg bg-slate-200/70 dark:bg-slate-800 p-1 text-xs font-medium">
          <button onClick={() => setTab('incidents')} className={`px-3.5 py-1.5 rounded-md transition ${tab === 'incidents' ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-sm' : 'text-slate-600 dark:text-slate-400'}`}>
            Incidents ({incidents.length})
          </button>
          <button onClick={() => setTab('requests')} className={`px-3.5 py-1.5 rounded-md transition ${tab === 'requests' ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-sm' : 'text-slate-600 dark:text-slate-400'}`}>
            Service Requests ({requests.length})
          </button>
        </div>
        <div className="relative w-full sm:w-72">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
          <input className="input-field pl-9 py-1.5 text-xs" placeholder="Filter by ticket #, summary, status..." value={search} onChange={(e) => setSearch(e.target.value)} />
        </div>
      </div>

      <div className="card-surface overflow-x-auto">
        {tab === 'incidents' ? (
          <table className="w-full text-left text-xs">
            <thead className="bg-slate-50 dark:bg-slate-800/60 text-slate-500 uppercase text-[10px] tracking-wider border-b border-slate-200 dark:border-slate-800">
              <tr>
                <th className="px-4 py-3 font-semibold">Key</th>
                <th className="px-4 py-3 font-semibold">Summary</th>
                <th className="px-4 py-3 font-semibold">Category</th>
                <th className="px-4 py-3 font-semibold">Priority</th>
                <th className="px-4 py-3 font-semibold">Status</th>
                <th className="px-4 py-3 font-semibold">SLA</th>
                <th className="px-4 py-3 font-semibold">Updated</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
              {filteredInc.map((inc) => (
                <tr key={inc.id} onClick={() => onOpenIncident(inc.id)} className="hover:bg-slate-50 dark:hover:bg-slate-800/50 cursor-pointer transition">
                  <td className="px-4 py-3 font-mono font-semibold text-blue-600 whitespace-nowrap">{inc.number}</td>
                  <td className="px-4 py-3 font-medium text-slate-800 dark:text-slate-100 max-w-sm truncate">{inc.short_description}</td>
                  <td className="px-4 py-3 text-slate-500 whitespace-nowrap">{inc.category}</td>
                  <td className="px-4 py-3"><PriorityBadge priority={inc.priority} /></td>
                  <td className="px-4 py-3"><StatusPill status={inc.status} /></td>
                  <td className="px-4 py-3"><SlaBadge dueIso={inc.sla_resolution_due} status={inc.status} paused={inc.sla_paused} /></td>
                  <td className="px-4 py-3 text-slate-400 whitespace-nowrap">{timeAgo(inc.updated_at)}</td>
                </tr>
              ))}
              {filteredInc.length === 0 && <tr><td colSpan={7} className="text-center py-10 text-slate-400">No incidents found.</td></tr>}
            </tbody>
          </table>
        ) : (
          <table className="w-full text-left text-xs">
            <thead className="bg-slate-50 dark:bg-slate-800/60 text-slate-500 uppercase text-[10px] tracking-wider border-b border-slate-200 dark:border-slate-800">
              <tr>
                <th className="px-4 py-3 font-semibold">Key</th>
                <th className="px-4 py-3 font-semibold">Request Title</th>
                <th className="px-4 py-3 font-semibold">Type</th>
                <th className="px-4 py-3 font-semibold">Approval</th>
                <th className="px-4 py-3 font-semibold">Status</th>
                <th className="px-4 py-3 font-semibold">Updated</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
              {filteredReq.map((r) => (
                <tr key={r.id} onClick={() => onOpenRequest(r.id)} className="hover:bg-slate-50 dark:hover:bg-slate-800/50 cursor-pointer transition">
                  <td className="px-4 py-3 font-mono font-semibold text-emerald-600 whitespace-nowrap">{r.number}</td>
                  <td className="px-4 py-3 font-medium text-slate-800 dark:text-slate-100 max-w-sm truncate">{r.title}</td>
                  <td className="px-4 py-3 capitalize text-slate-500">{r.request_type}</td>
                  <td className="px-4 py-3"><StatusPill status={r.approval_status} /></td>
                  <td className="px-4 py-3"><StatusPill status={r.status} /></td>
                  <td className="px-4 py-3 text-slate-400 whitespace-nowrap">{timeAgo(r.updated_at)}</td>
                </tr>
              ))}
              {filteredReq.length === 0 && <tr><td colSpan={6} className="text-center py-10 text-slate-400">No service requests found.</td></tr>}
            </tbody>
          </table>
        )}
      </div>
    </div>
  );
}
