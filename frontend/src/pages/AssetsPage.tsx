import React, { useEffect, useState } from 'react';
import { Plus, Search, X } from 'lucide-react';
import { api } from '../api';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { StatusPill } from '../components/StatusBadge';
import { Asset } from '../types';

export function AssetsPage() {
  const { meta } = useAuth();
  const toast = useToast();
  const [rows, setRows] = useState<Asset[]>([]);
  const [typeFilter, setTypeFilter] = useState('all');
  const [search, setSearch] = useState('');
  const [showCreate, setShowCreate] = useState(false);
  const [form, setForm] = useState({ name: '', asset_type: 'Laptop', manufacturer: '', model: '', serial_number: '', operating_system: '', warranty_expiry: '' });

  const load = () => api<Asset[]>('/api/assets').then(setRows).catch(() => {});
  useEffect(() => { load(); }, []);

  const create = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await api('/api/assets', { method: 'POST', body: JSON.stringify(form) });
      toast.push('Asset registered in inventory');
      setShowCreate(false);
      load();
    } catch (err: any) {
      toast.push(err.message, 'error');
    }
  };

  const types = Array.from(new Set(rows.map((r) => r.asset_type)));
  const filtered = rows.filter((r) => {
    if (typeFilter !== 'all' && r.asset_type !== typeFilter) return false;
    if (search && !`${r.asset_tag} ${r.name} ${r.serial_number} ${r.assigned_user_name || ''}`.toLowerCase().includes(search.toLowerCase())) return false;
    return true;
  });

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold text-slate-900 dark:text-white">IT Asset Management</h1>
          <p className="text-xs text-slate-500">Track laptops, servers, network hardware, software licences, VMs & warranties.</p>
        </div>
        <button onClick={() => setShowCreate(true)} className="btn-primary text-xs bg-emerald-600 hover:bg-emerald-700"><Plus className="w-4 h-4" /> Register Asset</button>
      </div>

      <div className="flex flex-wrap items-center gap-2">
        <div className="relative flex-1 min-w-[200px] max-w-sm">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-2" />
          <input className="input-field pl-9 py-1.5 text-xs" placeholder="Search tag, serial, name, employee..." value={search} onChange={(e) => setSearch(e.target.value)} />
        </div>
        <select className="input-field py-1.5 text-xs w-44" value={typeFilter} onChange={(e) => setTypeFilter(e.target.value)}>
          <option value="all">All Asset Types</option>
          {types.map((t) => <option key={t}>{t}</option>)}
        </select>
      </div>

      <div className="card-surface overflow-x-auto">
        <table className="w-full text-left text-xs">
          <thead className="bg-slate-50 dark:bg-slate-800/60 text-slate-500 uppercase text-[10px] tracking-wider border-b border-slate-200 dark:border-slate-800">
            <tr>
              <th className="px-4 py-3 font-semibold">Asset Tag</th>
              <th className="px-4 py-3 font-semibold">Name / Model</th>
              <th className="px-4 py-3 font-semibold">Type</th>
              <th className="px-4 py-3 font-semibold">Assigned To</th>
              <th className="px-4 py-3 font-semibold">Location</th>
              <th className="px-4 py-3 font-semibold">OS / Details</th>
              <th className="px-4 py-3 font-semibold">Warranty</th>
              <th className="px-4 py-3 font-semibold">Status</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
            {filtered.map((a) => (
              <tr key={a.id} className="hover:bg-slate-50 dark:hover:bg-slate-800/40">
                <td className="px-4 py-3 font-mono font-semibold text-blue-600 whitespace-nowrap">{a.asset_tag}</td>
                <td className="px-4 py-3"><p className="font-medium text-slate-800 dark:text-slate-100">{a.name}</p><p className="text-[10px] text-slate-400 font-mono">{a.serial_number}</p></td>
                <td className="px-4 py-3 text-slate-500 whitespace-nowrap">{a.asset_type}</td>
                <td className="px-4 py-3 text-slate-700 dark:text-slate-200 whitespace-nowrap">{a.assigned_user_name || <span className="text-slate-400 italic">Shared / Pool</span>}</td>
                <td className="px-4 py-3 text-slate-500 whitespace-nowrap">{a.location_name || '—'}</td>
                <td className="px-4 py-3 text-slate-500 max-w-[180px] truncate">{a.operating_system || a.config_details}</td>
                <td className="px-4 py-3 text-slate-500 whitespace-nowrap">{a.warranty_expiry || '—'}</td>
                <td className="px-4 py-3"><StatusPill status={a.status} /></td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {showCreate && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4">
          <form onSubmit={create} className="w-full max-w-lg bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-soft p-6 space-y-4">
            <div className="flex items-center justify-between"><h2 className="text-base font-semibold">Register IT Asset</h2><button type="button" onClick={() => setShowCreate(false)}><X className="w-4 h-4 text-slate-400" /></button></div>
            <div><label className="label-text">Asset Name *</label><input className="input-field" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} required /></div>
            <div className="grid grid-cols-2 gap-3">
              <div><label className="label-text">Type</label><select className="input-field" value={form.asset_type} onChange={(e) => setForm({ ...form, asset_type: e.target.value })}>{['Laptop', 'Desktop', 'Server', 'Monitor', 'Printer', 'Network Equipment', 'Mobile Devices', 'Software Licences', 'Virtual Machine'].map((t) => <option key={t}>{t}</option>)}</select></div>
              <div><label className="label-text">Serial Number</label><input className="input-field" value={form.serial_number} onChange={(e) => setForm({ ...form, serial_number: e.target.value })} /></div>
              <div><label className="label-text">Manufacturer</label><input className="input-field" value={form.manufacturer} onChange={(e) => setForm({ ...form, manufacturer: e.target.value })} /></div>
              <div><label className="label-text">Warranty Expiry</label><input type="date" className="input-field" value={form.warranty_expiry} onChange={(e) => setForm({ ...form, warranty_expiry: e.target.value })} /></div>
            </div>
            <div><label className="label-text">Operating System</label><input className="input-field" value={form.operating_system} onChange={(e) => setForm({ ...form, operating_system: e.target.value })} /></div>
            <div className="flex justify-end gap-2">
              <button type="button" onClick={() => setShowCreate(false)} className="btn-secondary">Cancel</button>
              <button type="submit" className="btn-primary bg-emerald-600 hover:bg-emerald-700">Save Asset</button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
