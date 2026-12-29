import { useEffect, useState } from 'react';
import { Server, Database, Globe, Shield, Monitor, ArrowRight } from 'lucide-react';
import { api } from '../api';
import { ConfigItem, CiRelationship } from '../types';
import { StatusPill } from '../components/StatusBadge';

export function CmdbPage() {
  const [items, setItems] = useState<ConfigItem[]>([]);
  const [rels, setRels] = useState<CiRelationship[]>([]);
  const [selectedId, setSelectedId] = useState<number | null>(null);

  useEffect(() => {
    api<{ items: ConfigItem[]; relationships: CiRelationship[] }>('/api/cmdb')
      .then((res) => { setItems(res.items); setRels(res.relationships); })
      .catch(() => {});
  }, []);

  const iconFor = (type: string) => {
    if (type === 'Application') return Globe;
    if (type === 'Database') return Database;
    if (type === 'Network') return Shield;
    if (type === 'Virtual Machine') return Monitor;
    return Server;
  };

  const lanes = ['Application', 'Server', 'Database', 'Network', 'Virtual Machine'];
  const selected = items.find((i) => i.id === selectedId) || null;
  const connectedRels = selectedId ? rels.filter((r) => r.source_ci_id === selectedId || r.target_ci_id === selectedId) : rels;

  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-xl font-bold text-slate-900 dark:text-white">CMDB — Configuration Management & Topology</h1>
        <p className="text-xs text-slate-500">Click any Configuration Item (CI) to highlight upstream & downstream dependency relationships.</p>
      </div>

      {/* Layered Architecture Dependency Map */}
      <div className="card-surface p-5 overflow-x-auto">
        <div className="grid grid-cols-1 md:grid-cols-5 gap-4 min-w-[760px]">
          {lanes.map((lane) => {
            const laneItems = items.filter((i) => i.ci_type === lane);
            const Icon = iconFor(lane);
            return (
              <div key={lane} className="space-y-2.5">
                <div className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-slate-400 pb-1 border-b border-slate-100 dark:border-slate-800">
                  <Icon className="w-3.5 h-3.5" /> {lane}s
                </div>
                {laneItems.map((ci) => {
                  const isSel = selectedId === ci.id;
                  const isConnected = selectedId && connectedRels.some((r) => r.source_ci_id === ci.id || r.target_ci_id === ci.id);
                  return (
                    <button
                      key={ci.id}
                      onClick={() => setSelectedId(isSel ? null : ci.id)}
                      className={`w-full text-left p-3 rounded-xl border transition ${
                        isSel
                          ? 'border-blue-500 bg-blue-50 dark:bg-blue-950/50 ring-2 ring-blue-500/20'
                          : isConnected
                          ? 'border-emerald-400 bg-emerald-50/60 dark:bg-emerald-950/30'
                          : selectedId
                          ? 'border-slate-200 dark:border-slate-800 opacity-45'
                          : 'border-slate-200 dark:border-slate-800 hover:border-blue-300 bg-white dark:bg-slate-900'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-1 mb-1">
                        <span className="font-mono text-[10px] font-bold text-slate-500">{ci.ci_code}</span>
                        <span className={`w-2 h-2 rounded-full ${ci.status === 'Operational' ? 'bg-emerald-500' : 'bg-amber-500'}`} />
                      </div>
                      <p className="text-xs font-semibold text-slate-900 dark:text-white leading-snug">{ci.name}</p>
                      <p className="text-[10px] text-slate-400 mt-1">{ci.criticality} · {ci.active_incidents || 0} open INC</p>
                    </button>
                  );
                })}
              </div>
            );
          })}
        </div>
      </div>

      {/* Relationship Matrix & Selected CI Detail */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
        <div className="lg:col-span-2 card-surface overflow-hidden">
          <div className="px-5 py-3 border-b border-slate-100 dark:border-slate-800 flex items-center justify-between">
            <h3 className="text-sm font-semibold">CI Dependency Relationships ({connectedRels.length})</h3>
            {selectedId && <button onClick={() => setSelectedId(null)} className="text-xs text-blue-600 hover:underline">Show All</button>}
          </div>
          <div className="divide-y divide-slate-100 dark:divide-slate-800 text-xs">
            {connectedRels.map((r) => (
              <div key={r.id} className="px-5 py-2.5 flex items-center justify-between gap-3">
                <div className="flex items-center gap-2 min-w-0">
                  <span className="font-semibold text-slate-800 dark:text-slate-100 truncate">{r.source_name}</span>
                  <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-slate-100 dark:bg-slate-800 text-[10px] font-medium text-slate-600 dark:text-slate-300 shrink-0">
                    {r.relationship_type} <ArrowRight className="w-2.5 h-2.5" />
                  </span>
                  <span className="font-semibold text-blue-600 dark:text-blue-400 truncate">{r.target_name}</span>
                </div>
                <span className="font-mono text-[10px] text-slate-400 shrink-0">{r.source_code} → {r.target_code}</span>
              </div>
            ))}
          </div>
        </div>

        <div className="card-surface p-5 space-y-3 text-xs">
          <h3 className="text-sm font-semibold">Configuration Item Inspector</h3>
          {selected ? (
            <div className="space-y-2.5">
              <div className="flex items-center justify-between">
                <span className="font-mono font-bold text-blue-600">{selected.ci_code}</span>
                <StatusPill status={selected.status} />
              </div>
              <p className="text-sm font-semibold text-slate-900 dark:text-white">{selected.name}</p>
              <p className="text-slate-500">{selected.description}</p>
              <div className="border-t border-slate-100 dark:border-slate-800 pt-2.5 space-y-1.5">
                <div className="flex justify-between"><span className="text-slate-500">Type</span><span className="font-medium">{selected.ci_type}</span></div>
                <div className="flex justify-between"><span className="text-slate-500">Environment</span><span className="font-medium">{selected.environment}</span></div>
                <div className="flex justify-between"><span className="text-slate-500">Criticality</span><span className="font-medium">{selected.criticality}</span></div>
                <div className="flex justify-between"><span className="text-slate-500">IP / Host</span><span className="font-mono">{selected.ip_address || '—'}</span></div>
                <div className="flex justify-between"><span className="text-slate-500">Owner Group</span><span className="font-medium">{selected.owner_group_name || '—'}</span></div>
                <div className="flex justify-between"><span className="text-slate-500">Active Incidents</span><span className="font-semibold text-rose-600">{selected.active_incidents || 0}</span></div>
                <div className="flex justify-between"><span className="text-slate-500">Active Changes</span><span className="font-semibold text-cyan-600">{selected.active_changes || 0}</span></div>
              </div>
            </div>
          ) : (
            <p className="text-slate-400 py-8 text-center">Select any CI card in the topology map above to inspect metadata, owner group & impact.</p>
          )}
        </div>
      </div>
    </div>
  );
}
