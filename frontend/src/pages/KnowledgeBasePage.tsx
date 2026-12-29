import React, { useEffect, useState } from 'react';
import { Search, Plus, ThumbsUp, ThumbsDown, Eye, X, BookOpen, History } from 'lucide-react';
import { api, isStaffRole } from '../api';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { KbArticle } from '../types';
import { StatusPill } from '../components/StatusBadge';

interface Props {
  initialArticleId?: number | null;
  onClearInitial?: () => void;
}

export function KnowledgeBasePage({ initialArticleId, onClearInitial }: Props) {
  const { user } = useAuth();
  const toast = useToast();
  const staff = isStaffRole(user?.role_code);

  const [articles, setArticles] = useState<KbArticle[]>([]);
  const [category, setCategory] = useState('all');
  const [search, setSearch] = useState('');
  const [reading, setReading] = useState<KbArticle | null>(null);
  const [showCreate, setShowCreate] = useState(false);
  const [form, setForm] = useState({ title: '', category: 'VPN Troubleshooting', tags: '', summary: '', content: '' });

  const load = () => api<KbArticle[]>('/api/kb').then(setArticles).catch(() => {});
  useEffect(() => { load(); }, []);

  const openArticle = async (id: number) => {
    const full = await api<KbArticle>(`/api/kb/${id}`);
    setReading(full);
    load();
  };

  useEffect(() => {
    if (initialArticleId) {
      openArticle(initialArticleId);
      onClearInitial?.();
    }
  }, [initialArticleId]);

  const vote = async (helpful: boolean) => {
    if (!reading) return;
    const res = await api(`/api/kb/${reading.id}/vote`, { method: 'POST', body: JSON.stringify({ helpful }) });
    setReading({ ...reading, ...res });
    toast.push(helpful ? 'Marked article as helpful!' : 'Thanks for the feedback — IT will review it.');
  };

  const create = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await api('/api/kb', { method: 'POST', body: JSON.stringify(form) });
      toast.push('Knowledge article saved');
      setShowCreate(false);
      setForm({ title: '', category: 'VPN Troubleshooting', tags: '', summary: '', content: '' });
      load();
    } catch (err: any) {
      toast.push(err.message, 'error');
    }
  };

  const categories = Array.from(new Set(articles.map((a) => a.category)));
  const filtered = articles.filter((a) => {
    if (category !== 'all' && a.category !== category) return false;
    if (search && !`${a.number} ${a.title} ${a.tags} ${a.summary} ${a.category}`.toLowerCase().includes(search.toLowerCase())) return false;
    return true;
  });

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold text-slate-900 dark:text-white">Knowledge Base</h1>
          <p className="text-xs text-slate-500">Search self-service guides, troubleshooting playbooks & approved IT standards.</p>
        </div>
        {staff && (
          <button onClick={() => setShowCreate(true)} className="btn-primary text-xs"><Plus className="w-4 h-4" /> New Article</button>
        )}
      </div>

      <div className="flex flex-wrap items-center gap-2">
        <div className="relative flex-1 min-w-[220px] max-w-md">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
          <input className="input-field pl-9 py-2 text-xs" placeholder="Search articles, tags, error codes..." value={search} onChange={(e) => setSearch(e.target.value)} />
        </div>
        <select className="input-field py-2 text-xs w-52" value={category} onChange={(e) => setCategory(e.target.value)}>
          <option value="all">All Categories</option>
          {categories.map((c) => <option key={c}>{c}</option>)}
        </select>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
        {filtered.map((a) => (
          <button key={a.id} onClick={() => openArticle(a.id)} className="card-surface p-5 text-left hover:border-blue-400 hover:shadow-soft transition flex flex-col justify-between">
            <div>
              <div className="flex items-center justify-between gap-2 mb-2">
                <span className="font-mono text-[11px] font-semibold text-purple-600">{a.number}</span>
                <StatusPill status={a.status} />
              </div>
              <h3 className="text-sm font-semibold text-slate-900 dark:text-white leading-snug">{a.title}</h3>
              <p className="text-xs text-slate-500 mt-1.5 line-clamp-2">{a.summary || a.content}</p>
            </div>
            <div className="mt-4 pt-3 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between text-[11px] text-slate-400">
              <span>{a.category}</span>
              <span className="inline-flex items-center gap-2">
                <span className="inline-flex items-center gap-1"><Eye className="w-3 h-3" /> {a.views}</span>
                <span className="inline-flex items-center gap-1 text-emerald-600"><ThumbsUp className="w-3 h-3" /> {a.helpful_count}</span>
              </span>
            </div>
          </button>
        ))}
      </div>

      {/* Article Reader Modal */}
      {reading && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4 overflow-y-auto" onClick={() => setReading(null)}>
          <div className="w-full max-w-2xl bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-soft p-6 space-y-4 my-8 max-h-[85vh] overflow-y-auto" onClick={(e) => e.stopPropagation()}>
            <div className="flex items-start justify-between gap-4 border-b border-slate-100 dark:border-slate-800 pb-3">
              <div>
                <div className="flex items-center gap-2 mb-1">
                  <span className="font-mono text-xs font-bold text-purple-600">{reading.number}</span>
                  <span className="text-xs text-slate-500">{reading.category} · v{reading.version}</span>
                </div>
                <h2 className="text-lg font-bold text-slate-900 dark:text-white">{reading.title}</h2>
                <p className="text-[11px] text-slate-400 mt-0.5">Author: {reading.author_name} · {reading.views} views</p>
              </div>
              <button onClick={() => setReading(null)} className="p-1 text-slate-400 hover:text-slate-600"><X className="w-5 h-5" /></button>
            </div>

            <div className="text-sm text-slate-700 dark:text-slate-200 whitespace-pre-wrap leading-relaxed bg-slate-50 dark:bg-slate-800/40 rounded-xl p-4">
              {reading.content}
            </div>

            {reading.tags && (
              <div className="flex flex-wrap gap-1.5">
                {reading.tags.split(',').map((t) => t.trim()).filter(Boolean).map((tag) => (
                  <span key={tag} className="text-[10px] font-medium px-2 py-0.5 rounded-full bg-slate-100 dark:bg-slate-800 text-slate-500">#{tag}</span>
                ))}
              </div>
            )}

            <div className="flex flex-wrap items-center justify-between gap-3 pt-3 border-t border-slate-100 dark:border-slate-800">
              <div className="flex items-center gap-2 text-xs">
                <span className="text-slate-500">Was this article helpful?</span>
                <button onClick={() => vote(true)} className="btn-secondary py-1 px-2.5 text-xs text-emerald-600"><ThumbsUp className="w-3.5 h-3.5" /> Yes ({reading.helpful_count})</button>
                <button onClick={() => vote(false)} className="btn-secondary py-1 px-2.5 text-xs text-rose-600"><ThumbsDown className="w-3.5 h-3.5" /> No ({reading.not_helpful_count})</button>
              </div>
              {reading.versions && reading.versions.length > 0 && (
                <span className="inline-flex items-center gap-1 text-[11px] text-slate-400"><History className="w-3 h-3" /> {reading.versions.length} version(s)</span>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Create Article Modal */}
      {showCreate && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4">
          <form onSubmit={create} className="w-full max-w-xl bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-soft p-6 space-y-4">
            <div className="flex items-center justify-between"><h2 className="text-base font-semibold flex items-center gap-2"><BookOpen className="w-4 h-4 text-purple-600" /> Author Knowledge Article</h2><button type="button" onClick={() => setShowCreate(false)}><X className="w-4 h-4 text-slate-400" /></button></div>
            <div><label className="label-text">Title *</label><input className="input-field" value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} required /></div>
            <div className="grid grid-cols-2 gap-3">
              <div><label className="label-text">Category</label><select className="input-field" value={form.category} onChange={(e) => setForm({ ...form, category: e.target.value })}>{['Windows Troubleshooting', 'Microsoft Office', 'Outlook Configuration', 'VPN Troubleshooting', 'Network Connectivity', 'Software Installation', 'Password Management', 'Hardware Troubleshooting', 'Security Guidelines', 'Application Support'].map((c) => <option key={c}>{c}</option>)}</select></div>
              <div><label className="label-text">Tags (comma-separated)</label><input className="input-field" placeholder="vpn,macos,tls" value={form.tags} onChange={(e) => setForm({ ...form, tags: e.target.value })} /></div>
            </div>
            <div><label className="label-text">Summary</label><input className="input-field" value={form.summary} onChange={(e) => setForm({ ...form, summary: e.target.value })} /></div>
            <div><label className="label-text">Article Content *</label><textarea className="input-field min-h-[140px]" value={form.content} onChange={(e) => setForm({ ...form, content: e.target.value })} required /></div>
            <div className="flex justify-end gap-2">
              <button type="button" onClick={() => setShowCreate(false)} className="btn-secondary">Cancel</button>
              <button type="submit" className="btn-primary">Save Article</button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
