import { useEffect, useState } from 'react';
import { Search } from 'lucide-react';
import { api, timeAgo } from '../api';
import { StatusPill } from '../components/StatusBadge';
import { ServiceRequest } from '../types';

interface Props {
  onOpenRequest: (id: number) => void;
  refreshKey: number;
}

export function RequestsPage({ onOpenRequest, refreshKey }: Props) {
  const [rows, setRows] = useState<ServiceRequest[]>([]);
  const [typeFilter, setTypeFilter] = useState('all');
  const [search, setSearch] = useState('');

  useEffect(() => {
    api<ServiceRequest[]>('/api/requests').then(setRows).catch(() => {});
  }, [refreshKey]);

  const filtered = rows.filter((r) => {
    if (typeFilter !== 'all' && r.request_type !== typeFilter) return false;
    if (search && !`${r.number} ${r.title} ${r.requester_name} ${r.category}`.toLowerCase().includes(search.toLowerCase())) return false;
    return true;
  });

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold text-slate-900 dark:text-white">Service Requests Queue</h1>
          <p className="text-xs text-slate-500">Software installations, hardware procurement, access provisioning & HR/Finance workflows.</p>
        </div>
        <div className="flex items-center gap-2">
          <select className="input-field py-1.5 text-xs w-36" value={typeFilter} onChange={(e) => setTypeFilter(e.target.value)}>
            <option value="all">All Types</option>
            <option value="software">Software</option>
            <option value="hardware">Hardware</option>
            <option value="access">Access</option>
            <option value="general">General / HR</option>
          </select>
          <div className="relative w-56">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-2" />
            <input className="input-field pl-9 py-1.5 text-xs" placeholder="Search requests..." value={search} onChange={(e) => setSearch(e.target.value)} />
          </div>
        </div>
      </div>

      <div className="card-surface overflow-x-auto">
        <table className="w-full text-left text-xs">
          <thead className="bg-slate-50 dark:bg-slate-800/60 text-slate-500 uppercase text-[10px] tracking-wider border-b border-slate-200 dark:border-slate-800">
            <tr>
              <th className="px-4 py-3 font-semibold">Key</th>
              <th className="px-4 py-3 font-semibold">Title</th>
              <th className="px-4 py-3 font-semibold">Type</th>
              <th className="px-4 py-3 font-semibold">Requester</th>
              <th className="px-4 py-3 font-semibold">Approval</th>
              <th className="px-4 py-3 font-semibold">Status</th>
              <th className="px-4 py-3 font-semibold">Group</th>
              <th className="px-4 py-3 font-semibold">Created</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
            {filtered.map((r) => (
              <tr key={r.id} onClick={() => onOpenRequest(r.id)} className="hover:bg-slate-50 dark:hover:bg-slate-800/50 cursor-pointer transition">
                <td className="px-4 py-3 font-mono font-semibold text-emerald-600 whitespace-nowrap">{r.number}</td>
                <td className="px-4 py-3 font-medium text-slate-800 dark:text-slate-100 max-w-xs truncate">{r.title}</td>
                <td className="px-4 py-3 capitalize text-slate-500">{r.request_type}</td>
                <td className="px-4 py-3 text-slate-600 dark:text-slate-300 whitespace-nowrap">{r.requester_name}</td>
                <td className="px-4 py-3"><StatusPill status={r.approval_status} /></td>
                <td className="px-4 py-3"><StatusPill status={r.status} /></td>
                <td className="px-4 py-3 text-slate-500 whitespace-nowrap">{r.assigned_group_name || '—'}</td>
                <td className="px-4 py-3 text-slate-400 whitespace-nowrap">{timeAgo(r.created_at)}</td>
              </tr>
            ))}
            {filtered.length === 0 && <tr><td colSpan={8} className="text-center py-10 text-slate-400">No requests match filter.</td></tr>}
          </tbody>
        </table>
      </div>
    </div>
  );
}
