import { useEffect, useState } from 'react';
import { Clock, Sparkles, Shield, FileText, Save } from 'lucide-react';
import { api, timeAgo } from '../api';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { AuditLog } from '../types';

export function AdminSettingsPage() {
  const { meta, refreshMeta } = useAuth();
  const toast = useToast();
  const [tab, setTab] = useState<'sla' | 'ai' | 'audit'>('sla');
  const [slas, setSlas] = useState<any[]>([]);
  const [aiCfg, setAiCfg] = useState<Record<string, boolean>>({});
  const [audits, setAudits] = useState<AuditLog[]>([]);

  useEffect(() => {
    setSlas(meta?.slaPolicies || []);
    setAiCfg(meta?.aiSettings || {});
  }, [meta]);

  useEffect(() => {
    if (tab === 'audit') {
      api<AuditLog[]>('/api/admin/audit-logs').then(setAudits).catch(() => {});
    }
  }, [tab]);

  const saveSla = async (policy: any) => {
    await api(`/api/admin/sla/${policy.priority}`, { method: 'PUT', body: JSON.stringify(policy) });
    toast.push(`Updated SLA policy for ${policy.priority}`);
    refreshMeta();
  };

  const toggleAi = async (key: string) => {
    const next = { ...aiCfg, [key]: !aiCfg[key] };
    setAiCfg(next);
    await api('/api/admin/settings/ai_features', { method: 'PUT', body: JSON.stringify(next) });
    toast.push('AI automation preference updated', 'info');
    refreshMeta();
  };

  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-xl font-bold text-slate-900 dark:text-white flex items-center gap-2"><Shield className="w-5 h-5 text-purple-600" /> Administration & Platform Settings</h1>
        <p className="text-xs text-slate-500">Configure SLA matrices, business calendars, AI automation toggles & review immutable audit logs.</p>
      </div>

      <div className="inline-flex rounded-lg bg-slate-200/70 dark:bg-slate-800 p-1 text-xs font-medium">
        <button onClick={() => setTab('sla')} className={`px-3.5 py-1.5 rounded-md inline-flex items-center gap-1.5 ${tab === 'sla' ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-sm' : 'text-slate-600 dark:text-slate-400'}`}><Clock className="w-3.5 h-3.5" /> SLA Matrix</button>
        <button onClick={() => setTab('ai')} className={`px-3.5 py-1.5 rounded-md inline-flex items-center gap-1.5 ${tab === 'ai' ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-sm' : 'text-slate-600 dark:text-slate-400'}`}><Sparkles className="w-3.5 h-3.5" /> AI Automation</button>
        <button onClick={() => setTab('audit')} className={`px-3.5 py-1.5 rounded-md inline-flex items-center gap-1.5 ${tab === 'audit' ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-sm' : 'text-slate-600 dark:text-slate-400'}`}><FileText className="w-3.5 h-3.5" /> Audit Logs</button>
      </div>

      {tab === 'sla' && (
        <div className="space-y-4">
          <div className="card-surface overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-50 dark:bg-slate-800/60 text-slate-500 uppercase text-[10px] tracking-wider border-b border-slate-200 dark:border-slate-800">
                <tr>
                  <th className="px-4 py-3">Priority</th>
                  <th className="px-4 py-3">Initial Response (mins)</th>
                  <th className="px-4 py-3">Resolution Target (mins)</th>
                  <th className="px-4 py-3">Escalate At (%)</th>
                  <th className="px-4 py-3">Business Hrs Only</th>
                  <th className="px-4 py-3 text-right">Save</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {slas.map((p, idx) => (
                  <tr key={p.priority}>
                    <td className="px-4 py-3 font-bold" style={{ color: p.color }}>{p.label}</td>
                    <td className="px-4 py-3"><input type="number" className="input-field py-1 w-24 text-xs" value={p.response_minutes} onChange={(e) => setSlas(slas.map((x, i) => i === idx ? { ...x, response_minutes: Number(e.target.value) } : x))} /></td>
                    <td className="px-4 py-3"><input type="number" className="input-field py-1 w-24 text-xs" value={p.resolution_minutes} onChange={(e) => setSlas(slas.map((x, i) => i === idx ? { ...x, resolution_minutes: Number(e.target.value) } : x))} /></td>
                    <td className="px-4 py-3"><input type="number" className="input-field py-1 w-20 text-xs" value={p.escalation_after_pct} onChange={(e) => setSlas(slas.map((x, i) => i === idx ? { ...x, escalation_after_pct: Number(e.target.value) } : x))} /></td>
                    <td className="px-4 py-3"><input type="checkbox" checked={Boolean(p.business_hours_only)} onChange={(e) => setSlas(slas.map((x, i) => i === idx ? { ...x, business_hours_only: e.target.checked ? 1 : 0 } : x))} /></td>
                    <td className="px-4 py-3 text-right"><button onClick={() => saveSla(p)} className="btn-secondary py-1 px-2.5 text-xs"><Save className="w-3.5 h-3.5" /> Save</button></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          {meta?.calendar && (
            <div className="card-surface p-4 text-xs space-y-1">
              <p className="font-semibold text-slate-900 dark:text-white">Active Business Calendar: {meta.calendar.name}</p>
              <p className="text-slate-500">Work days: {meta.calendar.work_days} · Hours: {meta.calendar.start_hour}–{meta.calendar.end_hour} ({meta.calendar.timezone})</p>
              <p className="text-slate-400">Holidays: {(meta.calendar.holidays || []).join(', ')}</p>
            </div>
          )}
        </div>
      )}

      {tab === 'ai' && (
        <div className="card-surface divide-y divide-slate-100 dark:divide-slate-800">
          {[
            ['auto_categorization', 'AI-Powered Incident Categorization', 'Predict ITIL category from short description and error details.'],
            ['priority_recommendation', 'AI Priority Recommendations', 'Suggest Impact, Urgency & Priority from business impact phrasing.'],
            ['auto_routing', 'Intelligent Ticket Auto-Routing', 'Automatically assign incidents to the least-loaded agent in the right group.'],
            ['duplicate_detection', 'Duplicate Incident Detection', 'Flag similar active incidents during ticket submission.'],
            ['kb_suggestions', 'Recommended Knowledge Articles', 'Surface matching KB troubleshooting guides before and after filing.'],
            ['ai_chatbot', 'AI Service Desk Assistant (Live Chat)', 'Respond immediately to common employee questions before agent pickup.'],
            ['sla_breach_prediction', 'SLA Breach Risk Alerts', 'Highlight tickets nearing resolution deadline in Agent Queues.'],
          ].map(([key, title, desc]) => (
            <div key={key} className="p-4 flex items-center justify-between gap-4">
              <div>
                <p className="text-sm font-semibold text-slate-800 dark:text-slate-100">{title}</p>
                <p className="text-xs text-slate-500">{desc}</p>
              </div>
              <button
                onClick={() => toggleAi(key)}
                className={`relative w-11 h-6 rounded-full transition shrink-0 ${aiCfg[key] ? 'bg-purple-600' : 'bg-slate-300 dark:bg-slate-700'}`}
              >
                <span className={`absolute top-0.5 left-0.5 w-5 h-5 rounded-full bg-white shadow transition-transform ${aiCfg[key] ? 'translate-x-5' : ''}`} />
              </button>
            </div>
          ))}
        </div>
      )}

      {tab === 'audit' && (
        <div className="card-surface overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-slate-50 dark:bg-slate-800/60 text-slate-500 uppercase text-[10px] tracking-wider border-b border-slate-200 dark:border-slate-800">
              <tr>
                <th className="px-4 py-3">Time</th>
                <th className="px-4 py-3">User</th>
                <th className="px-4 py-3">Action</th>
                <th className="px-4 py-3">Entity</th>
                <th className="px-4 py-3">Details</th>
                <th className="px-4 py-3">IP</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
              {audits.map((a) => (
                <tr key={a.id} className="hover:bg-slate-50 dark:hover:bg-slate-800/40">
                  <td className="px-4 py-2.5 text-slate-400 whitespace-nowrap">{timeAgo(a.created_at)}</td>
                  <td className="px-4 py-2.5 font-medium whitespace-nowrap">{a.user_name || 'System'}</td>
                  <td className="px-4 py-2.5 font-mono text-[11px] font-semibold text-purple-600">{a.action}</td>
                  <td className="px-4 py-2.5 font-mono">{a.entity_number || a.entity_type || '—'}</td>
                  <td className="px-4 py-2.5 text-slate-500 max-w-sm truncate">{a.details}</td>
                  <td className="px-4 py-2.5 font-mono text-slate-400">{a.ip_address}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
