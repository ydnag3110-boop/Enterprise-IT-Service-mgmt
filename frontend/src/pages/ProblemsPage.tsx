import React, { useEffect, useState } from 'react';
import { Plus, Bug, CheckCircle2, AlertTriangle, X } from 'lucide-react';
import { api } from '../api';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { PriorityBadge, StatusPill } from '../components/StatusBadge';
import { Problem } from '../types';

export function ProblemsPage({ onOpenIncident }: { onOpenIncident: (id: number) => void }) {
  const { meta } = useAuth();
  const toast = useToast();
  const [rows, setRows] = useState<Problem[]>([]);
  const [kedbOnly, setKedbOnly] = useState(false);
  const [showCreate, setShowCreate] = useState(false);
  const [form, setForm] = useState({ title: '', description: '', category: 'VPN Issues', priority: 'P2', root_cause: '', workaround: '', is_known_error: true });

  const load = () => api<Problem[]>('/api/problems').then(setRows).catch(() => {});
  useEffect(() => { load(); }, []);

  const create = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await api('/api/problems', { method: 'POST', body: JSON.stringify(form) });
      toast.push('Problem record created');
      setShowCreate(false);
      setForm({ title: '', description: '', category: 'VPN Issues', priority: 'P2', root_cause: '', workaround: '', is_known_error: true });
      load();
    } catch (err: any) {
      toast.push(err.message, 'error');
    }
  };

  const toggleStatus = async (p: Problem, status: string) => {
    await api(`/api/problems/${p.id}`, { method: 'PUT', body: JSON.stringify({ status }) });
    toast.push(`${p.number} moved to ${status}`);
    load();
  };

  const visible = kedbOnly ? rows.filter((r) => r.is_known_error) : rows;

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold text-slate-900 dark:text-white">Problem Management & KEDB</h1>
          <p className="text-xs text-slate-500">Root Cause Analysis (RCA), Known Error Database, workarounds & linked recurring incidents.</p>
        </div>
        <div className="flex items-center gap-2">
          <button onClick={() => setKedbOnly((v) => !v)} className={`btn-secondary text-xs ${kedbOnly ? 'border-purple-400 bg-purple-50 text-purple-700 dark:bg-purple-950/50 dark:text-purple-300' : ''}`}>
            <AlertTriangle className="w-3.5 h-3.5" /> {kedbOnly ? 'Showing KEDB Only' : 'Filter Known Errors'}
          </button>
          <button onClick={() => setShowCreate(true)} className="btn-primary text-xs bg-emerald-600 hover:bg-emerald-700"><Plus className="w-4 h-4" /> New Problem</button>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        {visible.map((p) => (
          <div key={p.id} className="card-surface p-5 space-y-3">
            <div className="flex flex-wrap items-start justify-between gap-2">
              <div>
                <div className="flex items-center gap-2 mb-1">
                  <span className="font-mono text-xs font-bold text-purple-600">{p.number}</span>
                  <PriorityBadge priority={p.priority} />
                  <StatusPill status={p.status} />
                  {p.is_known_error ? <span className="text-[10px] font-bold uppercase px-1.5 py-0.5 rounded bg-rose-100 text-rose-700 dark:bg-rose-950 dark:text-rose-300">KEDB</span> : null}
                </div>
                <h3 className="text-sm font-semibold text-slate-900 dark:text-white">{p.title}</h3>
                <p className="text-[11px] text-slate-400 mt-0.5">{p.category} · Owner: {p.owner_name || 'Unassigned'} · {p.ci_name || 'No CI'}</p>
              </div>
              <Bug className="w-5 h-5 text-purple-400 shrink-0" />
            </div>

            {p.root_cause && (
              <div className="rounded-lg bg-slate-50 dark:bg-slate-800/50 p-3 text-xs">
                <span className="font-semibold text-slate-500 uppercase text-[10px] block mb-0.5">Root Cause</span>
                <p className="text-slate-700 dark:text-slate-200">{p.root_cause}</p>
              </div>
            )}
            {p.workaround && (
              <div className="rounded-lg bg-amber-50/70 dark:bg-amber-950/30 border border-amber-200/70 dark:border-amber-900 p-3 text-xs">
                <span className="font-semibold text-amber-700 dark:text-amber-300 uppercase text-[10px] block mb-0.5">Known Workaround</span>
                <p className="text-amber-900 dark:text-amber-100">{p.workaround}</p>
              </div>
            )}
            {p.permanent_resolution && (
              <div className="rounded-lg bg-emerald-50/70 dark:bg-emerald-950/30 border border-emerald-200/70 dark:border-emerald-900 p-3 text-xs flex items-start gap-2">
                <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 mt-0.5 shrink-0" />
                <div>
                  <span className="font-semibold text-emerald-700 dark:text-emerald-300 uppercase text-[10px] block">Permanent Resolution</span>
                  <p className="text-emerald-900 dark:text-emerald-100">{p.permanent_resolution}</p>
                </div>
              </div>
            )}

            <div className="pt-2 border-t border-slate-100 dark:border-slate-800 flex flex-wrap items-center justify-between gap-2 text-xs">
              <div className="flex flex-wrap items-center gap-1.5">
                <span className="text-[11px] text-slate-400">Linked Incidents ({p.linked_incidents_count || 0}):</span>
                {(p.linked_incidents || []).map((inc) => (
                  <button key={inc.id} onClick={() => onOpenIncident(inc.id)} className="font-mono text-[11px] font-semibold text-blue-600 hover:underline px-1.5 py-0.5 rounded bg-blue-50 dark:bg-blue-950/50">
                    {inc.number}
                  </button>
                ))}
              </div>
              {p.status !== 'Resolved' && (
                <button onClick={() => toggleStatus(p, 'Resolved')} className="text-[11px] font-semibold text-emerald-600 hover:underline">Mark Resolved</button>
              )}
            </div>
          </div>
        ))}
      </div>

      {showCreate && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4">
          <form onSubmit={create} className="w-full max-w-lg bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-soft p-6 space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="text-base font-semibold">Create Problem Record</h2>
              <button type="button" onClick={() => setShowCreate(false)}><X className="w-4 h-4 text-slate-400" /></button>
            </div>
            <div><label className="label-text">Title *</label><input className="input-field" value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} required /></div>
            <div className="grid grid-cols-2 gap-3">
              <div><label className="label-text">Category</label><select className="input-field" value={form.category} onChange={(e) => setForm({ ...form, category: e.target.value })}>{(meta?.categories || ['VPN Issues']).map((c) => <option key={c}>{c}</option>)}</select></div>
              <div><label className="label-text">Priority</label><select className="input-field" value={form.priority} onChange={(e) => setForm({ ...form, priority: e.target.value })}><option>P1</option><option>P2</option><option>P3</option><option>P4</option></select></div>
            </div>
            <div><label className="label-text">Root Cause Analysis</label><textarea className="input-field min-h-[60px]" value={form.root_cause} onChange={(e) => setForm({ ...form, root_cause: e.target.value })} /></div>
            <div><label className="label-text">Workaround</label><textarea className="input-field min-h-[60px]" value={form.workaround} onChange={(e) => setForm({ ...form, workaround: e.target.value })} /></div>
            <label className="inline-flex items-center gap-2 text-xs"><input type="checkbox" checked={form.is_known_error} onChange={(e) => setForm({ ...form, is_known_error: e.target.checked })} /> Add to Known Error Database (KEDB)</label>
            <div className="flex justify-end gap-2 pt-2">
              <button type="button" onClick={() => setShowCreate(false)} className="btn-secondary">Cancel</button>
              <button type="submit" className="btn-primary bg-emerald-600 hover:bg-emerald-700">Create Problem</button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
