import React, { useEffect, useState } from 'react';
import { X, Sparkles, AlertTriangle, BookOpen, UploadCloud, Loader2 } from 'lucide-react';
import { api, uploadAttachment } from '../api';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { PriorityBadge } from './StatusBadge';

interface Props {
  open: boolean;
  onClose: () => void;
  onCreated: (inc: any) => void;
  initialQuery?: string;
}

function calcPriority(impact: string, urgency: string) {
  if (impact === 'High' && urgency === 'High') return 'P1';
  if ((impact === 'High' && urgency === 'Medium') || (impact === 'Medium' && urgency === 'High')) return 'P2';
  if (impact === 'Low' && urgency === 'Low') return 'P4';
  if ((impact === 'Medium' && urgency === 'Low') || (impact === 'Low' && urgency === 'Medium')) return 'P4';
  return 'P3';
}

export function CreateIncidentModal({ open, onClose, onCreated, initialQuery = '' }: Props) {
  const { user, meta } = useAuth();
  const toast = useToast();
  const [shortDescription, setShortDescription] = useState(initialQuery);
  const [description, setDescription] = useState('');
  const [category, setCategory] = useState('');
  const [subcategory, setSubcategory] = useState('');
  const [affectedService, setAffectedService] = useState('');
  const [impact, setImpact] = useState('Medium');
  const [urgency, setUrgency] = useState('Medium');
  const [affectedUsers, setAffectedUsers] = useState('Single User');
  const [businessImpact, setBusinessImpact] = useState('');
  const [contactInfo, setContactInfo] = useState(user?.email || '');
  const [files, setFiles] = useState<File[]>([]);
  const [submitting, setSubmitting] = useState(false);
  const [triage, setTriage] = useState<any>(null);

  useEffect(() => {
    if (open) {
      setShortDescription(initialQuery);
      setContactInfo(user?.email || '');
    }
  }, [open, initialQuery, user?.email]);

  useEffect(() => {
    if (!open || shortDescription.trim().length < 5) {
      setTriage(null);
      return;
    }
    const timer = setTimeout(async () => {
      try {
        const res = await api('/api/ai/triage', {
          method: 'POST',
          body: JSON.stringify({ text: `${shortDescription} ${description}`, category }),
        });
        setTriage(res);
      } catch {
        // ignore
      }
    }, 350);
    return () => clearTimeout(timer);
  }, [shortDescription, description, category, open]);

  if (!open) return null;

  const priority = calcPriority(impact, urgency);

  const applyAiSuggestion = () => {
    if (!triage) return;
    setCategory(triage.category);
    setImpact(triage.impact);
    setUrgency(triage.urgency);
    toast.push('Applied AI category and priority recommendation', 'info');
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!shortDescription.trim() || !description.trim()) {
      toast.push('Please enter a short description and detailed description.', 'error');
      return;
    }
    setSubmitting(true);
    try {
      const inc = await api('/api/incidents', {
        method: 'POST',
        body: JSON.stringify({
          short_description: shortDescription,
          description,
          category: category || triage?.category || 'Other IT Issues',
          subcategory,
          affected_service: affectedService,
          impact,
          urgency,
          affected_users: affectedUsers,
          business_impact: businessImpact,
          contact_info: contactInfo,
        }),
      });
      for (const f of files) {
        await uploadAttachment('incident', inc.id, f);
      }
      toast.push(`Incident ${inc.number} created & routed to ${inc.assigned_group_name || 'Service Desk'}`);
      onCreated(inc);
      setShortDescription('');
      setDescription('');
      setFiles([]);
      setTriage(null);
      onClose();
    } catch (err: any) {
      toast.push(err.message, 'error');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 backdrop-blur-xs p-4 overflow-y-auto">
      <div className="w-full max-w-3xl bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-soft my-8 overflow-hidden">
        <div className="flex items-center justify-between px-6 py-4 border-b border-slate-200 dark:border-slate-800">
          <div>
            <h2 className="text-lg font-semibold text-slate-900 dark:text-white">Report an IT Incident</h2>
            <p className="text-xs text-slate-500">Auto-numbered, SLA-tracked, and intelligently routed to the right support group.</p>
          </div>
          <button onClick={onClose} className="p-1.5 rounded-lg text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800">
            <X className="w-5 h-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-6 space-y-5 max-h-[80vh] overflow-y-auto">
          {/* Requester snapshot */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 rounded-xl bg-slate-50 dark:bg-slate-800/50 p-3 text-xs">
            <div><span className="text-slate-400 block">Requester</span><span className="font-medium text-slate-700 dark:text-slate-200">{user?.name} ({user?.employee_id})</span></div>
            <div><span className="text-slate-400 block">Department</span><span className="font-medium text-slate-700 dark:text-slate-200">{user?.department_name || 'IT'}</span></div>
            <div><span className="text-slate-400 block">Calculated Priority</span><div className="mt-0.5"><PriorityBadge priority={priority} /></div></div>
          </div>

          <div>
            <label className="label-text">Short Description *</label>
            <input
              className="input-field"
              placeholder="e.g., VPN disconnects every 30 minutes on macOS"
              value={shortDescription}
              onChange={(e) => setShortDescription(e.target.value)}
              required
            />
          </div>

          {triage && (
            <div className="rounded-xl border border-blue-200 dark:border-blue-800/70 bg-blue-50/70 dark:bg-blue-950/30 p-3.5 space-y-2">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2 text-xs font-medium text-blue-800 dark:text-blue-200">
                  <Sparkles className="w-4 h-4 text-blue-600" />
                  AI Triage ({Math.round(triage.confidence * 100)}% confidence): <span className="font-semibold">{triage.category}</span> · {triage.priority} → {triage.recommended_group?.name}
                </div>
                <button type="button" onClick={applyAiSuggestion} className="text-xs font-semibold text-blue-700 dark:text-blue-300 hover:underline">
                  Apply Suggestion
                </button>
              </div>
              <p className="text-xs text-blue-700/80 dark:text-blue-300/80">{triage.suggested_resolution}</p>
              {triage.duplicates?.length > 0 && (
                <div className="flex items-start gap-2 pt-2 border-t border-blue-200/70 dark:border-blue-800/60 text-xs text-amber-800 dark:text-amber-300">
                  <AlertTriangle className="w-3.5 h-3.5 mt-0.5 shrink-0" />
                  <div>
                    <span className="font-semibold">Potential duplicate incidents:</span>{' '}
                    {triage.duplicates.map((d: any) => `${d.number} (${d.short_description})`).join(' · ')}
                  </div>
                </div>
              )}
              {triage.kb_suggestions?.length > 0 && (
                <div className="flex items-start gap-2 pt-1 text-xs text-emerald-800 dark:text-emerald-300">
                  <BookOpen className="w-3.5 h-3.5 mt-0.5 shrink-0" />
                  <div>
                    <span className="font-semibold">Helpful KB guides:</span>{' '}
                    {triage.kb_suggestions.slice(0, 2).map((k: any) => `${k.number}: ${k.title}`).join(' · ')}
                  </div>
                </div>
              )}
            </div>
          )}

          <div>
            <label className="label-text">Detailed Description *</label>
            <textarea
              className="input-field min-h-[100px]"
              placeholder="Include error messages, steps to reproduce, when it started, and devices affected..."
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              required
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="label-text">Category</label>
              <select className="input-field" value={category} onChange={(e) => setCategory(e.target.value)}>
                <option value="">Auto-detect via AI Triage</option>
                {(meta?.categories || []).map((c) => <option key={c} value={c}>{c}</option>)}
              </select>
            </div>
            <div>
              <label className="label-text">Affected Application / Service</label>
              <input className="input-field" placeholder="e.g., GlobalProtect VPN, Outlook, ERP" value={affectedService} onChange={(e) => setAffectedService(e.target.value)} />
            </div>
            <div>
              <label className="label-text">Subcategory</label>
              <input className="input-field" placeholder="e.g., Connectivity, Timeout, Battery" value={subcategory} onChange={(e) => setSubcategory(e.target.value)} />
            </div>
            <div>
              <label className="label-text">Affected Users</label>
              <select className="input-field" value={affectedUsers} onChange={(e) => setAffectedUsers(e.target.value)}>
                <option>Single User</option>
                <option>Team</option>
                <option>Department</option>
                <option>Organization</option>
              </select>
            </div>
            <div>
              <label className="label-text">Impact</label>
              <select className="input-field" value={impact} onChange={(e) => setImpact(e.target.value)}>
                <option>Low</option>
                <option>Medium</option>
                <option>High</option>
              </select>
            </div>
            <div>
              <label className="label-text">Urgency</label>
              <select className="input-field" value={urgency} onChange={(e) => setUrgency(e.target.value)}>
                <option>Low</option>
                <option>Medium</option>
                <option>High</option>
              </select>
            </div>
            <div>
              <label className="label-text">Business Impact</label>
              <input className="input-field" placeholder="e.g., Blocking payroll close or client call" value={businessImpact} onChange={(e) => setBusinessImpact(e.target.value)} />
            </div>
            <div>
              <label className="label-text">Contact Information</label>
              <input className="input-field" value={contactInfo} onChange={(e) => setContactInfo(e.target.value)} />
            </div>
          </div>

          <div>
            <label className="label-text">Attachments (screenshots, logs, PDFs — max 10MB)</label>
            <label className="flex items-center justify-center gap-2 rounded-xl border-2 border-dashed border-slate-200 dark:border-slate-700 p-4 text-xs text-slate-500 hover:border-blue-400 cursor-pointer transition">
              <UploadCloud className="w-4 h-4 text-blue-500" />
              <span>{files.length > 0 ? `${files.length} file(s) selected: ${files.map((f) => f.name).join(', ')}` : 'Click to attach error screenshots or log files'}</span>
              <input type="file" multiple className="hidden" onChange={(e) => setFiles(Array.from(e.target.files || []))} />
            </label>
          </div>

          <div className="flex items-center justify-end gap-3 pt-3 border-t border-slate-200 dark:border-slate-800">
            <button type="button" onClick={onClose} className="btn-secondary">Cancel</button>
            <button type="submit" disabled={submitting} className="btn-primary">
              {submitting && <Loader2 className="w-4 h-4 animate-spin" />}
              Submit Incident ({priority})
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
