const TOKEN_KEY = 'nexusdesk_token';

export function getToken(): string | null {
  return localStorage.getItem(TOKEN_KEY);
}

export function setToken(token: string | null) {
  if (token) localStorage.setItem(TOKEN_KEY, token);
  else localStorage.removeItem(TOKEN_KEY);
}

export async function api<T = any>(path: string, options: RequestInit = {}): Promise<T> {
  const token = getToken();
  const headers: Record<string, string> = {
    ...(options.headers as Record<string, string> || {}),
  };
  if (token) headers.Authorization = `Bearer ${token}`;
  if (!(options.body instanceof FormData) && !headers['Content-Type']) {
    headers['Content-Type'] = 'application/json';
  }
  const res = await fetch(path, { ...options, headers });
  if (res.status === 401 && !path.includes('/auth/login')) {
    setToken(null);
    window.dispatchEvent(new Event('nexusdesk:logout'));
  }
  const contentType = res.headers.get('content-type') || '';
  const data = contentType.includes('application/json') ? await res.json() : await res.text();
  if (!res.ok) {
    throw new Error((data as any)?.error || `Request failed (${res.status})`);
  }
  return data as T;
}

export async function uploadAttachment(entityType: string, entityId: number, file: File) {
  const fd = new FormData();
  fd.append('entity_type', entityType);
  fd.append('entity_id', String(entityId));
  fd.append('file', file);
  return api('/api/attachments', { method: 'POST', body: fd });
}

export function createWsConnection(onMessage: (data: any) => void): WebSocket | null {
  const token = getToken();
  if (!token) return null;
  const proto = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
  const url = `${proto}//${window.location.host}/ws?token=${encodeURIComponent(token)}`;
  const ws = new WebSocket(url);
  ws.onmessage = (evt) => {
    try {
      onMessage(JSON.parse(evt.data));
    } catch {
      // ignore
    }
  };
  return ws;
}

export function isStaffRole(role?: string) {
  return ['agent_l1', 'engineer_l2', 'it_manager', 'admin'].includes(role || '');
}

export function isManagerRole(role?: string) {
  return ['it_manager', 'approver', 'admin'].includes(role || '');
}

export function isAdminRole(role?: string) {
  return ['it_manager', 'admin'].includes(role || '');
}

export function timeAgo(iso?: string) {
  if (!iso) return '—';
  const normalized = iso.includes('T') ? iso : iso.replace(' ', 'T') + 'Z';
  const diff = Math.max(0, Date.now() - new Date(normalized).getTime());
  const mins = Math.floor(diff / 60000);
  if (mins < 1) return 'Just now';
  if (mins < 60) return `${mins}m ago`;
  const hrs = Math.floor(mins / 60);
  if (hrs < 24) return `${hrs}h ago`;
  const days = Math.floor(hrs / 24);
  return `${days}d ago`;
}

export function formatSlaCountdown(dueIso?: string, status?: string, paused?: number) {
  if (!dueIso) return { text: '—', tone: 'neutral' as const };
  if (['Resolved', 'Closed', 'Completed'].includes(status || '')) return { text: 'Completed', tone: 'ok' as const };
  if (paused) return { text: 'Paused', tone: 'warn' as const };
  const diffMin = Math.round((new Date(dueIso).getTime() - Date.now()) / 60000);
  if (diffMin < 0) {
    const abs = Math.abs(diffMin);
    const h = Math.floor(abs / 60);
    const m = abs % 60;
    return { text: `Breached ${h > 0 ? `${h}h ` : ''}${m}m`, tone: 'bad' as const };
  }
  const h = Math.floor(diffMin / 60);
  const m = diffMin % 60;
  const text = h >= 24 ? `${Math.floor(h / 24)}d ${h % 24}h` : `${h}h ${m}m`;
  if (diffMin <= 120) return { text, tone: 'warn' as const };
  return { text, tone: 'ok' as const };
}
