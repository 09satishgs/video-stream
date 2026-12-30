import { useCallback, useEffect, useMemo, useState } from 'react';
import { apiFetch } from '../api/client';
import { useAuth } from '../context/AuthContext';
import { MEDIA_ITEM_TYPE, getErrorMessage } from '../constants';
import type { ExplorerItem } from '../types/api';

export type ExplorerSortBy = 'name' | 'size' | 'recent';

export function useExplorer(currentPath: string) {
  const { profile } = useAuth();
  const [items, setItems] = useState<ExplorerItem[]>([]);
  const [resolvedPath, setResolvedPath] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [searchQuery, setSearchQuery] = useState('');
  const [sortBy, setSortBy] = useState<ExplorerSortBy>('name');
  const [selectMode, setSelectMode] = useState(false);
  const [selectedPaths, setSelectedPaths] = useState<Set<string>>(new Set());

  const loadDirectory = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const qs = currentPath ? `?path=${encodeURIComponent(currentPath)}` : '';
      const res = await apiFetch<{ currentPath: string | null; items: ExplorerItem[] }>(
        `/explorer${qs}`
      );
      setResolvedPath(res.currentPath);
      setItems(res.items);
      setSelectedPaths(new Set());
    } catch (err) {
      setError(getErrorMessage(err, 'Failed to load directory'));
    } finally {
      setLoading(false);
    }
  }, [currentPath]);

  useEffect(() => {
    void loadDirectory();
  }, [loadDirectory]);

  const filteredItems = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const filtered = q
      ? items.filter((it) => it.name.toLowerCase().includes(q))
      : [...items];

    if (sortBy === 'name') return filtered;

    const folders = filtered.filter((i) => i.type === MEDIA_ITEM_TYPE.FOLDER);
    const videos = filtered.filter((i) => i.type === MEDIA_ITEM_TYPE.VIDEO);
    if (sortBy === 'size') {
      videos.sort((a, b) => (b.sizeBytes || 0) - (a.sizeBytes || 0));
    } else if (sortBy === 'recent') {
      videos.sort((a, b) => (b.modifiedAt || '').localeCompare(a.modifiedAt || ''));
    }
    return [...folders, ...videos];
  }, [items, searchQuery, sortBy]);

  const breadcrumbs = useMemo(() => {
    if (!resolvedPath) return [];
    const parts = resolvedPath.split('/').filter(Boolean);
    return parts.map((part, idx) => ({
      label: part,
      path: '/' + parts.slice(0, idx + 1).join('/'),
    }));
  }, [resolvedPath]);

  const parentHash = useMemo(() => {
    if (!resolvedPath) return null;
    const isAllowedRoot = profile?.allowedPaths.some((r) => r === resolvedPath);
    if (isAllowedRoot || breadcrumbs.length <= 1) {
      return '#/explorer';
    }
    const parentPath = breadcrumbs[breadcrumbs.length - 2]?.path;
    return parentPath ? `#/explorer?path=${encodeURIComponent(parentPath)}` : '#/explorer';
  }, [resolvedPath, profile?.allowedPaths, breadcrumbs]);

  const toggleSelect = useCallback((itemPath: string) => {
    setSelectedPaths((prev) => {
      const next = new Set(prev);
      if (next.has(itemPath)) next.delete(itemPath);
      else next.add(itemPath);
      return next;
    });
  }, []);

  const handleBulkPin = useCallback(
    async (pin: boolean) => {
      const folderItems = items.filter(
        (i) => i.type === MEDIA_ITEM_TYPE.FOLDER && selectedPaths.has(i.path)
      );
      for (const f of folderItems) {
        if (pin) {
          await apiFetch('/explorer/pins', {
            method: 'POST',
            body: JSON.stringify({ folderPath: f.path, displayName: f.name }),
          });
        } else {
          await apiFetch(`/explorer/pins?folderPath=${encodeURIComponent(f.path)}`, {
            method: 'DELETE',
          });
        }
      }
      setSelectMode(false);
      void loadDirectory();
    },
    [items, selectedPaths, loadDirectory]
  );

  const handleSinglePin = useCallback(
    async (item: ExplorerItem) => {
      if (item.isPinned) {
        await apiFetch(`/explorer/pins?folderPath=${encodeURIComponent(item.path)}`, {
          method: 'DELETE',
        });
      } else {
        await apiFetch('/explorer/pins', {
          method: 'POST',
          body: JSON.stringify({ folderPath: item.path, displayName: item.name }),
        });
      }
      void loadDirectory();
    },
    [loadDirectory]
  );

  return {
    items,
    filteredItems,
    resolvedPath,
    breadcrumbs,
    parentHash,
    loading,
    error,
    searchQuery,
    setSearchQuery,
    sortBy,
    setSortBy,
    selectMode,
    setSelectMode,
    selectedPaths,
    setSelectedPaths,
    toggleSelect,
    loadDirectory,
    handleBulkPin,
    handleSinglePin,
  };
}
