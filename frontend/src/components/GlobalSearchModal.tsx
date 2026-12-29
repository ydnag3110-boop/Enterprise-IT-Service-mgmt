import React, { useEffect, useState } from 'react';
import { Search, X, AlertCircle, Package, BookOpen, Server, GitPullRequest, Bug, User } from 'lucide-react';
import { api } from '../api';
import { PriorityBadge, StatusPill } from './StatusBadge';

interface Props {
  open: boolean;
  onClose: () => void;
  onSelect: (type: string, item: any) => void;
}

export function GlobalSearchModal({ open, onClose, onSelect }: Props) {
  const [query, setQuery] = useState('');
  const [results, setResults] = useState<any>(null);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    if (!open) { setQuery(''); setResults(null); return; }
  }, [open]);

  useEffect(() => {
    if (!open || query.trim().length < 2) { setResults(null); return; }
    const t = setTimeout(async () => {
      setLoading(true);
      try {
        setResults(await api(`/api/search?q=${encodeURIComponent(query.trim())}`));
      } finally {
        setLoading(false);
      }
    }, 200);
    return () => clearTimeout(t);
  }, [query, open]);

  if (!open) return null;

  const totalHits = results
    ? results.incidents.length + results.requests.length + results.problems.length + results.changes.length + results.assets.length + results.kb.length + results.users.length
    : 0;

  return (
    <div className="fixed inset-0 z-[70] flex items-start justify-center pt-[10vh] bg-slate-900/50 backdrop-blur-xs p-4" onClick={onClose}>
      <div className="w-full max-w-2xl bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-soft overflow-hidden" onClick={(e) => e.stopPropagation()}>
        <div className="flex items-center gap-3 px-4 py-3 border-b border-slate-200 dark:border-slate-800">
          <Search className="w-5 h-5 text-slate-400" />
          <input
            autoFocus
            className="flex-1 bg-transparent text-sm outline-none text-slate-800 dark:text-slate-100 placeholder:text-slate-400"
            placeholder="Search INC, REQ, PRB, CHG, AST, KB articles, or employees..."
            value={query}
            onChange={(e) => setQuery(e.target.value)}
          />
          <button onClick={onClose} className="p-1 text-slate-400 hover:text-slate-600"><X className="w-4 h-4" /></button>
        </div>

        <div className="max-h-[60vh] overflow-y-auto p-3 space-y-3">
          {!query && <p className="text-center text-xs text-slate-400 py-8">Type at least 2 characters (e.g., <span className="font-mono">VPN</span>, <span className="font-mono">INC000101</span>, <span className="font-mono">Adobe</span>, <span className="font-mono">AST000101</span>)</p>}
          {loading && <p className="text-center text-xs text-slate-400 py-6">Searching across all ITSM modules...</p>}
          {results && totalHits === 0 && !loading && <p className="text-center text-xs text-slate-400 py-8">No matching records found for “{query}”.</p>}

          {results?.incidents?.length > 0 && (
            <div>
              <p className="px-2 pb-1 text-[11px] font-semibold uppercase text-slate-400 flex items-center gap-1.5"><AlertCircle className="w-3.5 h-3.5" /> Incidents</p>
              {results.incidents.map((i: any) => (
                <button key={i.id} onClick={() => { onSelect('incident', i); onClose(); }} className="w-full flex items-center justify-between gap-2 px-3 py-2 rounded-lg hover:bg-slate-50 dark:hover:bg-slate-800 text-left">
                  <div className="min-w-0"><span className="text-xs font-mono font-semibold text-blue-600 mr-2">{i.number}</span><span className="text-sm text-slate-700 dark:text-slate-200 truncate">{i.short_description}</span></div>
                  <div className="flex items-center gap-2 shrink-0"><PriorityBadge priority={i.priority} /><StatusPill status={i.status} /></div>
                </button>
              ))}
            </div>
          )}

          {results?.requests?.length > 0 && (
            <div>
              <p className="px-2 pb-1 text-[11px] font-semibold uppercase text-slate-400 flex items-center gap-1.5"><Package className="w-3.5 h-3.5" /> Service Requests</p>
              {results.requests.map((r: any) => (
                <button key={r.id} onClick={() => { onSelect('request', r); onClose(); }} className="w-full flex items-center justify-between gap-2 px-3 py-2 rounded-lg hover:bg-slate-50 dark:hover:bg-slate-800 text-left">
                  <div className="min-w-0"><span className="text-xs font-mono font-semibold text-emerald-600 mr-2">{r.number}</span><span className="text-sm text-slate-700 dark:text-slate-200 truncate">{r.title}</span></div>
                  <StatusPill status={r.status} />
                </button>
              ))}
            </div>
          )}

          {results?.kb?.length > 0 && (
            <div>
              <p className="px-2 pb-1 text-[11px] font-semibold uppercase text-slate-400 flex items-center gap-1.5"><BookOpen className="w-3.5 h-3.5" /> Knowledge Base</p>
              {results.kb.map((k: any) => (
                <button key={k.id} onClick={() => { onSelect('kb', k); onClose(); }} className="w-full flex items-center justify-between gap-2 px-3 py-2 rounded-lg hover:bg-slate-50 dark:hover:bg-slate-800 text-left">
                  <div className="min-w-0"><span className="text-xs font-mono font-semibold text-purple-600 mr-2">{k.number}</span><span className="text-sm text-slate-700 dark:text-slate-200 truncate">{k.title}</span></div>
                  <span className="text-[11px] text-slate-400 shrink-0">{k.category}</span>
                </button>
              ))}
            </div>
          )}

          {results?.problems?.length > 0 && (
            <div>
              <p className="px-2 pb-1 text-[11px] font-semibold uppercase text-slate-400 flex items-center gap-1.5"><Bug className="w-3.5 h-3.5" /> Problems</p>
              {results.problems.map((p: any) => (
                <button key={p.id} onClick={() => { onSelect('problem', p); onClose(); }} className="w-full flex items-center justify-between gap-2 px-3 py-2 rounded-lg hover:bg-slate-50 dark:hover:bg-slate-800 text-left">
                  <div className="min-w-0"><span className="text-xs font-mono font-semibold text-amber-600 mr-2">{p.number}</span><span className="text-sm">{p.title}</span></div>
                  <StatusPill status={p.status} />
                </button>
              ))}
            </div>
          )}

          {results?.changes?.length > 0 && (
            <div>
              <p className="px-2 pb-1 text-[11px] font-semibold uppercase text-slate-400 flex items-center gap-1.5"><GitPullRequest className="w-3.5 h-3.5" /> Changes</p>
              {results.changes.map((c: any) => (
                <button key={c.id} onClick={() => { onSelect('change', c); onClose(); }} className="w-full flex items-center justify-between gap-2 px-3 py-2 rounded-lg hover:bg-slate-50 dark:hover:bg-slate-800 text-left">
                  <div className="min-w-0"><span className="text-xs font-mono font-semibold text-cyan-600 mr-2">{c.number}</span><span className="text-sm">{c.title}</span></div>
                  <StatusPill status={c.status} />
                </button>
              ))}
            </div>
          )}

          {results?.assets?.length > 0 && (
            <div>
              <p className="px-2 pb-1 text-[11px] font-semibold uppercase text-slate-400 flex items-center gap-1.5"><Server className="w-3.5 h-3.5" /> Assets</p>
              {results.assets.map((a: any) => (
                <button key={a.id} onClick={() => { onSelect('asset', a); onClose(); }} className="w-full flex items-center justify-between gap-2 px-3 py-2 rounded-lg hover:bg-slate-50 dark:hover:bg-slate-800 text-left">
                  <div className="min-w-0"><span className="text-xs font-mono font-semibold text-slate-600 dark:text-slate-300 mr-2">{a.asset_tag}</span><span className="text-sm">{a.name}</span></div>
                  <StatusPill status={a.status} />
                </button>
              ))}
            </div>
          )}

          {results?.users?.length > 0 && (
            <div>
              <p className="px-2 pb-1 text-[11px] font-semibold uppercase text-slate-400 flex items-center gap-1.5"><User className="w-3.5 h-3.5" /> Users</p>
              {results.users.map((u: any) => (
                <button key={u.id} onClick={() => { onSelect('user', u); onClose(); }} className="w-full flex items-center justify-between px-3 py-2 rounded-lg hover:bg-slate-50 dark:hover:bg-slate-800 text-left text-sm">
                  <span>{u.name} <span className="text-xs text-slate-400">({u.email})</span></span>
                  <span className="text-xs text-slate-400">{u.employee_id}</span>
                </button>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
