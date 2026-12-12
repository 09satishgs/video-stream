import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { STORAGE_KEYS } from '../api/client';

export type ForcedViewMode = 'auto' | 'web' | 'mobile' | 'tv';
export type ResolvedViewMode = 'web' | 'mobile' | 'tv';

interface ViewModeContextValue {
  forcedMode: ForcedViewMode;
  setForcedMode: (mode: ForcedViewMode) => void;
  resolvedMode: ResolvedViewMode;
}

const ViewModeContext = createContext<ViewModeContextValue | null>(null);

function detectAutoMode(): 'web' | 'mobile' {
  if (typeof window === 'undefined') return 'web';
  const ua = navigator.userAgent || '';
  const isMobileUa = /Android|webOS|iPhone|iPad|iPod|BlackBerry|IEMobile|Opera Mini/i.test(ua);
  return window.innerWidth < 768 || isMobileUa ? 'mobile' : 'web';
}

export const ViewModeProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [forcedMode, setForcedModeState] = useState<ForcedViewMode>(() => {
    const saved = localStorage.getItem(STORAGE_KEYS.FORCED_VIEW_MODE);
    if (saved === 'web' || saved === 'mobile' || saved === 'tv' || saved === 'auto') {
      return saved;
    }
    return 'auto';
  });

  const [autoMode, setAutoMode] = useState<'web' | 'mobile'>(() => detectAutoMode());

  useEffect(() => {
    const onResize = () => setAutoMode(detectAutoMode());
    window.addEventListener('resize', onResize);
    return () => window.removeEventListener('resize', onResize);
  }, []);

  const setForcedMode = useCallback((mode: ForcedViewMode) => {
    localStorage.setItem(STORAGE_KEYS.FORCED_VIEW_MODE, mode);
    setForcedModeState(mode);
  }, []);

  const resolvedMode: ResolvedViewMode = useMemo(() => {
    return forcedMode === 'auto' ? autoMode : forcedMode;
  }, [forcedMode, autoMode]);

  useEffect(() => {
    if (resolvedMode === 'tv') {
      document.body.classList.add('tv-mode-active');
    } else {
      document.body.classList.remove('tv-mode-active');
    }
  }, [resolvedMode]);

  return (
    <ViewModeContext.Provider value={{ forcedMode, setForcedMode, resolvedMode }}>
      {children}
    </ViewModeContext.Provider>
  );
};

export function useViewMode() {
  const ctx = useContext(ViewModeContext);
  if (!ctx) throw new Error('useViewMode must be used within ViewModeProvider');
  return ctx;
}
