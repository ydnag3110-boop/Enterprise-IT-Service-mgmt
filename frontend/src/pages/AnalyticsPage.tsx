import { useEffect, useState } from 'react';
import {
  ResponsiveContainer, PieChart, Pie, Cell, Tooltip,
  BarChart, Bar, XAxis, YAxis, CartesianGrid, AreaChart, Area,
} from 'recharts';
import { Ticket, AlertTriangle, Bug, RefreshCw, Download, Star } from 'lucide-react';
import { api } from '../api';
import { useAuth } from '../context/AuthContext';

const SEV_COLORS = ['#EF4444', '#F59E0B', '#3B82F6', '#10B981'];
const PRIORITY_BAR_COLORS: Record<string, string> = {
  P1: 'bg-rose-500',
  P2: 'bg-amber-500',
  P3: 'bg-cyan-500',
  P4: 'bg-emerald-500',
};

export function AnalyticsPage() {
  const { meta } = useAuth();
  const [data, setData] = useState<any>(null);
  const [deptId, setDeptId] = useState('all');
  const [groupId, setGroupId] = useState('all');

  useEffect(() => {
    const params = new URLSearchParams();
    if (deptId !== 'all') params.set('department_id', deptId);
    if (groupId !== 'all') params.set('group_id', groupId);
    api(`/api/analytics?${params.toString()}`).then(setData).catch(() => {});
  }, [deptId, groupId]);

  const exportSummaryCsv = () => {
    if (!data) return;
    const lines = [
      'Metric,Value',
      `Service Requests,${data.kpis.serviceRequests}`,
      `Incidents,${data.kpis.incidents}`,
      `Problems,${data.kpis.problems}`,
      `Changes,${data.kpis.changes}`,
      `SLA Compliance %,${data.kpis.slaCompliance}`,
      `FCR %,${data.kpis.fcrPct}`,
      `Average CSAT,${data.kpis.avgCsat}`,
    ];
    const blob = new Blob([lines.join('\n')], { type: 'text/csv' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = 'nexusdesk-sla-report.csv';
    a.click();
  };

  if (!data) return <div className="card-surface p-12 text-center text-sm text-slate-400">Loading SLA & executive analytics...</div>;

  const k = data.kpis;
  const donutData = data.byPriority.map((p: any, idx: number) => ({
    name: `Sev ${idx + 1} (${p.name})`,
    value: p.count,
    color: SEV_COLORS[idx],
  }));

  return (
    <div className="space-y-5">
      {/* Header + Filters */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold text-slate-900 dark:text-white flex items-center gap-2">
            <span className="w-1 h-5 rounded-full bg-purple-600 inline-block" /> SLA Performance Overview
          </h1>
          <p className="text-xs text-slate-500">Executive metrics, SLA compliance, change success rate, agent productivity & CSAT.</p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <select className="input-field py-1.5 text-xs w-40" value={deptId} onChange={(e) => setDeptId(e.target.value)}>
            <option value="all">All Departments</option>
            {(meta?.departments || []).map((d) => <option key={d.id} value={d.id}>{d.name}</option>)}
          </select>
          <select className="input-field py-1.5 text-xs w-44" value={groupId} onChange={(e) => setGroupId(e.target.value)}>
            <option value="all">All Support Groups</option>
            {(meta?.supportGroups || []).map((g) => <option key={g.id} value={g.id}>{g.name}</option>)}
          </select>
          <button onClick={exportSummaryCsv} className="btn-secondary py-1.5 px-3 text-xs"><Download className="w-3.5 h-3.5" /> Export CSV</button>
        </div>
      </div>

      {/* 4 Tinted KPI Header Tiles (Matching Screenshotref2.jpg Management Dashboard!) */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="rounded-2xl p-5 bg-[#EFF6FF] dark:bg-blue-950/40 border border-blue-100 dark:border-blue-900/60 flex items-center gap-4">
          <div className="w-11 h-11 rounded-xl bg-white dark:bg-slate-900 text-blue-600 flex items-center justify-center shadow-sm"><Ticket className="w-5 h-5" /></div>
          <div>
            <p className="text-[10px] font-bold uppercase tracking-wider text-blue-700 dark:text-blue-300">Service Requests</p>
            <p className="text-2xl font-bold text-slate-900 dark:text-white">{k.serviceRequests} <span className="text-xs font-semibold text-emerald-600">+12%</span></p>
          </div>
        </div>
        <div className="rounded-2xl p-5 bg-[#FFF7ED] dark:bg-amber-950/40 border border-amber-100 dark:border-amber-900/60 flex items-center gap-4">
          <div className="w-11 h-11 rounded-xl bg-white dark:bg-slate-900 text-amber-600 flex items-center justify-center shadow-sm"><AlertTriangle className="w-5 h-5" /></div>
          <div>
            <p className="text-[10px] font-bold uppercase tracking-wider text-amber-700 dark:text-amber-300">Incidents</p>
            <p className="text-2xl font-bold text-slate-900 dark:text-white">{k.incidents} <span className="text-xs font-semibold text-blue-600">-8%</span></p>
          </div>
        </div>
        <div className="rounded-2xl p-5 bg-[#F5F3FF] dark:bg-purple-950/40 border border-purple-100 dark:border-purple-900/60 flex items-center gap-4">
          <div className="w-11 h-11 rounded-xl bg-white dark:bg-slate-900 text-purple-600 flex items-center justify-center shadow-sm"><Bug className="w-5 h-5" /></div>
          <div>
            <p className="text-[10px] font-bold uppercase tracking-wider text-purple-700 dark:text-purple-300">Problems</p>
            <p className="text-2xl font-bold text-slate-900 dark:text-white">{k.problems} <span className="text-xs font-semibold text-blue-600">-15%</span></p>
          </div>
        </div>
        <div className="rounded-2xl p-5 bg-[#ECFDF5] dark:bg-emerald-950/40 border border-emerald-100 dark:border-emerald-900/60 flex items-center gap-4">
          <div className="w-11 h-11 rounded-xl bg-white dark:bg-slate-900 text-emerald-600 flex items-center justify-center shadow-sm"><RefreshCw className="w-5 h-5" /></div>
          <div>
            <p className="text-[10px] font-bold uppercase tracking-wider text-emerald-700 dark:text-emerald-300">Changes</p>
            <p className="text-2xl font-bold text-slate-900 dark:text-white">{k.changes} <span className="text-xs font-semibold text-emerald-600">+5%</span></p>
          </div>
        </div>
      </div>

      {/* Exact 2x2 Core Grid from Screenshotref2.jpg */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        {/* Incident Performance */}
        <div className="card-surface p-5 space-y-4">
          <h3 className="text-xs font-bold uppercase tracking-wider text-slate-600 dark:text-slate-300 flex items-center gap-2">
            <span className="w-2 h-2 rounded-full bg-blue-500" /> Incident Performance
          </h3>
          <div className="space-y-3 text-xs">
            <div>
              <div className="flex justify-between mb-1"><span className="text-slate-500">Incidents Raised</span><span className="font-bold">{k.incidents}</span></div>
              <div className="h-2 rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden"><div className="h-full bg-blue-500 rounded-full" style={{ width: '100%' }} /></div>
            </div>
            <div>
              <div className="flex justify-between mb-1"><span className="text-slate-500">Within SLA Target</span><span className="font-bold text-emerald-600">{k.resolvedWithinSla}</span></div>
              <div className="h-2 rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden"><div className="h-full bg-emerald-500 rounded-full" style={{ width: `${k.slaCompliance}%` }} /></div>
            </div>
            <div>
              <div className="flex justify-between mb-1"><span className="text-slate-500">SLA Compliance</span><span className="font-bold">{k.slaCompliance}%</span></div>
              <div className="h-2.5 rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden"><div className="h-full bg-gradient-to-r from-blue-500 to-emerald-500 rounded-full" style={{ width: `${k.slaCompliance}%` }} /></div>
            </div>
          </div>
          <div className="grid grid-cols-3 gap-2 pt-2 border-t border-slate-100 dark:border-slate-800 text-center">
            <div><p className="text-[10px] text-slate-400 uppercase">Avg Response</p><p className="text-sm font-bold">{k.avgResponseMinutes}m</p></div>
            <div><p className="text-[10px] text-slate-400 uppercase">FCR Rate</p><p className="text-sm font-bold text-emerald-600">{k.fcrPct}%</p></div>
            <div><p className="text-[10px] text-slate-400 uppercase">CSAT</p><p className="text-sm font-bold text-amber-500 inline-flex items-center gap-1"><Star className="w-3.5 h-3.5 fill-amber-400" /> {k.avgCsat}</p></div>
          </div>
        </div>

        {/* Severity Distribution Donut */}
        <div className="card-surface p-5">
          <h3 className="text-xs font-bold uppercase tracking-wider text-slate-600 dark:text-slate-300 flex items-center gap-2 mb-3">
            <span className="w-2 h-2 rounded-full bg-amber-500" /> Severity Distribution
          </h3>
          <div className="flex items-center gap-4">
            <div className="w-44 h-44 relative shrink-0">
              <ResponsiveContainer width="100%" height="100%">
                <PieChart>
                  <Pie data={donutData} dataKey="value" innerRadius={48} outerRadius={72} paddingAngle={3}>
                    {donutData.map((entry: any, i: number) => <Cell key={i} fill={entry.color} />)}
                  </Pie>
                  <Tooltip />
                </PieChart>
              </ResponsiveContainer>
              <div className="absolute inset-0 flex flex-col items-center justify-center pointer-events-none">
                <span className="text-2xl font-bold text-slate-900 dark:text-white">{k.incidents}</span>
                <span className="text-[10px] text-slate-400">total</span>
              </div>
            </div>
            <div className="flex-1 space-y-2 text-xs">
              {donutData.map((d: any) => (
                <div key={d.name} className="flex items-center justify-between">
                  <span className="flex items-center gap-2 text-slate-600 dark:text-slate-300">
                    <span className="w-2.5 h-2.5 rounded-full" style={{ backgroundColor: d.color }} /> {d.name}
                  </span>
                  <span className="font-bold text-slate-900 dark:text-white">{d.value}</span>
                </div>
              ))}
            </div>
          </div>
        </div>

        {/* Change Management */}
        <div className="card-surface p-5 space-y-4">
          <h3 className="text-xs font-bold uppercase tracking-wider text-slate-600 dark:text-slate-300 flex items-center gap-2">
            <span className="w-2 h-2 rounded-full bg-emerald-500" /> Change Management
          </h3>
          <div className="space-y-3 text-xs">
            <div className="flex justify-between"><span className="text-slate-500">Changes Executed</span><span className="font-bold">{k.changes}</span></div>
            <div className="flex justify-between"><span className="text-slate-500">Emergency Changes</span><span className="font-bold text-rose-600">{k.emergencyChanges}</span></div>
            <div>
              <div className="flex justify-between mb-1"><span className="text-slate-500">Success Rate</span><span className="font-bold text-emerald-600">{k.changeSuccessRate}%</span></div>
              <div className="h-2.5 rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden"><div className="h-full bg-gradient-to-r from-emerald-500 to-teal-400 rounded-full" style={{ width: `${k.changeSuccessRate}%` }} /></div>
            </div>
          </div>
        </div>

        {/* Priority Distribution */}
        <div className="card-surface p-5 space-y-3">
          <h3 className="text-xs font-bold uppercase tracking-wider text-slate-600 dark:text-slate-300 flex items-center gap-2">
            <span className="w-2 h-2 rounded-full bg-rose-500" /> Priority Distribution
          </h3>
          <div className="space-y-3 text-xs">
            {data.byPriority.map((p: any) => (
              <div key={p.name} className="flex items-center gap-3">
                <span className="w-7 font-bold text-slate-700 dark:text-slate-200">{p.name}</span>
                <div className="flex-1 h-2.5 rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
                  <div className={`h-full rounded-full ${PRIORITY_BAR_COLORS[p.name] || 'bg-blue-500'}`} style={{ width: `${p.pct}%` }} />
                </div>
                <span className="w-10 text-right font-semibold text-slate-600 dark:text-slate-300">{p.pct}%</span>
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* Additional Executive Charts */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <div className="card-surface p-5">
          <h3 className="text-xs font-bold uppercase tracking-wider text-slate-600 dark:text-slate-300 mb-3">Monthly Volume Trend</h3>
          <div className="h-60">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={data.monthlyTrend}>
                <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                <XAxis dataKey="month" tick={{ fontSize: 11 }} />
                <YAxis tick={{ fontSize: 11 }} />
                <Tooltip />
                <Area type="monotone" dataKey="requests" stroke="#2563EB" fill="#DBEAFE" name="Requests" />
                <Area type="monotone" dataKey="incidents" stroke="#F59E0B" fill="#FEF3C7" name="Incidents" />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="card-surface p-5">
          <h3 className="text-xs font-bold uppercase tracking-wider text-slate-600 dark:text-slate-300 mb-3">Agent Productivity (Resolved vs Active)</h3>
          <div className="h-60">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={data.agentProductivity}>
                <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                <XAxis dataKey="name" tick={{ fontSize: 11 }} />
                <YAxis tick={{ fontSize: 11 }} allowDecimals={false} />
                <Tooltip />
                <Bar dataKey="resolved" fill="#10B981" radius={[4, 4, 0, 0]} name="Resolved" />
                <Bar dataKey="active" fill="#6366F1" radius={[4, 4, 0, 0]} name="Active" />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>
      </div>

      {/* Category & Department Breakdown */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <div className="card-surface p-5">
          <h3 className="text-xs font-bold uppercase tracking-wider text-slate-600 dark:text-slate-300 mb-3">Incidents by Category</h3>
          <div className="h-60">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={data.byCategory.slice(0, 7)} layout="vertical" margin={{ left: 30 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                <XAxis type="number" tick={{ fontSize: 11 }} allowDecimals={false} />
                <YAxis type="category" dataKey="name" tick={{ fontSize: 10 }} width={115} />
                <Tooltip />
                <Bar dataKey="value" fill="#7C3AED" radius={[0, 4, 4, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="card-surface p-5">
          <h3 className="text-xs font-bold uppercase tracking-wider text-slate-600 dark:text-slate-300 mb-3">Incidents by Department</h3>
          <div className="space-y-3 text-xs pt-2">
            {data.byDepartment.map((d: any) => {
              const pct = k.incidents ? Math.round((d.value / k.incidents) * 100) : 0;
              return (
                <div key={d.name}>
                  <div className="flex justify-between mb-1"><span className="font-medium text-slate-700 dark:text-slate-200">{d.name}</span><span className="text-slate-500">{d.value} ({pct}%)</span></div>
                  <div className="h-2 rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden"><div className="h-full bg-blue-600 rounded-full" style={{ width: `${pct}%` }} /></div>
                </div>
              );
            })}
          </div>
        </div>
      </div>
    </div>
  );
}
