import { useCallback, useState } from 'react';
import { apiFetch } from '../api/client';

export const SPIN_ICON_SX = {
  animation: 'spin 1s linear infinite',
  '@keyframes spin': {
    '0%': { transform: 'rotate(0deg)' },
    '100%': { transform: 'rotate(360deg)' },
  },
} as const;

export function useLayoutActions(onAfterGenerate?: () => void) {
  const [syncing, setSyncing] = useState(false);
  const [generatingThumbs, setGeneratingThumbs] = useState(false);

  const handleSync = useCallback(async () => {
    if (syncing) return;
    setSyncing(true);
    try {
      await apiFetch('/video/sync', { method: 'POST' });
    } catch {
      // error logged by DebugToast if enabled
    } finally {
      setSyncing(false);
    }
  }, [syncing]);

  const handleGenerateThumbnails = useCallback(async () => {
    if (generatingThumbs) return;
    setGeneratingThumbs(true);
    try {
      await apiFetch('/video/thumbnails/generate', { method: 'POST' });
    } catch {
      // ignore
    } finally {
      setGeneratingThumbs(false);
      onAfterGenerate?.();
    }
  }, [generatingThumbs, onAfterGenerate]);

  return {
    syncing,
    generatingThumbs,
    handleSync,
    handleGenerateThumbnails,
  };
}
