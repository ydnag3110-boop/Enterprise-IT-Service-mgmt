import { useEffect, useRef, useState } from 'react';
import { AuthProvider, useAuth } from './context/AuthContext';
import { ThemeProvider } from './context/ThemeContext';
import { ToastProvider, useToast } from './context/ToastContext';
import { api, createWsConnection, isStaffRole, isManagerRole, isAdminRole } from './api';
import { CatalogueItem, NotificationItem, WorkspaceId } from './types';
import { Layout, PageId } from './components/Layout';
import { CreateIncidentModal } from './components/CreateIncidentModal';
import { CreateRequestModal } from './components/CreateRequestModal';
import { TicketDetailModal } from './components/TicketDetailModal';
import { GlobalSearchModal } from './components/GlobalSearchModal';
import { LoginPage } from './pages/LoginPage';
import { EmployeeDashboard } from './pages/EmployeeDashboard';
import { MyTicketsPage } from './pages/MyTicketsPage';
import { ServiceCataloguePage } from './pages/ServiceCataloguePage';
import { IncidentsPage } from './pages/IncidentsPage';
import { RequestsPage } from './pages/RequestsPage';
import { LiveChatPage } from './pages/LiveChatPage';
import { ProblemsPage } from './pages/ProblemsPage';
import { ChangesPage } from './pages/ChangesPage';
import { AssetsPage } from './pages/AssetsPage';
import { CmdbPage } from './pages/CmdbPage';
import { KnowledgeBasePage } from './pages/KnowledgeBasePage';
import { ApprovalsPage } from './pages/ApprovalsPage';
import { AnalyticsPage } from './pages/AnalyticsPage';
import { AdminUsersPage } from './pages/AdminUsersPage';
import { AdminSettingsPage } from './pages/AdminSettingsPage';

function PortalShell() {
  const { user, loading } = useAuth();
  const toast = useToast();

  const [workspace, setWorkspace] = useState<WorkspaceId>('employee');
  const [page, setPage] = useState<PageId>('employee-home');
  const [refreshKey, setRefreshKey] = useState(0);

  const [notifications, setNotifications] = useState<NotificationItem[]>([]);
  const [unreadCount, setUnreadCount] = useState(0);
  const [wsEvent, setWsEvent] = useState<any>(null);
  const wsRef = useRef<WebSocket | null>(null);

  const [createIncOpen, setCreateIncOpen] = useState(false);
  const [createIncInitial, setCreateIncInitial] = useState('');
  const [createReqOpen, setCreateReqOpen] = useState(false);
  const [selectedCatItem, setSelectedCatItem] = useState<CatalogueItem | null>(null);
  const [defaultReqType, setDefaultReqType] = useState<'software' | 'hardware' | 'access' | 'general'>('software');
  const [detailTarget, setDetailTarget] = useState<{ type: 'incident' | 'request'; id: number } | null>(null);
  const [searchOpen, setSearchOpen] = useState(false);
  const [initialKbId, setInitialKbId] = useState<number | null>(null);

  // Pick smart default workspace for each role upon sign-in
  useEffect(() => {
    if (!user) return;
    if (user.role_code === 'admin' || user.role_code === 'it_manager') {
      setWorkspace('admin');
      setPage('analytics');
    } else if (user.role_code === 'agent_l1' || user.role_code === 'engineer_l2') {
      setWorkspace('service-desk');
      setPage('agent-incidents');
    } else if (user.role_code === 'approver') {
      setWorkspace('admin');
      setPage('approvals');
    } else {
      setWorkspace('employee');
      setPage('employee-home');
    }
  }, [user?.id]);

  // Notifications & WebSocket connection
  const loadNotifications = async () => {
    if (!user) return;
    try {
      const res = await api<{ items: NotificationItem[]; unread: number }>('/api/notifications');
      setNotifications(res.items);
      setUnreadCount(res.unread);
    } catch {
      // ignore
    }
  };

  useEffect(() => {
    if (!user) return;
    loadNotifications();
    const ws = createWsConnection((data) => {
      setWsEvent({ ...data, _ts: Date.now() });
      if (data.type === 'notification') {
        setNotifications((prev) => [data.notification, ...prev]);
        setUnreadCount((c) => c + 1);
        toast.push(data.notification.title, 'info');
      }
      if (data.type === 'ticket_created' || data.type === 'ticket_updated') {
        setRefreshKey((k) => k + 1);
      }
    });
    wsRef.current = ws;
    return () => { ws?.close(); wsRef.current = null; };
  }, [user?.id]);

  // Ctrl+K universal search shortcut
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setSearchOpen((o) => !o);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-[#F8FAFC] dark:bg-slate-950 text-sm text-slate-500">
        Loading NexusDesk Enterprise ITSM...
      </div>
    );
  }

  if (!user) return <LoginPage />;

  const handleWorkspaceChange = (w: WorkspaceId) => {
    setWorkspace(w);
    if (w === 'employee') setPage('employee-home');
    else if (w === 'service-desk') setPage('agent-incidents');
    else setPage(isAdminRole(user.role_code) || user.role_code === 'it_manager' ? 'analytics' : 'approvals');
  };

  const handleMarkAllRead = async () => {
    await api('/api/notifications/read-all', { method: 'POST' });
    setUnreadCount(0);
    setNotifications((p) => p.map((n) => ({ ...n, is_read: 1 })));
  };

  const handleMarkRead = async (id: number) => {
    await api(`/api/notifications/${id}/read`, { method: 'PUT' });
    loadNotifications();
  };

  const handleSearchSelect = (type: string, item: any) => {
    if (type === 'incident') setDetailTarget({ type: 'incident', id: item.id });
    else if (type === 'request') setDetailTarget({ type: 'request', id: item.id });
    else if (type === 'kb') { setInitialKbId(item.id); setPage('kb'); }
    else if (type === 'problem' && isStaffRole(user.role_code)) { setWorkspace('service-desk'); setPage('problems'); }
    else if (type === 'change' && isStaffRole(user.role_code)) { setWorkspace('service-desk'); setPage('changes'); }
    else if (type === 'asset' && isStaffRole(user.role_code)) { setWorkspace('service-desk'); setPage('assets'); }
    else if (type === 'user' && isAdminRole(user.role_code)) { setWorkspace('admin'); setPage('admin-users'); }
  };

  const openKb = (id: number) => {
    setInitialKbId(id);
    setPage('kb');
  };

  const bump = () => setRefreshKey((k) => k + 1);

  return (
    <Layout
      workspace={workspace}
      onWorkspaceChange={handleWorkspaceChange}
      activePage={page}
      onNavigate={setPage}
      notifications={notifications}
      unreadCount={unreadCount}
      onMarkAllRead={handleMarkAllRead}
      onMarkRead={handleMarkRead}
      onOpenSearch={() => setSearchOpen(true)}
      onCreateIncident={() => { setCreateIncInitial(''); setCreateIncOpen(true); }}
    >
      {page === 'employee-home' && (
        <EmployeeDashboard
          onNavigate={setPage}
          onOpenIncident={(id) => setDetailTarget({ type: 'incident', id })}
          onOpenRequest={(id) => setDetailTarget({ type: 'request', id })}
          onCreateIncident={(txt) => { setCreateIncInitial(txt || ''); setCreateIncOpen(true); }}
          onQuickRequest={(t) => { setSelectedCatItem(null); setDefaultReqType(t); setCreateReqOpen(true); }}
          onOpenKb={openKb}
          refreshKey={refreshKey}
        />
      )}
      {page === 'my-tickets' && (
        <MyTicketsPage
          onOpenIncident={(id) => setDetailTarget({ type: 'incident', id })}
          onOpenRequest={(id) => setDetailTarget({ type: 'request', id })}
          onCreateIncident={() => { setCreateIncInitial(''); setCreateIncOpen(true); }}
          refreshKey={refreshKey}
        />
      )}
      {page === 'catalogue' && (
        <ServiceCataloguePage onSelectItem={(item) => { setSelectedCatItem(item); setCreateReqOpen(true); }} />
      )}
      {page === 'live-chat' && (
        <LiveChatPage wsEvent={wsEvent} wsRef={wsRef} onOpenIncident={(id) => setDetailTarget({ type: 'incident', id })} />
      )}
      {page === 'kb' && (
        <KnowledgeBasePage initialArticleId={initialKbId} onClearInitial={() => setInitialKbId(null)} />
      )}
      {page === 'agent-incidents' && isStaffRole(user.role_code) && (
        <IncidentsPage
          onOpenIncident={(id) => setDetailTarget({ type: 'incident', id })}
          onCreateIncident={() => { setCreateIncInitial(''); setCreateIncOpen(true); }}
          refreshKey={refreshKey}
        />
      )}
      {page === 'agent-requests' && isStaffRole(user.role_code) && (
        <RequestsPage onOpenRequest={(id) => setDetailTarget({ type: 'request', id })} refreshKey={refreshKey} />
      )}
      {page === 'problems' && isStaffRole(user.role_code) && (
        <ProblemsPage onOpenIncident={(id) => setDetailTarget({ type: 'incident', id })} />
      )}
      {page === 'changes' && isStaffRole(user.role_code) && <ChangesPage />}
      {page === 'assets' && isStaffRole(user.role_code) && <AssetsPage />}
      {page === 'cmdb' && isStaffRole(user.role_code) && <CmdbPage />}
      {page === 'approvals' && isManagerRole(user.role_code) && <ApprovalsPage />}
      {page === 'analytics' && (isManagerRole(user.role_code) || isStaffRole(user.role_code)) && <AnalyticsPage />}
      {page === 'admin-users' && isAdminRole(user.role_code) && <AdminUsersPage />}
      {page === 'admin-settings' && isAdminRole(user.role_code) && <AdminSettingsPage />}

      {/* Modals */}
      <CreateIncidentModal
        open={createIncOpen}
        onClose={() => setCreateIncOpen(false)}
        onCreated={bump}
        initialQuery={createIncInitial}
      />
      <CreateRequestModal
        open={createReqOpen}
        onClose={() => setCreateReqOpen(false)}
        onCreated={bump}
        catalogueItem={selectedCatItem}
        defaultType={defaultReqType}
      />
      <TicketDetailModal
        entityType={detailTarget?.type || null}
        entityId={detailTarget?.id || null}
        onClose={() => setDetailTarget(null)}
        onUpdated={bump}
        onOpenKb={openKb}
      />
      <GlobalSearchModal open={searchOpen} onClose={() => setSearchOpen(false)} onSelect={handleSearchSelect} />
    </Layout>
  );
}

export default function App() {
  return (
    <ThemeProvider>
      <ToastProvider>
        <AuthProvider>
          <PortalShell />
        </AuthProvider>
      </ToastProvider>
    </ThemeProvider>
  );
}
