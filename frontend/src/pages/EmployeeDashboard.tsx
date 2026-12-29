import React, { useEffect, useState } from 'react';
import {
  Sparkles, Send, AlertTriangle, ClipboardCheck, ShoppingBag,
  Download, Laptop, KeyRound, LockOpen, MessageSquare, BookOpen,
  ArrowRight, Clock, CheckCircle2, Ticket, PauseCircle, ShieldCheck,
} from 'lucide-react';
import { api, timeAgo } from '../api';
import { useAuth } from '../context/AuthContext';
import { PriorityBadge, SlaBadge, StatusPill } from '../components/StatusBadge';
import { PageId } from '../components/Layout';

interface Props {
  onNavigate: (p: PageId) => void;
  onOpenIncident: (id: number) => void;
  onOpenRequest: (id: number) => void;
  onCreateIncident: (initialText?: string) => void;
  onQuickRequest: (type: 'software' | 'hardware' | 'access' | 'general') => void;
  onOpenKb: (id: number) => void;
  refreshKey: number;
}

export function EmployeeDashboard({
  onNavigate, onOpenIncident, onOpenRequest, onCreateIncident,
  onQuickRequest, onOpenKb, refreshKey,
}: Props) {
  const { user } = useAuth();
  const [data, setData] = useState<any>(null);
  const [assistQuery, setAssistQuery] = useState('');
  const [assistResult, setAssistResult] = useState<any>(null);

  useEffect(() => {
    api('/api/dashboard/employee').then(setData).catch(() => {});
  }, [refreshKey]);

  const handleAssist = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!assistQuery.trim()) return;
    const res = await api('/api/ai/triage', { method: 'POST', body: JSON.stringify({ text: assistQuery }) });
    setAssistResult({ ...res, query: assistQuery });
  };

  const stats = data?.stats || { openTickets: 0, awaitingResponse: 0, inProgress: 0, resolvedTickets: 0, pendingApprovals: 0, myAssetsCount: 0 };

  return (
    <div className="space-y-6">
      {/* ServiceNow Employee Center Inspired Hero */}
      <section className="hero-portal-gradient rounded-2xl border border-emerald-200/70 dark:border-emerald-900/60 px-6 py-9 sm:py-11 text-center shadow-card">
        <p className="text-xs font-medium text-emerald-800 dark:text-emerald-200 mb-1.5">
          Welcome back, {user?.name?.split(' ')[0]} · {user?.department_name || 'Enterprise'} · {user?.location_name || 'Global'}
        </p>
        <h1 className="text-2xl sm:text-3xl font-bold text-slate-900 dark:text-white tracking-tight">
          How can IT help you today?
        </h1>

        <form onSubmit={handleAssist} className="max-w-2xl mx-auto mt-5 flex items-center gap-2 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-xl p-1.5 shadow-soft">
          <div className="flex items-center justify-center pl-2.5 text-blue-600">
            <Sparkles className="w-4 h-4" />
          </div>
          <input
            className="flex-1 bg-transparent text-sm py-2 px-1 outline-none text-slate-800 dark:text-slate-100 placeholder:text-slate-400"
            placeholder="Ask NexusDesk Assist for help, troubleshooting, or search services..."
            value={assistQuery}
            onChange={(e) => setAssistQuery(e.target.value)}
          />
          <button type="submit" className="btn-primary py-2 px-3.5 text-xs rounded-lg">
            <Send className="w-3.5 h-3.5" /> Ask Assist
          </button>
        </form>
        <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-2">
          AI-powered triage suggests categories, priority & instant Knowledge Base fixes before you open a ticket.
        </p>

        {assistResult && (
          <div className="max-w-2xl mx-auto mt-4 text-left rounded-xl bg-white/95 dark:bg-slate-900/95 border border-blue-200 dark:border-blue-800 p-4 shadow-card space-y-2.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2 text-xs font-semibold text-blue-700 dark:text-blue-300">
                <Sparkles className="w-4 h-4" />
                Suggested: {assistResult.category} · <PriorityBadge priority={assistResult.priority} />
              </div>
              <button onClick={() => setAssistResult(null)} className="text-[11px] text-slate-400 hover:text-slate-600">Dismiss</button>
            </div>
            <p className="text-xs text-slate-700 dark:text-slate-200">{assistResult.suggested_resolution}</p>
            <div className="flex flex-wrap items-center gap-2 pt-1">
              {assistResult.kb_suggestions?.slice(0, 2).map((k: any) => (
                <button key={k.id} onClick={() => onOpenKb(k.id)} className="inline-flex items-center gap-1.5 text-[11px] font-medium px-2.5 py-1 rounded-lg bg-emerald-50 dark:bg-emerald-950/50 text-emerald-700 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800">
                  <BookOpen className="w-3 h-3" /> {k.number}: {k.title}
                </button>
              ))}
              <button onClick={() => onCreateIncident(assistResult.query)} className="inline-flex items-center gap-1.5 text-[11px] font-semibold px-2.5 py-1 rounded-lg bg-blue-600 text-white hover:bg-blue-700">
                Open IT Ticket <ArrowRight className="w-3 h-3" />
              </button>
            </div>
          </div>
        )}
      </section>

      {/* Quick Resources Cards (Matching Screenshotref2.jpg!) */}
      <section className="space-y-3">
        <div className="flex items-center justify-between">
          <h2 className="text-base font-semibold text-slate-900 dark:text-white">Quick Resources</h2>
          <div className="hidden md:flex items-center gap-1.5">
            <button onClick={() => onQuickRequest('software')} className="btn-secondary py-1.5 px-2.5 text-xs"><Download className="w-3.5 h-3.5 text-blue-600" /> Software</button>
            <button onClick={() => onQuickRequest('hardware')} className="btn-secondary py-1.5 px-2.5 text-xs"><Laptop className="w-3.5 h-3.5 text-emerald-600" /> Hardware</button>
            <button onClick={() => onQuickRequest('access')} className="btn-secondary py-1.5 px-2.5 text-xs"><KeyRound className="w-3.5 h-3.5 text-purple-600" /> Access</button>
            <button onClick={() => onQuickRequest('general')} className="btn-secondary py-1.5 px-2.5 text-xs"><LockOpen className="w-3.5 h-3.5 text-amber-600" /> Password Reset</button>
            <button onClick={() => onNavigate('live-chat')} className="btn-secondary py-1.5 px-2.5 text-xs"><MessageSquare className="w-3.5 h-3.5 text-cyan-600" /> Contact Desk</button>
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          <button onClick={() => onCreateIncident()} className="card-surface p-5 text-left hover:border-blue-400 dark:hover:border-blue-500 hover:shadow-soft transition group flex items-start gap-4">
            <div className="w-11 h-11 rounded-xl bg-amber-50 dark:bg-amber-950/50 text-amber-600 flex items-center justify-center shrink-0">
              <AlertTriangle className="w-5 h-5" />
            </div>
            <div>
              <h3 className="text-sm font-semibold text-slate-900 dark:text-white group-hover:text-blue-600 transition">Open IT Ticket</h3>
              <p className="text-xs text-slate-500 mt-1">Tell the IT team something's broken or not working right—like a crashed app, VPN drop, or hardware issue.</p>
            </div>
          </button>
          <button onClick={() => onNavigate('my-tickets')} className="card-surface p-5 text-left hover:border-blue-400 dark:hover:border-blue-500 hover:shadow-soft transition group flex items-start gap-4">
            <div className="w-11 h-11 rounded-xl bg-rose-50 dark:bg-rose-950/50 text-rose-600 flex items-center justify-center shrink-0">
              <ClipboardCheck className="w-5 h-5" />
            </div>
            <div>
              <h3 className="text-sm font-semibold text-slate-900 dark:text-white group-hover:text-blue-600 transition">Check Status</h3>
              <p className="text-xs text-slate-500 mt-1">Check what's happening with your IT requests—whether they're being worked on, resolved, or waiting on you.</p>
            </div>
          </button>
          <button onClick={() => onNavigate('catalogue')} className="card-surface p-5 text-left hover:border-blue-400 dark:hover:border-blue-500 hover:shadow-soft transition group flex items-start gap-4">
            <div className="w-11 h-11 rounded-xl bg-emerald-50 dark:bg-emerald-950/50 text-emerald-600 flex items-center justify-center shrink-0">
              <ShoppingBag className="w-5 h-5" />
            </div>
            <div>
              <h3 className="text-sm font-semibold text-slate-900 dark:text-white group-hover:text-blue-600 transition">Browse Catalogs</h3>
              <p className="text-xs text-slate-500 mt-1">Explore all software, hardware, access, HR, and finance services available to order from the catalog.</p>
            </div>
          </button>
        </div>
      </section>

      {/* KPI Row */}
      <section className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3.5">
        {[
          { label: 'Open Tickets', val: stats.openTickets, icon: Ticket, tone: 'text-blue-600 bg-blue-50 dark:bg-blue-950/50' },
          { label: 'Awaiting Response', val: stats.awaitingResponse, icon: PauseCircle, tone: 'text-amber-600 bg-amber-50 dark:bg-amber-950/50' },
          { label: 'In Progress', val: stats.inProgress, icon: Clock, tone: 'text-indigo-600 bg-indigo-50 dark:bg-indigo-950/50' },
          { label: 'Resolved', val: stats.resolvedTickets, icon: CheckCircle2, tone: 'text-emerald-600 bg-emerald-50 dark:bg-emerald-950/50' },
          { label: 'Pending Approvals', val: stats.pendingApprovals, icon: ShieldCheck, tone: 'text-purple-600 bg-purple-50 dark:bg-purple-950/50' },
        ].map((kpi) => {
          const Icon = kpi.icon;
          return (
            <div key={kpi.label} className="card-surface p-4 flex items-center justify-between gap-2">
              <div>
                <p className="text-xs text-slate-500">{kpi.label}</p>
                <p className="text-2xl font-bold text-slate-900 dark:text-white mt-0.5">{kpi.val}</p>
              </div>
              <div className={`w-9 h-9 rounded-lg flex items-center justify-center shrink-0 ${kpi.tone}`}>
                <Icon className="w-4 h-4" />
              </div>
            </div>
          );
        })}
      </section>

      {/* Tickets + Assets/KB Split */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
        {/* Recently updated tickets */}
        <div className="lg:col-span-2 card-surface overflow-hidden">
          <div className="px-5 py-3.5 border-b border-slate-100 dark:border-slate-800 flex items-center justify-between">
            <h3 className="text-sm font-semibold text-slate-900 dark:text-white">Recently Updated Incidents</h3>
            <button onClick={() => onNavigate('my-tickets')} className="text-xs font-medium text-blue-600 hover:underline">View all →</button>
          </div>
          <div className="divide-y divide-slate-100 dark:divide-slate-800">
            {(data?.recentIncidents || []).length === 0 && (
              <p className="text-xs text-slate-400 text-center py-8">No incidents logged yet. Click “Open IT Ticket” to report an issue.</p>
            )}
            {(data?.recentIncidents || []).map((inc: any) => (
              <button key={inc.id} onClick={() => onOpenIncident(inc.id)} className="w-full px-5 py-3.5 hover:bg-slate-50 dark:hover:bg-slate-800/50 transition text-left flex flex-wrap items-center justify-between gap-3">
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-2 mb-0.5">
                    <span className="font-mono text-xs font-semibold text-blue-600">{inc.number}</span>
                    <span className="text-[11px] text-slate-400">{inc.category} · {timeAgo(inc.updated_at)}</span>
                  </div>
                  <p className="text-sm font-medium text-slate-800 dark:text-slate-100 truncate">{inc.short_description}</p>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  <PriorityBadge priority={inc.priority} />
                  <StatusPill status={inc.status} />
                  <SlaBadge dueIso={inc.sla_resolution_due} status={inc.status} paused={inc.sla_paused} />
                </div>
              </button>
            ))}
          </div>

          <div className="px-5 py-3 border-t border-slate-100 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-800/30 flex items-center justify-between">
            <h4 className="text-xs font-semibold uppercase tracking-wide text-slate-500">My Service Requests</h4>
          </div>
          <div className="divide-y divide-slate-100 dark:divide-slate-800">
            {(data?.myRequests || []).map((r: any) => (
              <button key={r.id} onClick={() => onOpenRequest(r.id)} className="w-full px-5 py-3 hover:bg-slate-50 dark:hover:bg-slate-800/50 transition text-left flex items-center justify-between gap-3">
                <div className="min-w-0">
                  <span className="font-mono text-xs font-semibold text-emerald-600 mr-2">{r.number}</span>
                  <span className="text-sm text-slate-700 dark:text-slate-200 truncate">{r.title}</span>
                </div>
                <StatusPill status={r.status} />
              </button>
            ))}
          </div>
        </div>

        {/* Right column: Assigned Assets + Recommended KB */}
        <div className="space-y-5">
          <div className="card-surface p-5 space-y-3">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-semibold text-slate-900 dark:text-white flex items-center gap-2">
                <Laptop className="w-4 h-4 text-slate-500" /> My Assigned Assets
              </h3>
              <span className="text-[11px] text-slate-400">{data?.myAssets?.length || 0}</span>
            </div>
            <div className="space-y-2">
              {(data?.myAssets || []).map((a: any) => (
                <div key={a.id} className="p-2.5 rounded-lg bg-slate-50 dark:bg-slate-800/50 border border-slate-100 dark:border-slate-800 text-xs">
                  <div className="flex items-center justify-between">
                    <span className="font-semibold text-slate-800 dark:text-slate-100">{a.name}</span>
                    <StatusPill status={a.status} />
                  </div>
                  <p className="text-slate-500 mt-0.5 font-mono text-[11px]">{a.asset_tag} · {a.operating_system || a.asset_type}</p>
                </div>
              ))}
              {(!data?.myAssets || data.myAssets.length === 0) && <p className="text-xs text-slate-400">No IT assets assigned to your profile.</p>}
            </div>
          </div>

          <div className="card-surface p-5 space-y-3">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-semibold text-slate-900 dark:text-white flex items-center gap-2">
                <BookOpen className="w-4 h-4 text-blue-500" /> Recommended Guides
              </h3>
              <button onClick={() => onNavigate('kb')} className="text-xs text-blue-600 hover:underline">All KB</button>
            </div>
            <div className="space-y-2">
              {(data?.recommendedKb || []).map((k: any) => (
                <button key={k.id} onClick={() => onOpenKb(k.id)} className="w-full text-left p-2.5 rounded-lg border border-slate-100 dark:border-slate-800 hover:border-blue-300 dark:hover:border-blue-700 hover:bg-blue-50/30 dark:hover:bg-blue-950/20 transition">
                  <p className="text-xs font-semibold text-slate-800 dark:text-slate-100 line-clamp-1">{k.title}</p>
                  <p className="text-[11px] text-slate-500 mt-0.5">{k.category} · {k.views} views</p>
                </button>
              ))}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
