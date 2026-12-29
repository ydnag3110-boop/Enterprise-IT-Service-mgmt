import React, { useEffect, useState } from 'react';
import { X, ShieldAlert, Loader2 } from 'lucide-react';
import { api } from '../api';
import { useToast } from '../context/ToastContext';
import { CatalogueItem } from '../types';

interface Props {
  open: boolean;
  onClose: () => void;
  onCreated: (req: any) => void;
  catalogueItem?: CatalogueItem | null;
  defaultType?: 'software' | 'hardware' | 'access' | 'general';
}

export function CreateRequestModal({ open, onClose, onCreated, catalogueItem, defaultType = 'software' }: Props) {
  const toast = useToast();
  const [requestType, setRequestType] = useState<'software' | 'hardware' | 'access' | 'general'>(defaultType);
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [justification, setJustification] = useState('');
  const [priority, setPriority] = useState('P3');
  const [targetDate, setTargetDate] = useState('');
  const [details, setDetails] = useState<Record<string, string>>({});
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (!open) return;
    if (catalogueItem) {
      setRequestType(catalogueItem.request_type);
      setTitle(catalogueItem.name);
      setDescription(catalogueItem.short_description);
    } else {
      setRequestType(defaultType);
      setTitle('');
      setDescription('');
    }
    setJustification('');
    setDetails({});
  }, [open, catalogueItem, defaultType]);

  if (!open) return null;

  const needsApproval = Boolean(catalogueItem?.requires_manager_approval) || ['software', 'access'].includes(requestType);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim()) return toast.push('Title is required.', 'error');
    setSubmitting(true);
    try {
      const created = await api('/api/requests', {
        method: 'POST',
        body: JSON.stringify({
          catalogue_item_id: catalogueItem?.id || null,
          request_type: requestType,
          department_scope: catalogueItem?.department_scope || 'IT',
          category: catalogueItem?.category || (requestType === 'software' ? 'Software Installation' : requestType === 'hardware' ? 'Hardware Requests' : requestType === 'access' ? 'Access Management' : 'General Request'),
          title,
          description: description || title,
          business_justification: justification,
          priority,
          target_date: targetDate || undefined,
          details,
        }),
      });
      toast.push(`Service request ${created.number} submitted${created.approval_status === 'Pending' ? ' (pending manager approval)' : ''}.`);
      onCreated(created);
      onClose();
    } catch (err: any) {
      toast.push(err.message, 'error');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4 overflow-y-auto">
      <div className="w-full max-w-2xl bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-soft my-8 overflow-hidden">
        <div className="flex items-center justify-between px-6 py-4 border-b border-slate-200 dark:border-slate-800">
          <div>
            <h2 className="text-lg font-semibold text-slate-900 dark:text-white">
              {catalogueItem ? catalogueItem.name : 'Submit Service Request'}
            </h2>
            <p className="text-xs text-slate-500">
              {catalogueItem ? `${catalogueItem.category} · SLA ${catalogueItem.sla_hours}h · ${catalogueItem.cost_label}` : 'Software, hardware, access, or general department requests.'}
            </p>
          </div>
          <button onClick={onClose} className="p-1.5 rounded-lg text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800"><X className="w-5 h-5" /></button>
        </div>

        <form onSubmit={handleSubmit} className="p-6 space-y-4 max-h-[80vh] overflow-y-auto">
          {needsApproval && (
            <div className="flex items-start gap-2.5 rounded-xl bg-purple-50 dark:bg-purple-950/40 border border-purple-200 dark:border-purple-800 p-3 text-xs text-purple-800 dark:text-purple-200">
              <ShieldAlert className="w-4 h-4 mt-0.5 shrink-0" />
              <div>
                <span className="font-semibold">Approval Workflow Enforced:</span> Software installations and privileged access require manager & IT authorization before fulfilment. Requests are never auto-granted.
              </div>
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="label-text">Request Type</label>
              <select className="input-field" value={requestType} onChange={(e) => setRequestType(e.target.value as any)} disabled={Boolean(catalogueItem)}>
                <option value="software">Software Installation / License</option>
                <option value="hardware">Hardware Request</option>
                <option value="access">Access Management</option>
                <option value="general">General / HR / Account Service</option>
              </select>
            </div>
            <div>
              <label className="label-text">Priority</label>
              <select className="input-field" value={priority} onChange={(e) => setPriority(e.target.value)}>
                <option value="P2">P2 - High</option>
                <option value="P3">P3 - Medium (Standard)</option>
                <option value="P4">P4 - Low</option>
              </select>
            </div>
          </div>

          <div>
            <label className="label-text">Request Title *</label>
            <input className="input-field" value={title} onChange={(e) => setTitle(e.target.value)} required placeholder="e.g., Install Docker Desktop on MacBook Pro" />
          </div>

          {requestType === 'software' && (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 rounded-xl bg-slate-50 dark:bg-slate-800/50 p-3.5">
              <div><label className="label-text">Software Name</label><input className="input-field" placeholder="e.g., Adobe Illustrator" value={details.software_name || ''} onChange={(e) => setDetails({ ...details, software_name: e.target.value })} /></div>
              <div><label className="label-text">Version</label><input className="input-field" placeholder="Latest approved" value={details.software_version || ''} onChange={(e) => setDetails({ ...details, software_version: e.target.value })} /></div>
              <div><label className="label-text">Device / Asset ID</label><input className="input-field" placeholder="e.g., AST000101" value={details.asset_id || ''} onChange={(e) => setDetails({ ...details, asset_id: e.target.value })} /></div>
              <div><label className="label-text">Operating System</label><select className="input-field" value={details.os || 'Windows 11'} onChange={(e) => setDetails({ ...details, os: e.target.value })}><option>Windows 11</option><option>macOS 15</option><option>Ubuntu Linux</option></select></div>
            </div>
          )}

          {requestType === 'hardware' && (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 rounded-xl bg-slate-50 dark:bg-slate-800/50 p-3.5">
              <div><label className="label-text">Equipment Type</label><input className="input-field" placeholder="Laptop, Monitor, Keyboard, Headset..." value={details.hardware_type || ''} onChange={(e) => setDetails({ ...details, hardware_type: e.target.value })} /></div>
              <div><label className="label-text">Delivery Location</label><input className="input-field" placeholder="e.g., Bengaluru HQ / Home address" value={details.delivery || ''} onChange={(e) => setDetails({ ...details, delivery: e.target.value })} /></div>
            </div>
          )}

          {requestType === 'access' && (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 rounded-xl bg-slate-50 dark:bg-slate-800/50 p-3.5">
              <div><label className="label-text">Target System / Folder / App</label><input className="input-field" placeholder="e.g., Prod Analytics DB, VPN, SharePoint" value={details.system_name || ''} onChange={(e) => setDetails({ ...details, system_name: e.target.value })} /></div>
              <div><label className="label-text">Access Level</label><select className="input-field" value={details.access_level || 'Read-Only'} onChange={(e) => setDetails({ ...details, access_level: e.target.value })}><option>Read-Only</option><option>Contributor / Write</option><option>VPN Standard</option><option>Privileged / Admin (Requires SecOps)</option></select></div>
            </div>
          )}

          <div>
            <label className="label-text">Description</label>
            <textarea className="input-field min-h-[75px]" value={description} onChange={(e) => setDescription(e.target.value)} placeholder="Provide any specific requirements or configuration details..." />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="label-text">Business Justification {needsApproval && '*'}</label>
              <input className="input-field" value={justification} onChange={(e) => setJustification(e.target.value)} required={needsApproval} placeholder="Explain why this request is needed for your role" />
            </div>
            <div>
              <label className="label-text">Required By Date</label>
              <input type="date" className="input-field" value={targetDate} onChange={(e) => setTargetDate(e.target.value)} />
            </div>
          </div>

          <div className="flex items-center justify-end gap-3 pt-3 border-t border-slate-200 dark:border-slate-800">
            <button type="button" onClick={onClose} className="btn-secondary">Cancel</button>
            <button type="submit" disabled={submitting} className="btn-primary">
              {submitting && <Loader2 className="w-4 h-4 animate-spin" />}
              Submit Request
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
