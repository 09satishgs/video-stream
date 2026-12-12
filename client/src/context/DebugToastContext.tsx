import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { registerDebugLogger, STORAGE_KEYS } from '../api/client';

interface DebugToastContextValue {
  enabled: boolean;
  setEnabled: (val: boolean) => void;
  messages: Array<{ id: number; text: string }>;
  log: (msg: string) => void;
  dismiss: (id: number) => void;
}

const DebugToastContext = createContext<DebugToastContextValue | null>(null);

export const DebugToastProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [enabled, setEnabledState] = useState<boolean>(
    () => localStorage.getItem(STORAGE_KEYS.DEBUG_TOAST) === 'true'
  );
  const [messages, setMessages] = useState<Array<{ id: number; text: string }>>([]);

  const setEnabled = useCallback((val: boolean) => {
    localStorage.setItem(STORAGE_KEYS.DEBUG_TOAST, val ? 'true' : 'false');
    setEnabledState(val);
  }, []);

  const log = useCallback(
    (text: string) => {
      if (!enabled) return;
      const id = Date.now() + Math.random();
      setMessages((prev) => [...prev.slice(-4), { id, text }]);
      setTimeout(() => {
        setMessages((prev) => prev.filter((m) => m.id !== id));
      }, 4500);
    },
    [enabled]
  );

  const dismiss = useCallback((id: number) => {
    setMessages((prev) => prev.filter((m) => m.id !== id));
  }, []);

  useEffect(() => {
    registerDebugLogger(log);
    return () => registerDebugLogger(null);
  }, [log]);

  return (
    <DebugToastContext.Provider value={{ enabled, setEnabled, messages, log, dismiss }}>
      {children}
    </DebugToastContext.Provider>
  );
};

export function useDebugToast() {
  const ctx = useContext(DebugToastContext);
  if (!ctx) throw new Error('useDebugToast must be used within DebugToastProvider');
  return ctx;
}
