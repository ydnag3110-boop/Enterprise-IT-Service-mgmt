import React, { useEffect, useState } from 'react';
import { Plus, X, Users, Building2 } from 'lucide-react';
import { api } from '../api';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { Avatar } from '../components/StatusBadge';
import { User } from '../types';

export function AdminUsersPage() {
  const { meta, refreshMeta } = useAuth();
  const toast = useToast();
  const [users, setUsers] = useState<User[]>([]);
  const [showAdd, setShowAdd] = useState(false);
  const [form, setForm] = useState({ name: '', email: '', role_code: 'employee', department_id: '', job_title: '' });

  const load = () => api<User[]>('/api/admin/users').then(setUsers).catch(() => {});
  useEffect(() => { load(); }, []);

  const addUser = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await api('/api/admin/users', { method: 'POST', body: JSON.stringify(form) });
      toast.push('User account created');
      setShowAdd(false);
      setForm({ name: '', email: '', role_code: 'employee', department_id: '', job_title: '' });
      load();
      refreshMeta();
    } catch (err: any) {
      toast.push(err.message, 'error');
    }
  };

  const toggleActive = async (u: User) => {
    await api(`/api/admin/users/${u.id}`, { method: 'PUT', body: JSON.stringify({ is_active: u.is_active ? 0 : 1 }) });
    toast.push(`${u.name} ${u.is_active ? 'deactivated' : 'reactivated'}`);
    load();
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold text-slate-900 dark:text-white flex items-center gap-2"><Users className="w-5 h-5 text-purple-600" /> Users, Roles & Support Groups</h1>
          <p className="text-xs text-slate-500">Manage RBAC accounts, multi-department organization & L1/L2/L3 support teams.</p>
        </div>
        <button onClick={() => setShowAdd(true)} className="btn-primary text-xs bg-purple-600 hover:bg-purple-700"><Plus className="w-4 h-4" /> Add User</button>
      </div>

      <div className="card-surface overflow-x-auto">
        <table className="w-full text-left text-xs">
          <thead className="bg-slate-50 dark:bg-slate-800/60 text-slate-500 uppercase text-[10px] tracking-wider border-b border-slate-200 dark:border-slate-800">
            <tr>
              <th className="px-4 py-3 font-semibold">User</th>
              <th className="px-4 py-3 font-semibold">Employee ID</th>
              <th className="px-4 py-3 font-semibold">Role</th>
              <th className="px-4 py-3 font-semibold">Department</th>
              <th className="px-4 py-3 font-semibold">MFA</th>
              <th className="px-4 py-3 font-semibold">Status</th>
              <th className="px-4 py-3 font-semibold text-right">Action</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
            {users.map((u) => (
              <tr key={u.id} className="hover:bg-slate-50 dark:hover:bg-slate-800/40">
                <td className="px-4 py-3">
                  <div className="flex items-center gap-2.5">
                    <Avatar name={u.name} color={u.avatar_color} size="sm" status={u.availability} />
                    <div><p className="font-semibold text-slate-800 dark:text-slate-100">{u.name}</p><p className="text-[10px] text-slate-400">{u.email}</p></div>
                  </div>
                </td>
                <td className="px-4 py-3 font-mono text-slate-500">{u.employee_id}</td>
                <td className="px-4 py-3 font-medium text-purple-700 dark:text-purple-300">{u.role_name || u.role_code}</td>
                <td className="px-4 py-3 text-slate-600 dark:text-slate-300">{u.department_name || '—'}</td>
                <td className="px-4 py-3">{u.mfa_enabled ? <span className="text-emerald-600 font-semibold">Enabled</span> : <span className="text-slate-400">Off</span>}</td>
                <td className="px-4 py-3">{u.is_active ? <span className="text-emerald-600 font-semibold">Active</span> : <span className="text-rose-500 font-semibold">Inactive</span>}</td>
                <td className="px-4 py-3 text-right">
                  <button onClick={() => toggleActive(u)} className="text-xs font-medium text-blue-600 hover:underline">
                    {u.is_active ? 'Deactivate' : 'Activate'}
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {/* Support Groups */}
      <div className="space-y-3">
        <h2 className="text-sm font-semibold text-slate-900 dark:text-white flex items-center gap-2"><Building2 className="w-4 h-4 text-purple-600" /> Support Groups</h2>
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3.5">
          {(meta?.supportGroups || []).map((g) => (
            <div key={g.id} className="card-surface p-4 text-xs space-y-1">
              <div className="flex items-center justify-between">
                <span className="font-semibold text-slate-900 dark:text-white">{g.name}</span>
                <span className="text-[10px] font-bold px-2 py-0.5 rounded bg-purple-100 text-purple-700 dark:bg-purple-950 dark:text-purple-300">{g.tier}</span>
              </div>
              <p className="text-slate-500 font-mono text-[11px]">{g.email}</p>
              <p className="text-slate-400">Lead: {g.lead_name || '—'} · {g.member_count} member(s)</p>
            </div>
          ))}
        </div>
      </div>

      {showAdd && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4">
          <form onSubmit={addUser} className="w-full max-w-md bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-soft p-6 space-y-4">
            <div className="flex items-center justify-between"><h2 className="text-base font-semibold">Add Corporate User</h2><button type="button" onClick={() => setShowAdd(false)}><X className="w-4 h-4 text-slate-400" /></button></div>
            <div><label className="label-text">Full Name *</label><input className="input-field" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} required /></div>
            <div><label className="label-text">Corporate Email *</label><input type="email" className="input-field" value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} required /></div>
            <div className="grid grid-cols-2 gap-3">
              <div><label className="label-text">Role</label><select className="input-field" value={form.role_code} onChange={(e) => setForm({ ...form, role_code: e.target.value })}>{(meta?.roles || []).map((r) => <option key={r.code} value={r.code}>{r.name}</option>)}</select></div>
              <div><label className="label-text">Department</label><select className="input-field" value={form.department_id} onChange={(e) => setForm({ ...form, department_id: e.target.value })}><option value="">Select...</option>{(meta?.departments || []).map((d) => <option key={d.id} value={d.id}>{d.name}</option>)}</select></div>
            </div>
            <div><label className="label-text">Job Title</label><input className="input-field" value={form.job_title} onChange={(e) => setForm({ ...form, job_title: e.target.value })} /></div>
            <p className="text-[11px] text-slate-400">Default initial password: <code>Password@123</code></p>
            <div className="flex justify-end gap-2">
              <button type="button" onClick={() => setShowAdd(false)} className="btn-secondary">Cancel</button>
              <button type="submit" className="btn-primary bg-purple-600 hover:bg-purple-700">Create User</button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
