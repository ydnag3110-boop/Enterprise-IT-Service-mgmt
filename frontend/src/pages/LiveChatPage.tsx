import React, { useEffect, useRef, useState } from 'react';
import { Send, Plus, ArrowUpRight, Ticket, Lock, Sparkles, CheckCheck, MessageSquare } from 'lucide-react';
import { api, isStaffRole, timeAgo } from '../api';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { ChatConversation, ChatMessage } from '../types';
import { Avatar } from '../components/StatusBadge';

interface Props {
  wsEvent: any;
  wsRef: React.MutableRefObject<WebSocket | null>;
  onOpenIncident: (id: number) => void;
}

export function LiveChatPage({ wsEvent, wsRef, onOpenIncident }: Props) {
  const { user } = useAuth();
  const toast = useToast();
  const staff = isStaffRole(user?.role_code);

  const [convs, setConvs] = useState<ChatConversation[]>([]);
  const [activeId, setActiveId] = useState<number | null>(null);
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [draft, setDraft] = useState('');
  const [isInternal, setIsInternal] = useState(false);
  const [askAi, setAskAi] = useState(!staff);
  const [newTitle, setNewTitle] = useState('');
  const [creating, setCreating] = useState(false);
  const [typingUser, setTypingUser] = useState<string | null>(null);
  const bottomRef = useRef<HTMLDivElement>(null);

  const loadConvs = async (selectFirst = false) => {
    const list = await api<ChatConversation[]>('/api/chat/conversations');
    setConvs(list);
    if (selectFirst && list.length > 0 && !activeId) setActiveId(list[0].id);
  };

  const loadMessages = async (id: number) => {
    const msgs = await api<ChatMessage[]>(`/api/chat/conversations/${id}/messages`);
    setMessages(msgs);
    setTimeout(() => bottomRef.current?.scrollIntoView({ behavior: 'smooth' }), 60);
  };

  useEffect(() => {
    loadConvs(true).catch(() => {});
  }, []);

  useEffect(() => {
    if (activeId) loadMessages(activeId).catch(() => {});
  }, [activeId]);

  useEffect(() => {
    if (!wsEvent) return;
    if (wsEvent.type === 'chat_message' && wsEvent.conversation_id === activeId) {
      setMessages((prev) => (prev.some((m) => m.id === wsEvent.message.id) ? prev : [...prev, wsEvent.message]));
      setTimeout(() => bottomRef.current?.scrollIntoView({ behavior: 'smooth' }), 60);
      loadConvs(false);
    } else if (wsEvent.type === 'chat_updated') {
      loadConvs(false);
      if (wsEvent.conversation_id === activeId) loadMessages(activeId);
    } else if (wsEvent.type === 'typing' && wsEvent.conversation_id === activeId) {
      setTypingUser(wsEvent.is_typing ? wsEvent.user_name : null);
    }
  }, [wsEvent]);

  const activeConv = convs.find((c) => c.id === activeId) || null;

  const startConversation = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newTitle.trim()) return;
    try {
      const created = await api<ChatConversation>('/api/chat/conversations', {
        method: 'POST',
        body: JSON.stringify({ title: newTitle.trim(), initial_message: `Hi IT Support, I need help with: ${newTitle.trim()}` }),
      });
      setNewTitle('');
      setCreating(false);
      await loadConvs(false);
      setActiveId(created.id);
      toast.push('Live chat session started');
    } catch (err: any) {
      toast.push(err.message, 'error');
    }
  };

  const sendMessage = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeId || !draft.trim()) return;
    const text = draft;
    setDraft('');
    try {
      await api(`/api/chat/conversations/${activeId}/messages`, {
        method: 'POST',
        body: JSON.stringify({ body: text, is_internal: isInternal, ask_ai: askAi && !staff }),
      });
      if (wsRef.current?.readyState === 1) {
        wsRef.current.send(JSON.stringify({ type: 'typing', conversation_id: activeId, is_typing: false }));
      }
      loadMessages(activeId);
      loadConvs(false);
    } catch (err: any) {
      toast.push(err.message, 'error');
    }
  };

  const handleTyping = (val: string) => {
    setDraft(val);
    if (wsRef.current?.readyState === 1 && activeId) {
      wsRef.current.send(JSON.stringify({ type: 'typing', conversation_id: activeId, is_typing: val.length > 0 }));
    }
  };

  const convertToIncident = async () => {
    if (!activeId) return;
    try {
      const inc = await api(`/api/chat/conversations/${activeId}/convert-to-incident`, { method: 'POST' });
      toast.push(`Converted to incident ${inc.number}`);
      await loadConvs(false);
      await loadMessages(activeId);
      onOpenIncident(inc.id);
    } catch (err: any) {
      toast.push(err.message, 'error');
    }
  };

  const escalateChat = async () => {
    if (!activeId) return;
    try {
      await api(`/api/chat/conversations/${activeId}/escalate`, { method: 'POST' });
      toast.push('Chat escalated to next support tier', 'info');
      await loadConvs(false);
      await loadMessages(activeId);
    } catch (err: any) {
      toast.push(err.message, 'error');
    }
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold text-slate-900 dark:text-white">Live IT Support Chat</h1>
          <p className="text-xs text-slate-500">Real-time WebSocket messaging with AI assist, typing indicators, internal notes & instant chat-to-ticket conversion.</p>
        </div>
        <button onClick={() => setCreating(true)} className="btn-primary text-xs"><Plus className="w-4 h-4" /> Start New Chat</button>
      </div>

      {creating && (
        <form onSubmit={startConversation} className="card-surface p-4 flex flex-wrap items-center gap-2">
          <input className="input-field flex-1 min-w-[220px] py-1.5 text-xs" placeholder="Briefly describe what you need help with..." value={newTitle} onChange={(e) => setNewTitle(e.target.value)} autoFocus />
          <button type="submit" className="btn-primary py-1.5 text-xs">Begin Chat</button>
          <button type="button" onClick={() => setCreating(false)} className="btn-secondary py-1.5 text-xs">Cancel</button>
        </form>
      )}

      <div className="card-surface grid grid-cols-1 lg:grid-cols-3 h-[68vh] min-h-[460px] overflow-hidden">
        {/* Conversation list */}
        <div className="border-b lg:border-b-0 lg:border-r border-slate-200 dark:border-slate-800 flex flex-col overflow-hidden">
          <div className="px-4 py-3 border-b border-slate-100 dark:border-slate-800 text-xs font-semibold text-slate-500 uppercase tracking-wider">
            Conversations ({convs.length})
          </div>
          <div className="flex-1 overflow-y-auto divide-y divide-slate-100 dark:divide-slate-800">
            {convs.map((c) => {
              const active = c.id === activeId;
              return (
                <button key={c.id} onClick={() => setActiveId(c.id)} className={`w-full p-3.5 text-left transition flex items-start gap-3 ${active ? 'bg-blue-50/70 dark:bg-blue-950/40' : 'hover:bg-slate-50 dark:hover:bg-slate-800/40'}`}>
                  <Avatar name={staff ? c.requester_name : (c.agent_name || 'IT')} color={staff ? c.requester_color : '#059669'} size="sm" status={c.agent_availability || 'online'} />
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-semibold text-slate-900 dark:text-white truncate">{c.title}</span>
                      <span className="text-[10px] text-slate-400 shrink-0">{timeAgo(c.updated_at)}</span>
                    </div>
                    <p className="text-[11px] text-slate-500 truncate mt-0.5">{c.last_message || 'No messages yet'}</p>
                    <div className="flex items-center gap-1.5 mt-1">
                      <span className="text-[10px] font-medium px-1.5 py-0.5 rounded bg-slate-100 dark:bg-slate-800 text-slate-500">{c.escalation_level}</span>
                      {c.incident_number && <span className="text-[10px] font-mono font-semibold text-blue-600">{c.incident_number}</span>}
                    </div>
                  </div>
                </button>
              );
            })}
            {convs.length === 0 && <p className="text-xs text-slate-400 text-center py-10">No conversations yet. Click “Start New Chat”.</p>}
          </div>
        </div>

        {/* Message thread */}
        <div className="lg:col-span-2 flex flex-col overflow-hidden">
          {!activeConv ? (
            <div className="flex-1 flex flex-col items-center justify-center text-slate-400 text-xs gap-2">
              <MessageSquare className="w-8 h-8 opacity-40" />
              Select a conversation or start a new live chat
            </div>
          ) : (
            <>
              <div className="px-4 py-3 border-b border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-2 bg-slate-50/60 dark:bg-slate-800/30">
                <div className="min-w-0">
                  <p className="text-sm font-semibold text-slate-900 dark:text-white truncate">{activeConv.title}</p>
                  <p className="text-[11px] text-slate-500">
                    {activeConv.requester_name} · Agent: {activeConv.agent_name || 'Auto-assigning'} · Tier {activeConv.escalation_level}
                  </p>
                </div>
                <div className="flex items-center gap-2">
                  {activeConv.incident_id ? (
                    <button onClick={() => onOpenIncident(activeConv.incident_id!)} className="btn-secondary py-1 px-2.5 text-xs text-blue-600">
                      <Ticket className="w-3.5 h-3.5" /> {activeConv.incident_number}
                    </button>
                  ) : (
                    <button onClick={convertToIncident} className="btn-secondary py-1 px-2.5 text-xs">
                      <Ticket className="w-3.5 h-3.5 text-blue-600" /> Convert to Incident
                    </button>
                  )}
                  {staff && (
                    <button onClick={escalateChat} className="btn-secondary py-1 px-2.5 text-xs text-amber-700 border-amber-300">
                      <ArrowUpRight className="w-3.5 h-3.5" /> Escalate
                    </button>
                  )}
                </div>
              </div>

              <div className="flex-1 overflow-y-auto p-4 space-y-3">
                {messages.map((m) => {
                  const isMine = m.sender_id === user?.id;
                  const isAi = m.sender_role === 'ai';
                  const isSys = m.sender_role === 'system';
                  if (isSys) {
                    return (
                      <div key={m.id} className="text-center">
                        <span className="inline-block text-[11px] px-3 py-1 rounded-full bg-slate-100 dark:bg-slate-800 text-slate-500">{m.body.replace(/\*\*/g, '')}</span>
                      </div>
                    );
                  }
                  return (
                    <div key={m.id} className={`flex flex-col ${isMine ? 'items-end' : 'items-start'}`}>
                      <div className={`max-w-[78%] rounded-2xl px-3.5 py-2.5 text-xs leading-relaxed ${
                        m.is_internal
                          ? 'bg-amber-50 dark:bg-amber-950/50 border border-amber-200 dark:border-amber-800 text-amber-900 dark:text-amber-100'
                          : isAi
                          ? 'bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800 text-slate-800 dark:text-slate-100'
                          : isMine
                          ? 'bg-blue-600 text-white'
                          : 'bg-slate-100 dark:bg-slate-800 text-slate-800 dark:text-slate-100'
                      }`}>
                        <div className="flex items-center gap-1.5 mb-1 text-[10px] opacity-80 font-semibold">
                          {isAi && <Sparkles className="w-3 h-3 text-emerald-600" />}
                          {m.is_internal ? <><Lock className="w-3 h-3" /> Internal Note — {m.sender_name}</> : m.sender_name}
                        </div>
                        <p className="whitespace-pre-wrap">{m.body.replace(/\*\*/g, '')}</p>
                        <div className="flex items-center justify-end gap-1 mt-1 text-[10px] opacity-70">
                          <span>{timeAgo(m.created_at)}</span>
                          {isMine && <CheckCheck className={`w-3 h-3 ${m.is_read ? 'text-sky-200' : 'opacity-60'}`} />}
                        </div>
                      </div>
                    </div>
                  );
                })}
                {typingUser && <p className="text-[11px] italic text-slate-400">{typingUser} is typing...</p>}
                <div ref={bottomRef} />
              </div>

              <form onSubmit={sendMessage} className="p-3 border-t border-slate-200 dark:border-slate-800 space-y-2">
                <div className="flex items-center justify-between px-1 text-[11px]">
                  {staff ? (
                    <label className="inline-flex items-center gap-1.5 font-medium text-amber-700 dark:text-amber-300 cursor-pointer">
                      <input type="checkbox" checked={isInternal} onChange={(e) => setIsInternal(e.target.checked)} />
                      <Lock className="w-3 h-3" /> Internal agent-only note
                    </label>
                  ) : (
                    <label className="inline-flex items-center gap-1.5 font-medium text-emerald-700 dark:text-emerald-300 cursor-pointer">
                      <input type="checkbox" checked={askAi} onChange={(e) => setAskAi(e.target.checked)} />
                      <Sparkles className="w-3 h-3" /> Instant AI Assistant reply
                    </label>
                  )}
                </div>
                <div className="flex items-center gap-2">
                  <input
                    className="input-field py-2 text-xs flex-1"
                    placeholder={isInternal ? 'Write internal agent note...' : 'Type your message...'}
                    value={draft}
                    onChange={(e) => handleTyping(e.target.value)}
                  />
                  <button type="submit" className="btn-primary py-2 px-3.5 text-xs">
                    <Send className="w-3.5 h-3.5" /> Send
                  </button>
                </div>
              </form>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
