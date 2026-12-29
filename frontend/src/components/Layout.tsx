import React, { useState } from 'react';
import {
  Home, Ticket, AlertCircle, Package, ShoppingBag, MessageSquare, Bug,
  GitPullRequest, Laptop, Network, BookOpen, CheckSquare, BarChart3,
  Users, Settings, Search, Bell, Sun, Moon, LogOut, Menu, X,
  UserCheck, Headset, ShieldCheck, Plus, ChevronRight,
} from 'lucide-react';
import { WorkspaceId, NotificationItem } from '../types';
import { useAuth } from '../context/AuthContext';
import { useTheme } from '../context/ThemeContext';
import { isStaffRole, isManagerRole, isAdminRole, timeAgo } from '../api';
import { Avatar } from './StatusBadge';

export type PageId =
  | 'employee-home' | 'my-tickets' | 'catalogue' | 'live-chat' | 'kb'
  | 'agent-incidents' | 'agent-requests' | 'problems' | 'changes' | 'assets' | 'cmdb'
  | 'analytics' | 'approvals' | 'admin-users' | 'admin-settings';

interface Props {
  workspace: WorkspaceId;
  onWorkspaceChange: (w: WorkspaceId) => void;
  activePage: PageId;
  onNavigate: (p: PageId) => void;
  notifications: NotificationItem[];
  unreadCount: number;
  onMarkAllRead: () => void;
  onMarkRead: (id: number) => void;
  onOpenSearch: () => void;
  onCreateIncident: () => void;
  children: React.ReactNode;
}

export function Layout({
  workspace, onWorkspaceChange, activePage, onNavigate,
  notifications, unreadCount, onMarkAllRead, onMarkRead,
  onOpenSearch, onCreateIncident, children,
}: Props) {
  const { user, logout, setAvailability } = useAuth();
  const { dark, toggle } = useTheme();
  const [mobileOpen, setMobileOpen] = useState(false);
  const [notifOpen, setNotifOpen] = useState(false);
  const [profileOpen, setProfileOpen] = useState(false);

  const staff = isStaffRole(user?.role_code);
  const manager = isManagerRole(user?.role_code);
  const admin = isAdminRole(user?.role_code);

  const workspaces: { id: WorkspaceId; label: string; desc: string; icon: any; accent: string; badge: string; allowed: boolean }[] = [
    { id: 'employee', label: 'Employee', desc: 'Raise issues, requests & chat', icon: UserCheck, accent: 'bg-blue-50 text-blue-700 border-blue-200 dark:bg-blue-950/60 dark:text-blue-300 dark:border-blue-800', badge: 'bg-blue-600', allowed: true },
    { id: 'service-desk', label: 'Service Desk', desc: 'Manage & resolve tickets', icon: Headset, accent: 'bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-950/60 dark:text-emerald-300 dark:border-emerald-800', badge: 'bg-emerald-600', allowed: staff },
    { id: 'admin', label: 'Administration', desc: 'Approvals, users & reports', icon: ShieldCheck, accent: 'bg-purple-50 text-purple-700 border-purple-200 dark:bg-purple-950/60 dark:text-purple-300 dark:border-purple-800', badge: 'bg-purple-600', allowed: manager || admin },
  ];

  const navByWorkspace: Record<WorkspaceId, { group: string; items: { id: PageId; label: string; icon: any; visible?: boolean }[] }[]> = {
    'employee': [
      {
        group: 'Self-Service Portal',
        items: [
          { id: 'employee-home', label: 'Home Dashboard', icon: Home },
          { id: 'my-tickets', label: 'My Tickets', icon: Ticket },
          { id: 'catalogue', label: 'Service Catalogue', icon: ShoppingBag },
          { id: 'live-chat', label: 'Live Chat Support', icon: MessageSquare },
          { id: 'kb', label: 'Knowledge Base', icon: BookOpen },
          { id: 'approvals', label: 'My Approvals', icon: CheckSquare, visible: manager },
        ],
      },
    ],
    'service-desk': [
      {
        group: 'Queues & Operations',
        items: [
          { id: 'agent-incidents', label: 'Incident Queues', icon: AlertCircle },
          { id: 'agent-requests', label: 'Service Requests', icon: Package },
          { id: 'live-chat', label: 'Live Chat Console', icon: MessageSquare },
        ],
      },
      {
        group: 'ITIL Processes',
        items: [
          { id: 'problems', label: 'Problems & KEDB', icon: Bug },
          { id: 'changes', label: 'Change Enablement', icon: GitPullRequest },
          { id: 'assets', label: 'Asset Management', icon: Laptop },
          { id: 'cmdb', label: 'CMDB Topology', icon: Network },
          { id: 'kb', label: 'Knowledge Base', icon: BookOpen },
        ],
      },
    ],
    'admin': [
      {
        group: 'Governance & Insights',
        items: [
          { id: 'analytics', label: 'SLA & Executive Reports', icon: BarChart3, visible: manager || staff },
          { id: 'approvals', label: 'Approvals Center', icon: CheckSquare, visible: manager },
          { id: 'admin-users', label: 'Users & Groups', icon: Users, visible: admin },
          { id: 'admin-settings', label: 'Administration', icon: Settings, visible: admin },
        ],
      },
      {
        group: 'Configuration',
        items: [
          { id: 'catalogue', label: 'Service Catalogue', icon: ShoppingBag },
          { id: 'kb', label: 'Knowledge Base', icon: BookOpen },
        ],
      },
    ],
  };

  const activeWsColor = workspace === 'employee' ? 'text-blue-600' : workspace === 'service-desk' ? 'text-emerald-600' : 'text-purple-600';
  const activeNavBg = workspace === 'employee'
    ? 'bg-blue-50 text-blue-700 dark:bg-blue-950/60 dark:text-blue-300'
    : workspace === 'service-desk'
    ? 'bg-emerald-50 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300'
    : 'bg-purple-50 text-purple-700 dark:bg-purple-950/60 dark:text-purple-300';

  const sidebarContent = (
    <div className="flex flex-col h-full bg-white dark:bg-slate-900 border-r border-slate-200/80 dark:border-slate-800">
      {/* Brand */}
      <div className="h-14 px-4 flex items-center justify-between border-b border-slate-100 dark:border-slate-800">
        <button onClick={() => onNavigate(workspace === 'employee' ? 'employee-home' : workspace === 'service-desk' ? 'agent-incidents' : (manager && !admin ? 'approvals' : 'analytics'))} className="flex items-center gap-2.5 text-left">
          <div className="w-8 h-8 rounded-lg bg-gradient-to-br from-blue-600 to-emerald-500 flex items-center justify-center text-white font-bold text-sm shadow-sm">
            N
          </div>
          <div>
            <span className="font-bold text-sm text-slate-900 dark:text-white tracking-tight block leading-none">NexusDesk</span>
            <span className="text-[10px] font-medium text-slate-400 tracking-wide">Enterprise ITSM</span>
          </div>
        </button>
        <button onClick={() => setMobileOpen(false)} className="lg:hidden p-1 text-slate-400"><X className="w-5 h-5" /></button>
      </div>

      {/* Workspace Switcher */}
      <div className="p-3 border-b border-slate-100 dark:border-slate-800 space-y-1.5">
        <p className="text-[10px] font-semibold uppercase tracking-wider text-slate-400 px-1.5">Workspaces</p>
        <div className="grid grid-cols-1 gap-1">
          {workspaces.filter((w) => w.allowed).map((w) => {
            const Icon = w.icon;
            const active = workspace === w.id;
            return (
              <button
                key={w.id}
                onClick={() => { onWorkspaceChange(w.id); setMobileOpen(false); }}
                className={`flex items-center gap-2.5 px-2.5 py-2 rounded-lg text-left transition border ${active ? w.accent : 'border-transparent hover:bg-slate-50 dark:hover:bg-slate-800/70 text-slate-600 dark:text-slate-400'}`}
              >
                <Icon className="w-4 h-4 shrink-0" />
                <div className="min-w-0 flex-1">
                  <span className="text-xs font-semibold block leading-tight">{w.label}</span>
                  <span className="text-[10px] opacity-75 truncate block">{w.desc}</span>
                </div>
                {active && <span className={`w-1.5 h-1.5 rounded-full ${w.badge}`} />}
              </button>
            );
          })}
        </div>
      </div>

      {/* Navigation */}
      <nav className="flex-1 overflow-y-auto p-3 space-y-4">
        {navByWorkspace[workspace].map((section) => (
          <div key={section.group}>
            <p className="text-[10px] font-semibold uppercase tracking-wider text-slate-400 px-2.5 mb-1.5">{section.group}</p>
            <div className="space-y-0.5">
              {section.items.filter((i) => i.visible !== false).map((item) => {
                const Icon = item.icon;
                const active = activePage === item.id;
                return (
                  <button
                    key={item.id}
                    onClick={() => { onNavigate(item.id); setMobileOpen(false); }}
                    className={`w-full flex items-center gap-2.5 px-2.5 py-2 rounded-lg text-xs font-medium transition ${active ? activeNavBg : 'text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800/60'}`}
                  >
                    <Icon className="w-4 h-4 shrink-0" />
                    <span className="truncate">{item.label}</span>
                    {active && <ChevronRight className="w-3.5 h-3.5 ml-auto opacity-60" />}
                  </button>
                );
              })}
            </div>
          </div>
        ))}
      </nav>

      {/* Bottom quick status */}
      <div className="p-3 border-t border-slate-100 dark:border-slate-800">
        <div className="flex items-center gap-2.5 px-2 py-1.5 rounded-lg bg-slate-50 dark:bg-slate-800/60">
          <Avatar name={user?.name} color={user?.avatar_color} size="sm" status={user?.availability || 'online'} />
          <div className="min-w-0 flex-1">
            <p className="text-xs font-semibold text-slate-800 dark:text-slate-100 truncate">{user?.name}</p>
            <p className="text-[10px] text-slate-400 truncate">{user?.role_name || user?.role_code}</p>
          </div>
        </div>
      </div>
    </div>
  );

  return (
    <div className="min-h-screen flex bg-[#F8FAFC] dark:bg-slate-950">
      {/* Desktop sidebar */}
      <aside className="hidden lg:block w-60 shrink-0 sticky top-0 h-screen">
        {sidebarContent}
      </aside>

      {/* Mobile drawer */}
      {mobileOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          <div className="fixed inset-0 bg-slate-900/50" onClick={() => setMobileOpen(false)} />
          <aside className="relative w-64 max-w-[85vw] h-full z-10">{sidebarContent}</aside>
        </div>
      )}

      {/* Main area */}
      <div className="flex-1 min-w-0 flex flex-col">
        {/* Top bar */}
        <header className="sticky top-0 z-30 h-14 bg-white/90 dark:bg-slate-900/90 backdrop-blur border-b border-slate-200/80 dark:border-slate-800 px-4 sm:px-6 flex items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <button onClick={() => setMobileOpen(true)} className="lg:hidden p-1.5 rounded-lg text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800">
              <Menu className="w-5 h-5" />
            </button>
            <button
              onClick={onOpenSearch}
              className="hidden sm:flex items-center gap-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/70 px-3 py-1.5 text-xs text-slate-500 hover:border-slate-300 dark:hover:border-slate-600 transition w-64 md:w-80"
            >
              <Search className="w-3.5 h-3.5 text-slate-400" />
              <span className="truncate flex-1 text-left">Search tickets, assets, KB...</span>
              <kbd className="text-[10px] font-mono bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded px-1.5 py-0.5 text-slate-400">Ctrl+K</kbd>
            </button>
            <span className={`hidden xl:inline-flex items-center text-[11px] font-semibold uppercase tracking-wide ${activeWsColor}`}>
              {workspace.replace('-', ' ')} Workspace
            </span>
          </div>

          <div className="flex items-center gap-2">
            <button onClick={onCreateIncident} className="btn-primary py-1.5 px-3 text-xs">
              <Plus className="w-3.5 h-3.5" /> <span className="hidden sm:inline">Report Issue</span>
            </button>
            <button onClick={onOpenSearch} className="sm:hidden p-2 rounded-lg text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800">
              <Search className="w-4 h-4" />
            </button>
            <button onClick={toggle} className="p-2 rounded-lg text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800" title="Toggle theme">
              {dark ? <Sun className="w-4 h-4 text-amber-400" /> : <Moon className="w-4 h-4" />}
            </button>

            {/* Notifications */}
            <div className="relative">
              <button onClick={() => { setNotifOpen((o) => !o); setProfileOpen(false); }} className="relative p-2 rounded-lg text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800">
                <Bell className="w-4 h-4" />
                {unreadCount > 0 && (
                  <span className="absolute top-1 right-1 min-w-[16px] h-4 px-1 rounded-full bg-rose-500 text-white text-[10px] font-bold flex items-center justify-center">
                    {unreadCount > 9 ? '9+' : unreadCount}
                  </span>
                )}
              </button>
              {notifOpen && (
                <div className="absolute right-0 mt-2 w-80 bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-800 shadow-soft overflow-hidden z-50">
                  <div className="flex items-center justify-between px-3.5 py-2.5 border-b border-slate-100 dark:border-slate-800">
                    <span className="text-xs font-semibold">Notifications</span>
                    {unreadCount > 0 && <button onClick={onMarkAllRead} className="text-[11px] text-blue-600 hover:underline">Mark all read</button>}
                  </div>
                  <div className="max-h-80 overflow-y-auto divide-y divide-slate-100 dark:divide-slate-800">
                    {notifications.length === 0 && <p className="text-xs text-slate-400 text-center py-6">You're all caught up!</p>}
                    {notifications.map((n) => (
                      <button key={n.id} onClick={() => onMarkRead(n.id)} className={`w-full text-left px-3.5 py-2.5 hover:bg-slate-50 dark:hover:bg-slate-800/60 transition ${n.is_read ? 'opacity-65' : 'bg-blue-50/40 dark:bg-blue-950/20'}`}>
                        <div className="flex justify-between gap-2">
                          <span className="text-xs font-semibold text-slate-800 dark:text-slate-100">{n.title}</span>
                          <span className="text-[10px] text-slate-400 shrink-0">{timeAgo(n.created_at)}</span>
                        </div>
                        <p className="text-[11px] text-slate-500 mt-0.5 line-clamp-2">{n.message}</p>
                      </button>
                    ))}
                  </div>
                </div>
              )}
            </div>

            {/* Profile dropdown */}
            <div className="relative">
              <button onClick={() => { setProfileOpen((o) => !o); setNotifOpen(false); }} className="flex items-center gap-2 rounded-full pl-1 pr-2 py-0.5 hover:bg-slate-100 dark:hover:bg-slate-800 transition">
                <Avatar name={user?.name} color={user?.avatar_color} size="sm" status={user?.availability || 'online'} />
              </button>
              {profileOpen && (
                <div className="absolute right-0 mt-2 w-60 bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-800 shadow-soft p-2 z-50 text-xs">
                  <div className="px-2.5 py-2 border-b border-slate-100 dark:border-slate-800 mb-1.5">
                    <p className="font-semibold text-slate-900 dark:text-white">{user?.name}</p>
                    <p className="text-slate-500 truncate">{user?.email}</p>
                    <p className="text-[10px] text-blue-600 font-medium mt-0.5">{user?.role_name || user?.role_code}</p>
                  </div>
                  {staff && (
                    <div className="px-2.5 py-1.5 mb-1 border-b border-slate-100 dark:border-slate-800">
                      <p className="text-[10px] text-slate-400 uppercase font-semibold mb-1">Availability</p>
                      <div className="grid grid-cols-2 gap-1">
                        {(['online', 'away', 'busy', 'offline'] as const).map((s) => (
                          <button key={s} onClick={() => setAvailability(s)} className={`px-2 py-1 rounded capitalize text-left ${user?.availability === s ? 'bg-slate-100 dark:bg-slate-800 font-semibold' : 'hover:bg-slate-50 dark:hover:bg-slate-800/50'}`}>
                            {s}
                          </button>
                        ))}
                      </div>
                    </div>
                  )}
                  <button onClick={logout} className="w-full flex items-center gap-2 px-2.5 py-2 rounded-lg text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/30 font-medium">
                    <LogOut className="w-3.5 h-3.5" /> Sign Out
                  </button>
                </div>
              )}
            </div>
          </div>
        </header>

        {/* Page body */}
        <main className="flex-1 p-4 sm:p-6 max-w-[1440px] w-full mx-auto">
          {children}
        </main>
      </div>
    </div>
  );
}
