import React, { useEffect, useState } from 'react';
import { Plus, X, GitPullRequest } from 'lucide-react';
import { api } from '../api';
import { useToast } from '../context/ToastContext';
import { PriorityBadge, StatusPill } from '../components/StatusBadge';
import { ChangeRequest } from '../types';

const WORKFLOW = ['Draft', 'Submitted', 'Assessment', 'Approval', 'Scheduled', 'Implementation', 'Review', 'Closed'];

export function ChangesPage() {
  const toast = useToast();
  const [rows, setRows] = useState<ChangeRequest[]>([]);
  const [showCreate, setShowCreate] = useState(false);
  const [form, setForm] = useState({
    title: '', description: '', change_type: 'Normal', risk_level: 'Medium',
    business_justification: '', implementation_plan: '', backout_plan: '', testing_plan: '',
  });

  const load = () => api<ChangeRequest[]>('/api/changes').then(setRows).catch(() => {});
  useEffect(() => { load(); }, []);

  const create = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await api('/api/changes', { method: 'POST', body: JSON.stringify(form) });
      toast.push('Change request submitted for CAB review');
      setShowCreate(false);
      load();
    } catch (err: any) {
      toast.push(err.message, 'error');
    }
  };

  const advance = async (c: ChangeRequest) => {
    const idx = WORKFLOW.indexOf(c.status);
    const next = WORKFLOW[Math.min(WORKFLOW.length - 1, idx + 1)];
    await api(`/api/changes/${c.id}`, { method: 'PUT', body: JSON.stringify({ status: next }) });
    toast.push(`${c.number} moved to ${next}`);
    load();
  };

  const typeTone: Record<string, string> = {
    Emergency: 'bg-rose-100 text-rose-700 dark:bg-rose-950 dark:text-rose-300',
    Normal: 'bg-blue-100 text-blue-700 dark:bg-blue-950 dark:text-blue-300',
    Standard: 'bg-emerald-100 text-emerald-700 dark:bg-emerald-950 dark:text-emerald-300',
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold text-slate-900 dark:text-white">Change Enablement (CAB)</h1>
          <p className="text-xs text-slate-500">Standard, Normal & Emergency changes with risk assessment, backout plans & CAB approvals.</p>
        </div>
        <button onClick={() => setShowCreate(true)} className="btn-primary text-xs bg-emerald-600 hover:bg-emerald-700"><Plus className="w-4 h-4" /> Request Change</button>
      </div>

      <div className="space-y-4">
        {rows.map((c) => (
          <div key={c.id} className="card-surface p-5 space-y-3">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <div className="flex flex-wrap items-center gap-2 mb-1">
                  <span className="font-mono text-xs font-bold text-cyan-600">{c.number}</span>
                  <span className={`text-[10px] font-bold uppercase px-2 py-0.5 rounded ${typeTone[c.change_type]}`}>{c.change_type}</span>
                  <PriorityBadge priority={c.priority} />
                  <StatusPill status={c.status} />
                  <span className="text-[11px] text-slate-500">Risk: <strong className={c.risk_level === 'High' ? 'text-rose-600' : 'text-slate-700 dark:text-slate-200'}>{c.risk_level}</strong></span>
                  <span className="text-[11px] text-slate-500">CAB: <strong>{c.cab_status}</strong></span>
                </div>
                <h3 className="text-sm font-semibold text-slate-900 dark:text-white">{c.title}</h3>
                <p className="text-xs text-slate-500 mt-0.5">{c.description}</p>
              </div>
              {c.status !== 'Closed' && (
                <button onClick={() => advance(c)} className="btn-secondary py-1.5 px-3 text-xs shrink-0">
                  <GitPullRequest className="w-3.5 h-3.5" /> Advance Stage →
                </button>
              )}
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-3 text-xs pt-2">
              <div className="rounded-lg bg-slate-50 dark:bg-slate-800/50 p-3">
                <span className="text-[10px] font-semibold uppercase text-slate-400 block mb-1">Implementation Plan</span>
                <p className="text-slate-700 dark:text-slate-200">{c.implementation_plan || '—'}</p>
              </div>
              <div className="rounded-lg bg-slate-50 dark:bg-slate-800/50 p-3">
                <span className="text-[10px] font-semibold uppercase text-slate-400 block mb-1">Backout Plan</span>
                <p className="text-slate-700 dark:text-slate-200">{c.backout_plan || '—'}</p>
              </div>
              <div className="rounded-lg bg-slate-50 dark:bg-slate-800/50 p-3">
                <span className="text-[10px] font-semibold uppercase text-slate-400 block mb-1">Testing Plan</span>
                <p className="text-slate-700 dark:text-slate-200">{c.testing_plan || '—'}</p>
              </div>
            </div>
            <p className="text-[11px] text-slate-400">Owner: {c.owner_name} · CI: {c.ci_name || 'N/A'} · Support Group: {c.support_group_name || '—'}</p>
          </div>
        ))}
      </div>

      {showCreate && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4 overflow-y-auto">
          <form onSubmit={create} className="w-full max-w-xl bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-soft p-6 space-y-4 my-8">
            <div className="flex items-center justify-between">
              <h2 className="text-base font-semibold">Submit Change Request (RFC)</h2>
              <button type="button" onClick={() => setShowCreate(false)}><X className="w-4 h-4 text-slate-400" /></button>
            </div>
            <div><label className="label-text">Title *</label><input className="input-field" value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} required /></div>
            <div className="grid grid-cols-2 gap-3">
              <div><label className="label-text">Change Type</label><select className="input-field" value={form.change_type} onChange={(e) => setForm({ ...form, change_type: e.target.value })}><option>Standard</option><option>Normal</option><option>Emergency</option></select></div>
              <div><label className="label-text">Risk Level</label><select className="input-field" value={form.risk_level} onChange={(e) => setForm({ ...form, risk_level: e.target.value })}><option>Low</option><option>Medium</option><option>High</option></select></div>
            </div>
            <div><label className="label-text">Description *</label><textarea className="input-field min-h-[60px]" value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} required /></div>
            <div><label className="label-text">Implementation Plan</label><textarea className="input-field min-h-[55px]" value={form.implementation_plan} onChange={(e) => setForm({ ...form, implementation_plan: e.target.value })} /></div>
            <div><label className="label-text">Backout Plan</label><textarea className="input-field min-h-[55px]" value={form.backout_plan} onChange={(e) => setForm({ ...form, backout_plan: e.target.value })} /></div>
            <div className="flex justify-end gap-2">
              <button type="button" onClick={() => setShowCreate(false)} className="btn-secondary">Cancel</button>
              <button type="submit" className="btn-primary bg-emerald-600 hover:bg-emerald-700">Submit RFC</button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
