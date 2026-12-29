import React, { createContext, useContext, useEffect, useState } from 'react';
import { api, getToken, setToken } from '../api';
import { MetaData, User } from '../types';

interface AuthContextValue {
  user: User | null;
  meta: MetaData | null;
  loading: boolean;
  login: (email: string, password: string) => Promise<User>;
  logout: () => void;
  refreshMeta: () => Promise<void>;
  setAvailability: (status: 'online' | 'away' | 'busy' | 'offline') => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [meta, setMeta] = useState<MetaData | null>(null);
  const [loading, setLoading] = useState(true);

  const refreshMeta = async () => {
    try {
      const m = await api<MetaData>('/api/meta');
      setMeta(m);
    } catch {
      // ignore
    }
  };

  useEffect(() => {
    const init = async () => {
      if (!getToken()) {
        setLoading(false);
        return;
      }
      try {
        const res = await api<{ user: User }>('/api/auth/me');
        setUser(res.user);
        await refreshMeta();
      } catch {
        setToken(null);
      } finally {
        setLoading(false);
      }
    };
    init();

    const onLogout = () => {
      setUser(null);
      setMeta(null);
    };
    window.addEventListener('nexusdesk:logout', onLogout);
    return () => window.removeEventListener('nexusdesk:logout', onLogout);
  }, []);

  const login = async (email: string, password: string) => {
    const res = await api<{ token: string; user: User }>('/api/auth/login', {
      method: 'POST',
      body: JSON.stringify({ email, password }),
    });
    setToken(res.token);
    setUser(res.user);
    await refreshMeta();
    return res.user;
  };

  const logout = () => {
    setToken(null);
    setUser(null);
    setMeta(null);
  };

  const setAvailability = async (availability: 'online' | 'away' | 'busy' | 'offline') => {
    await api('/api/auth/availability', { method: 'PUT', body: JSON.stringify({ availability }) });
    setUser((prev) => (prev ? { ...prev, availability } : null));
  };

  return (
    <AuthContext.Provider value={{ user, meta, loading, login, logout, refreshMeta, setAvailability }}>
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be inside AuthProvider');
  return ctx;
}
