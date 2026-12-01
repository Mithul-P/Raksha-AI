import React, { createContext, useContext, useState, useEffect, useCallback, ReactNode } from 'react';
import { API_BASE } from '../lib/api';

export interface User {
  id: number;
  investigator_id: string;
  role: string;
  name: string;
  department: string;
}

type Status = 'checking' | 'waking' | 'ready' | 'offline';

interface AuthContextType {
  user: User | null;
  isAuthenticated: boolean;
  isLoading: boolean;
  status: Status;
  isGuest: boolean;
  login: (token: string, userData: User) => void;
  logout: () => void;
  continueAsGuest: () => Promise<boolean>;
  retry: () => void;
  getToken: () => string | null;
}

const AuthContext = createContext<AuthContextType | undefined>(undefined);

const TOKEN_KEY = 'auth_token';
// Set when someone signs out on purpose, so we don't sign them straight back in as a guest.
const SIGNED_OUT_KEY = 'raksha_signed_out';

function safeGet(store: Storage, key: string) {
  try { return store.getItem(key); } catch { return null; }
}
function safeSet(store: Storage, key: string, value: string | null) {
  try { value === null ? store.removeItem(key) : store.setItem(key, value); } catch { /* storage blocked */ }
}

/** The free Render instance sleeps when idle; the first request can take ~50 s while it boots. */
async function fetchWithWake(path: string, init: RequestInit, onSlow: () => void): Promise<Response> {
  const slowTimer = window.setTimeout(onSlow, 2500);
  const deadline = Date.now() + 120_000;
  try {
    for (;;) {
      try {
        const res = await fetch(API_BASE + path, init);
        if (res.status !== 502 && res.status !== 503 && res.status !== 504) return res;
      } catch { /* network error while the service boots */ }
      if (Date.now() > deadline) throw new Error('offline');
      onSlow();
      await new Promise(r => setTimeout(r, 3000));
    }
  } finally {
    window.clearTimeout(slowTimer);
  }
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [status, setStatus] = useState<Status>('checking');
  const [attempt, setAttempt] = useState(0);

  const markSlow = useCallback(() => setStatus(s => (s === 'checking' ? 'waking' : s)), []);

  const continueAsGuest = useCallback(async () => {
    try {
      const res = await fetchWithWake('/api/auth/guest', { method: 'POST' }, markSlow);
      if (!res.ok) return false;
      const data = await res.json();
      safeSet(localStorage, TOKEN_KEY, data.token);
      safeSet(sessionStorage, SIGNED_OUT_KEY, null);
      setUser(data.user);
      return true;
    } catch {
      return false;
    }
  }, [markSlow]);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      setStatus('checking');
      try {
        const token = safeGet(localStorage, TOKEN_KEY);
        if (token) {
          const res = await fetchWithWake('/api/auth/me', { headers: { Authorization: `Bearer ${token}` } }, markSlow);
          if (res.ok) {
            const data = await res.json();
            if (!cancelled) { setUser(data.user); setStatus('ready'); }
            return;
          }
          safeSet(localStorage, TOKEN_KEY, null);
        }
        if (!safeGet(sessionStorage, SIGNED_OUT_KEY)) {
          const cfg = await fetchWithWake('/api/auth/config', {}, markSlow).then(r => r.json()).catch(() => null);
          if (cfg?.demo_login_enabled) await continueAsGuest();
        }
        if (!cancelled) setStatus('ready');
      } catch {
        if (!cancelled) setStatus('offline');
      }
    })();
    return () => { cancelled = true; };
  }, [attempt, continueAsGuest, markSlow]);

  const login = (token: string, userData: User) => {
    safeSet(localStorage, TOKEN_KEY, token);
    safeSet(sessionStorage, SIGNED_OUT_KEY, null);
    setUser(userData);
  };

  const logout = async () => {
    const token = safeGet(localStorage, TOKEN_KEY);
    if (token) {
      fetch(API_BASE + '/api/auth/logout', { method: 'POST', headers: { Authorization: `Bearer ${token}` } }).catch(() => {});
    }
    safeSet(localStorage, TOKEN_KEY, null);
    safeSet(sessionStorage, SIGNED_OUT_KEY, '1');
    setUser(null);
  };

  const getToken = () => safeGet(localStorage, TOKEN_KEY);

  return (
    <AuthContext.Provider value={{
      user, isAuthenticated: !!user, isLoading: status === 'checking' || status === 'waking', status,
      isGuest: user?.investigator_id === 'guest',
      login, logout, continueAsGuest, retry: () => setAttempt(a => a + 1), getToken,
    }}>
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const context = useContext(AuthContext);
  if (context === undefined) {
    throw new Error('useAuth must be used within an AuthProvider');
  }
  return context;
}
