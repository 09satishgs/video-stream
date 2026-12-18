import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Box,
  Breadcrumbs,
  Button,
  CircularProgress,
  InputAdornment,
  Link,
  Menu,
  MenuItem,
  Select,
  Stack,
  TextField,
  Typography,
} from '@mui/material';
import SearchIcon from '@mui/icons-material/Search';
import PushPinIcon from '@mui/icons-material/PushPin';
import { apiFetch } from '../api/client';
import { MEDIA_ITEM_TYPE } from '../constants';
import { MediaCard } from '../components/Common/MediaCard';
import { ThumbnailDialog } from '../components/Common/ThumbnailDialog';
import { BookmarkDialog } from '../components/Common/BookmarkDialog';
import type { ExplorerItem } from '../types/api';
import { formatBytes } from '../utils/format';
import { COLORS } from '../theme';

interface ExplorerProps {
  currentPath: string;
  onNavigate: (hash: string) => void;
}

export const Explorer: React.FC<ExplorerProps> = ({ currentPath, onNavigate }) => {
  const [items, setItems] = useState<ExplorerItem[]>([]);
  const [resolvedPath, setResolvedPath] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [searchQuery, setSearchQuery] = useState('');
  const [sortBy, setSortBy] = useState<'name' | 'size' | 'recent'>('name');
  const [selectMode, setSelectMode] = useState(false);
  const [selectedPaths, setSelectedPaths] = useState<Set<string>>(new Set());

  const [menuAnchor, setMenuAnchor] = useState<HTMLElement | null>(null);
  const [menuItem, setMenuItem] = useState<ExplorerItem | null>(null);
  const [thumbTarget, setThumbTarget] = useState<ExplorerItem | null>(null);
  const [bookmarkTarget, setBookmarkTarget] = useState<ExplorerItem | null>(null);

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
      setError(err instanceof Error ? err.message : 'Failed to load directory');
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
      videos.sort((a, b) =>
        (b.modifiedAt || '').localeCompare(a.modifiedAt || '')
      );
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

  const toggleSelect = (itemPath: string) => {
    setSelectedPaths((prev) => {
      const next = new Set(prev);
      if (next.has(itemPath)) next.delete(itemPath);
      else next.add(itemPath);
      return next;
    });
  };

  const handleBulkPin = async (pin: boolean) => {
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
  };

  const handleSinglePin = async (item: ExplorerItem) => {
    setMenuAnchor(null);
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
  };

  const renderExplorerContent = () => {
    if (loading) {
      return (
        <Box sx={{ display: 'flex', justifyContent: 'center', py: 6 }}>
          <CircularProgress size={28} />
        </Box>
      );
    }
    if (error) {
      return (
        <Typography color="error" variant="body2">
          {error}
        </Typography>
      );
    }
    if (filteredItems.length === 0) {
      return (
        <Typography variant="body2" sx={{ color: COLORS.grayMuted, py: 4, textAlign: 'center' }}>
          No items found.
        </Typography>
      );
    }
    return (
      <Box
        sx={{
          display: 'grid',
          gridTemplateColumns: 'repeat(auto-fill, minmax(185px, 1fr))',
          gap: 1,
        }}
      >
        {filteredItems.map((item) => {
          const pct =
            item.progress && item.progress.durationSeconds > 0
              ? (item.progress.positionSeconds / item.progress.durationSeconds) * 100
              : 0;
          const isFolder = item.type === MEDIA_ITEM_TYPE.FOLDER;
          return (
            <MediaCard
              key={item.path}
              type={item.type}
              title={item.name}
              subtitle={item.type === MEDIA_ITEM_TYPE.VIDEO ? formatBytes(item.sizeBytes) : undefined}
              thumbnailUrl={item.thumbnailUrl}
              isPinned={item.isPinned}
              progressPercent={pct}
              selectable={selectMode && isFolder}
              selected={isFolder && selectedPaths.has(item.path)}
              onClick={() => {
                if (selectMode) {
                  if (isFolder) {
                    toggleSelect(item.path);
                  }
                  return;
                }
                if (isFolder) {
                  onNavigate(`#/explorer?path=${encodeURIComponent(item.path)}`);
                } else {
                  onNavigate(`#/play?path=${encodeURIComponent(item.path)}`);
                }
              }}
              onContextMenu={(e) => {
                setMenuAnchor(e.currentTarget);
                setMenuItem(item);
              }}
            />
          );
        })}
      </Box>
    );
  };

  return (
    <Stack spacing={1.25}>
      <Stack
        direction={{ xs: 'column', sm: 'row' }}
        spacing={1}
        alignItems={{ xs: 'stretch', sm: 'center' }}
        justifyContent="space-between"
      >
        <Breadcrumbs sx={{ color: COLORS.grayMuted }}>
          <Link
            underline="hover"
            color="inherit"
            sx={{ cursor: 'pointer', fontSize: '0.85rem' }}
            onClick={() => onNavigate('#/explorer')}
          >
            Roots
          </Link>
          {breadcrumbs.map((bc, idx) => {
            const isLast = idx === breadcrumbs.length - 1;
            return (
              <Link
                key={bc.path}
                underline="hover"
                color={isLast ? COLORS.white : 'inherit'}
                sx={{ cursor: 'pointer', fontSize: '0.85rem', fontWeight: isLast ? 700 : 400 }}
                onClick={() =>
                  onNavigate(`#/explorer?path=${encodeURIComponent(bc.path)}`)
                }
              >
                {bc.label}
              </Link>
            );
          })}
        </Breadcrumbs>

        <Stack direction="row" spacing={0.75} alignItems="center">
          <TextField
            size="small"
            placeholder="Filter..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            sx={{ width: { xs: 130, sm: 180 } }}
            slotProps={{
              input: {
                startAdornment: (
                  <InputAdornment position="start">
                    <SearchIcon fontSize="small" />
                  </InputAdornment>
                ),
              },
            }}
          />
          <Select
            size="small"
            value={sortBy}
            onChange={(e) => setSortBy(e.target.value as 'name' | 'size' | 'recent')}
            sx={{ fontSize: '0.8rem' }}
          >
            <MenuItem value="name">Name</MenuItem>
            <MenuItem value="size">Size</MenuItem>
            <MenuItem value="recent">Recent</MenuItem>
          </Select>
        </Stack>
      </Stack>

      {selectMode && (
        <Stack direction="row" spacing={1} alignItems="center" sx={{ p: 0.75, backgroundColor: COLORS.slateSurface, borderRadius: 1 }}>
          <Typography variant="caption" sx={{ flex: 1 }}>
            {selectedPaths.size} folder{selectedPaths.size === 1 ? '' : 's'} selected
          </Typography>
          <Button
            variant="contained"
            startIcon={<PushPinIcon fontSize="small" />}
            disabled={selectedPaths.size === 0}
            onClick={() => handleBulkPin(true)}
          >
            Pin Folders
          </Button>
          <Button
            variant="outlined"
            disabled={selectedPaths.size === 0}
            onClick={() => handleBulkPin(false)}
          >
            Unpin
          </Button>
          <Button
            variant="outlined"
            onClick={() => {
              setSelectMode(false);
              setSelectedPaths(new Set());
            }}
          >
            Cancel
          </Button>
        </Stack>
      )}

      {renderExplorerContent()}

      <Menu
        anchorEl={menuAnchor}
        open={Boolean(menuAnchor)}
        onClose={() => setMenuAnchor(null)}
      >
        {menuItem?.type === 'folder' && (
          <MenuItem onClick={() => menuItem && handleSinglePin(menuItem)}>
            {menuItem.isPinned ? 'Unpin Folder' : 'Pin Folder to Home'}
          </MenuItem>
        )}
        {menuItem?.type === 'folder' && (
          <MenuItem
            onClick={() => {
              if (!menuItem) return;
              setSelectMode(true);
              setSelectedPaths(new Set([menuItem.path]));
              setMenuAnchor(null);
            }}
          >
            Select Folders
          </MenuItem>
        )}
        {menuItem?.type === 'video' && (
          <MenuItem
            onClick={() => {
              if (!menuItem) return;
              setMenuAnchor(null);
              onNavigate(`#/play?path=${encodeURIComponent(menuItem.path)}&start=0`);
            }}
          >
            Play from Beginning
          </MenuItem>
        )}
        {menuItem?.type === 'video' && (
          <MenuItem
            onClick={() => {
              setBookmarkTarget(menuItem);
              setMenuAnchor(null);
            }}
          >
            Bookmark to...
          </MenuItem>
        )}
        <MenuItem
          onClick={() => {
            setThumbTarget(menuItem);
            setMenuAnchor(null);
          }}
        >
          Set Custom Thumbnail
        </MenuItem>
      </Menu>

      <ThumbnailDialog
        open={Boolean(thumbTarget)}
        targetPath={thumbTarget?.path ?? null}
        targetName={thumbTarget?.name ?? ''}
        onClose={() => setThumbTarget(null)}
        onSaved={() => void loadDirectory()}
      />

      <BookmarkDialog
        open={Boolean(bookmarkTarget)}
        videoPath={bookmarkTarget?.path ?? null}
        videoTitle={bookmarkTarget?.name ?? ''}
        onClose={() => setBookmarkTarget(null)}
      />
    </Stack>
  );
};
