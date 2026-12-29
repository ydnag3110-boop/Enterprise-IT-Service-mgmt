import React, { useEffect, useState } from 'react';
import { ShieldCheck, Lock, Mail, ArrowRight, Loader2, UserCheck, Headset, Settings } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { api } from '../api';

export function LoginPage() {
  const { login } = useAuth();
  const toast = useToast();
  const [email, setEmail] = useState('employee@nexusdesk.com');
  const [password, setPassword] = useState('Password@123');
  const [loading, setLoading] = useState(false);
  const [demoUsers, setDemoUsers] = useState<any[]>([]);

  useEffect(() => {
    api('/api/auth/demo-users').then(setDemoUsers).catch(() => {});
  }, []);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    try {
      const u = await login(email, password);
      toast.push(`Welcome back, ${u.name}!`);
    } catch (err: any) {
      toast.push(err.message, 'error');
    } finally {
      setLoading(false);
    }
  };

  const quickLogin = async (uEmail: string) => {
    setEmail(uEmail);
    setPassword('Password@123');
    setLoading(true);
    try {
      const u = await login(uEmail, 'Password@123');
      toast.push(`Signed in as ${u.name} (${u.role_name})`);
    } catch (err: any) {
      toast.push(err.message, 'error');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen flex flex-col lg:flex-row bg-[#F8FAFC] dark:bg-slate-950">
      {/* Left showcase panel */}
      <div className="lg:w-1/2 hero-portal-gradient p-8 lg:p-14 flex flex-col justify-between border-b lg:border-b-0 lg:border-r border-slate-200/70 dark:border-slate-800">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-blue-600 to-emerald-500 flex items-center justify-center text-white font-bold text-lg shadow-sm">
            N
          </div>
          <div>
            <h1 className="font-bold text-lg text-slate-900 dark:text-white tracking-tight leading-none">NexusDesk</h1>
            <p className="text-xs text-slate-600 dark:text-slate-300 mt-0.5">Enterprise ITSM & Incident Management Portal</p>
          </div>
        </div>

        <div className="my-10 lg:my-0 space-y-6 max-w-lg">
          <h2 className="text-3xl sm:text-4xl font-bold text-slate-900 dark:text-white tracking-tight leading-tight">
            One unified portal for IT service delivery.
          </h2>
          <p className="text-sm sm:text-base text-slate-600 dark:text-slate-300 leading-relaxed">
            Built with ITIL-aligned workflows, AI triage, live WebSocket support chat, automated SLA tracking, approval governance, and CMDB topology across three dedicated workspaces.
          </p>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 pt-2">
            <div className="rounded-xl bg-white/85 dark:bg-slate-900/80 border border-blue-200/80 dark:border-blue-800/60 p-3.5 shadow-card">
              <UserCheck className="w-5 h-5 text-blue-600 mb-2" />
              <p className="text-xs font-semibold text-slate-900 dark:text-white">Employee</p>
              <p className="text-[11px] text-slate-500 mt-0.5">Raise issues, requests, chat & track tickets.</p>
            </div>
            <div className="rounded-xl bg-white/85 dark:bg-slate-900/80 border border-emerald-200/80 dark:border-emerald-800/60 p-3.5 shadow-card">
              <Headset className="w-5 h-5 text-emerald-600 mb-2" />
              <p className="text-xs font-semibold text-slate-900 dark:text-white">Service Desk</p>
              <p className="text-[11px] text-slate-500 mt-0.5">Manage, assign, troubleshoot & resolve.</p>
            </div>
            <div className="rounded-xl bg-white/85 dark:bg-slate-900/80 border border-purple-200/80 dark:border-purple-800/60 p-3.5 shadow-card">
              <Settings className="w-5 h-5 text-purple-600 mb-2" />
              <p className="text-xs font-semibold text-slate-900 dark:text-white">Administration</p>
              <p className="text-[11px] text-slate-500 mt-0.5">Users, approvals, workflows & reports.</p>
            </div>
          </div>
        </div>

        <p className="text-xs text-slate-500 dark:text-slate-400">
          Multi-department ready · IT · HR · Finance · Facilities · Microsoft Entra ID SSO ready
        </p>
      </div>

      {/* Right login form */}
      <div className="flex-1 flex items-center justify-center p-6 sm:p-10">
        <div className="w-full max-w-md space-y-6">
          <div className="card-surface p-7 space-y-5">
            <div>
              <h3 className="text-xl font-bold text-slate-900 dark:text-white">Sign in to NexusDesk</h3>
              <p className="text-xs text-slate-500 mt-1">Use your corporate credentials or select a demo role below.</p>
            </div>

            <form onSubmit={handleSubmit} className="space-y-4">
              <div>
                <label className="label-text">Corporate Email</label>
                <div className="relative">
                  <Mail className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
                  <input type="email" className="input-field pl-9" value={email} onChange={(e) => setEmail(e.target.value)} required />
                </div>
              </div>
              <div>
                <label className="label-text">Password</label>
                <div className="relative">
                  <Lock className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
                  <input type="password" className="input-field pl-9" value={password} onChange={(e) => setPassword(e.target.value)} required />
                </div>
              </div>
              <button type="submit" disabled={loading} className="btn-primary w-full py-2.5">
                {loading ? <Loader2 className="w-4 h-4 animate-spin" /> : <>Sign In <ArrowRight className="w-4 h-4" /></>}
              </button>
            </form>

            <div className="flex items-center gap-2 text-[11px] text-slate-400 pt-1">
              <ShieldCheck className="w-3.5 h-3.5 text-emerald-500" />
              JWT-secured RBAC · All demo accounts use password <code className="font-mono text-slate-600 dark:text-slate-300">Password@123</code>
            </div>
          </div>

          {demoUsers.length > 0 && (
            <div className="space-y-2">
              <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-400 px-1">Quick Role Sign-In</p>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                {demoUsers.map((u) => (
                  <button
                    key={u.email}
                    disabled={loading}
                    onClick={() => quickLogin(u.email)}
                    className="flex items-center gap-2.5 p-2.5 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 hover:border-blue-400 dark:hover:border-blue-500 text-left transition shadow-card"
                  >
                    <div className="w-8 h-8 rounded-full flex items-center justify-center text-white text-xs font-bold shrink-0" style={{ backgroundColor: u.avatar_color || '#2563EB' }}>
                      {u.name.split(' ').map((x: string) => x[0]).join('').slice(0, 2)}
                    </div>
                    <div className="min-w-0">
                      <p className="text-xs font-semibold text-slate-800 dark:text-slate-100 truncate">{u.name}</p>
                      <p className="text-[10px] text-slate-500 truncate">{u.role_name}</p>
                    </div>
                  </button>
                ))}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
