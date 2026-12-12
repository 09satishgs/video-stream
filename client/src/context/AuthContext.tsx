import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { apiFetch, STORAGE_KEYS } from '../api/client';
import type { AuthenticatedProfile } from '../types/api';

interface AuthContextValue {
  profile: AuthenticatedProfile | null;
  token: string | null;
  isLoading: boolean;
  login: (profileId: string, pin?: string, deviceLabel?: string) => Promise<void>;
  logout: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export const AuthProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [token, setToken] = useState<string | null>(() =>
    localStorage.getItem(STORAGE_KEYS.SESSION_TOKEN)
  );
  const [profile, setProfile] = useState<AuthenticatedProfile | null>(() => {
    const cached = localStorage.getItem(STORAGE_KEYS.ACTIVE_PROFILE);
    if (!cached) return null;
    try {
      return JSON.parse(cached) as AuthenticatedProfile;
    } catch {
      return null;
    }
  });
  const [isLoading, setIsLoading] = useState<boolean>(Boolean(token));

  useEffect(() => {
    if (!token) {
      setIsLoading(false);
      return;
    }
    let cancelled = false;
    apiFetch<{ profile: AuthenticatedProfile }>('/auth/me')
      .then((res) => {
        if (cancelled) return;
        setProfile(res.profile);
        localStorage.setItem(STORAGE_KEYS.ACTIVE_PROFILE, JSON.stringify(res.profile));
      })
      .catch(() => {
        if (cancelled) return;
        localStorage.removeItem(STORAGE_KEYS.SESSION_TOKEN);
        localStorage.removeItem(STORAGE_KEYS.ACTIVE_PROFILE);
        setToken(null);
        setProfile(null);
      })
      .finally(() => {
        if (!cancelled) setIsLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [token]);

  const login = useCallback(async (profileId: string, pin?: string, deviceLabel?: string) => {
    const res = await apiFetch<{ token: string; profile: AuthenticatedProfile }>('/auth/login', {
      method: 'POST',
      body: JSON.stringify({ profileId, pin, deviceLabel }),
    });
    localStorage.setItem(STORAGE_KEYS.SESSION_TOKEN, res.token);
    localStorage.setItem(STORAGE_KEYS.ACTIVE_PROFILE, JSON.stringify(res.profile));
    setToken(res.token);
    setProfile(res.profile);
  }, []);

  const logout = useCallback(async () => {
    try {
      await apiFetch('/auth/logout', { method: 'POST' });
    } catch {
      // ignore logout error
    }
    localStorage.removeItem(STORAGE_KEYS.SESSION_TOKEN);
    localStorage.removeItem(STORAGE_KEYS.ACTIVE_PROFILE);
    setToken(null);
    setProfile(null);
  }, []);

  return (
    <AuthContext.Provider value={{ profile, token, isLoading, login, logout }}>
      {children}
    </AuthContext.Provider>
  );
};

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used within AuthProvider');
  return ctx;
}
