import { useEffect, useState } from 'react';
import {
  Search, Clock, ShieldCheck, Palette, Code2, FileSpreadsheet, Box,
  Database, Laptop, Monitor, Keyboard, Headphones, KeyRound, FolderLock,
  LockOpen, UserPlus, HardDriveDownload, Award, Receipt, Building2, Package,
} from 'lucide-react';
import { api } from '../api';
import { CatalogueItem } from '../types';

const ICONS: Record<string, any> = {
  Palette, Code2, FileSpreadsheet, Box, Database, Laptop, Monitor, Keyboard,
  Headphones, ShieldCheck, KeyRound, FolderLock, LockOpen, UserPlus,
  HardDriveDownload, Award, Receipt, Building2, Package,
};

const ICON_COLORS = [
  'bg-blue-50 text-blue-600 dark:bg-blue-950/60 dark:text-blue-300',
  'bg-emerald-50 text-emerald-600 dark:bg-emerald-950/60 dark:text-emerald-300',
  'bg-purple-50 text-purple-600 dark:bg-purple-950/60 dark:text-purple-300',
  'bg-amber-50 text-amber-600 dark:bg-amber-950/60 dark:text-amber-300',
  'bg-cyan-50 text-cyan-600 dark:bg-cyan-950/60 dark:text-cyan-300',
  'bg-rose-50 text-rose-600 dark:bg-rose-950/60 dark:text-rose-300',
];

interface Props {
  onSelectItem: (item: CatalogueItem) => void;
}

export function ServiceCataloguePage({ onSelectItem }: Props) {
  const [items, setItems] = useState<CatalogueItem[]>([]);
  const [category, setCategory] = useState('All Service Items');
  const [department, setDepartment] = useState('all');
  const [search, setSearch] = useState('');

  useEffect(() => {
    api<CatalogueItem[]>('/api/catalogue').then(setItems).catch(() => {});
  }, []);

  const categories = ['All Service Items', ...Array.from(new Set(items.map((i) => i.category)))];
  const filtered = items.filter((i) => {
    if (category !== 'All Service Items' && i.category !== category) return false;
    if (department !== 'all' && i.department_scope !== department) return false;
    if (search && !`${i.name} ${i.short_description} ${i.category}`.toLowerCase().includes(search.toLowerCase())) return false;
    return true;
  });

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold text-slate-900 dark:text-white">Service Catalogue</h1>
          <p className="text-xs text-slate-500">Organizes all IT, HR, Finance & Facilities services your organization provides.</p>
        </div>
        <div className="flex items-center gap-2">
          <select className="input-field py-1.5 text-xs w-36" value={department} onChange={(e) => setDepartment(e.target.value)}>
            <option value="all">All Depts</option>
            <option value="IT">IT</option>
            <option value="HR">HR</option>
            <option value="Finance">Finance</option>
            <option value="Facilities">Facilities</option>
          </select>
          <div className="relative w-56">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-2" />
            <input className="input-field pl-9 py-1.5 text-xs" placeholder="Search services..." value={search} onChange={(e) => setSearch(e.target.value)} />
          </div>
        </div>
      </div>

      {/* Split Category Sidebar + 3-Col Service Grid (Matching Screenshotref2.jpg!) */}
      <div className="grid grid-cols-1 lg:grid-cols-4 gap-5">
        <aside className="card-surface p-3 h-fit space-y-1">
          <p className="text-[10px] font-semibold uppercase tracking-wider text-slate-400 px-2.5 pb-1">Categories</p>
          {categories.map((cat) => {
            const count = cat === 'All Service Items' ? items.length : items.filter((i) => i.category === cat).length;
            const active = category === cat;
            return (
              <button
                key={cat}
                onClick={() => setCategory(cat)}
                className={`w-full flex items-center justify-between px-2.5 py-2 rounded-lg text-xs font-medium transition ${active ? 'bg-blue-50 text-blue-700 dark:bg-blue-950/60 dark:text-blue-300' : 'text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800'}`}
              >
                <span className="truncate">{cat}</span>
                <span className={`text-[10px] px-1.5 py-0.5 rounded-full ${active ? 'bg-blue-100 dark:bg-blue-900' : 'bg-slate-100 dark:bg-slate-800 text-slate-500'}`}>{count}</span>
              </button>
            );
          })}
        </aside>

        <div className="lg:col-span-3">
          <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-400 mb-3">
            {category} ({filtered.length})
          </p>
          <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-4">
            {filtered.map((item, idx) => {
              const Icon = ICONS[item.icon] || Package;
              const tone = ICON_COLORS[idx % ICON_COLORS.length];
              return (
                <div key={item.id} className="card-surface p-4 flex flex-col justify-between hover:border-blue-400 dark:hover:border-blue-500 hover:shadow-soft transition">
                  <div>
                    <div className="flex items-start justify-between gap-2 mb-3">
                      <div className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 ${tone}`}>
                        <Icon className="w-5 h-5" />
                      </div>
                      <span className="text-[10px] font-semibold px-2 py-0.5 rounded-full bg-slate-100 dark:bg-slate-800 text-slate-500 uppercase">
                        {item.department_scope}
                      </span>
                    </div>
                    <h3 className="text-sm font-semibold text-slate-900 dark:text-white leading-snug">{item.name}</h3>
                    <p className="text-xs text-slate-500 mt-1 line-clamp-2">{item.short_description}</p>
                  </div>
                  <div className="mt-4 pt-3 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2 text-[11px] text-slate-500">
                      <span className="font-semibold text-slate-700 dark:text-slate-200">{item.cost_label}</span>
                      <span className="inline-flex items-center gap-1"><Clock className="w-3 h-3" /> {item.sla_hours} Hrs</span>
                    </div>
                    <button onClick={() => onSelectItem(item)} className="text-xs font-semibold text-blue-600 hover:text-blue-700 hover:underline">
                      Request →
                    </button>
                  </div>
                  {(item.requires_manager_approval || item.requires_it_approval) ? (
                    <div className="mt-2 inline-flex items-center gap-1 text-[10px] font-medium text-purple-600 dark:text-purple-300">
                      <ShieldCheck className="w-3 h-3" /> Approval required
                    </div>
                  ) : null}
                </div>
              );
            })}
          </div>
          {filtered.length === 0 && <div className="card-surface p-10 text-center text-xs text-slate-400">No service items match your search.</div>}
        </div>
      </div>
    </div>
  );
}
