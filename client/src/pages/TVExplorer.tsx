import React, { useState } from 'react';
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
import ArrowBackIcon from '@mui/icons-material/ArrowBack';
import SearchIcon from '@mui/icons-material/Search';
import PushPinIcon from '@mui/icons-material/PushPin';
import { MEDIA_ITEM_TYPE } from '../constants';
import { useExplorer, type ExplorerSortBy } from '../hooks/useExplorer';
import { MediaCard } from '../components/Common/MediaCard';
import { ThumbnailDialog } from '../components/Common/ThumbnailDialog';
import { BookmarkDialog } from '../components/Common/BookmarkDialog';
import { ShortcutBadge, useRemoteAction } from '../tv/RemoteShortcutContext';
import type { ExplorerItem } from '../types/api';
import { formatBytes } from '../utils/format';
import { COLORS } from '../theme';

interface TVExplorerProps {
  currentPath: string;
  onNavigate: (hash: string) => void;
}

export const TVExplorer: React.FC<TVExplorerProps> = ({ currentPath, onNavigate }) => {
  const {
    filteredItems,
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
  } = useExplorer(currentPath);

  const [menuAnchor, setMenuAnchor] = useState<HTMLElement | null>(null);
  const [menuItem, setMenuItem] = useState<ExplorerItem | null>(null);
  const [thumbTarget, setThumbTarget] = useState<ExplorerItem | null>(null);
  const [bookmarkTarget, setBookmarkTarget] = useState<ExplorerItem | null>(null);

  const goParent = parentHash ? () => onNavigate(parentHash) : null;
  useRemoteAction('Explorer_Back', goParent);
  useRemoteAction('NAV_BACK', goParent);

  const renderExplorerContent = () => {
    if (loading) {
      return (
        <Box sx={{ display: 'flex', justifyContent: 'center', py: 8 }}>
          <CircularProgress size={36} />
        </Box>
      );
    }
    if (error) {
      return (
        <Typography color="error" variant="body1">
          {error}
        </Typography>
      );
    }
    if (filteredItems.length === 0) {
      return (
        <Typography variant="body1" sx={{ color: COLORS.grayMuted, py: 6, textAlign: 'center' }}>
          No items found.
        </Typography>
      );
    }
    return (
      <Box
        sx={{
          display: 'grid',
          gridTemplateColumns: 'repeat(auto-fill, minmax(240px, 1fr))',
          gap: 1.5,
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
              tvMode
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
                  if (isFolder) toggleSelect(item.path);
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
    <Stack spacing={1.75}>
      <Stack direction="row" spacing={1.5} alignItems="center" justifyContent="space-between" flexWrap="wrap">
        <Stack direction="row" spacing={1.25} alignItems="center">
          {parentHash && (
            <Button
              size="large"
              variant="outlined"
              startIcon={<ArrowBackIcon />}
              onClick={() => onNavigate(parentHash)}
              sx={{ minHeight: 46, px: 2, fontSize: '1rem' }}
            >
              Back
              <ShortcutBadge varName="Explorer_Back" />
            </Button>
          )}
          <Breadcrumbs sx={{ color: COLORS.grayMuted }}>
            <Link
              underline="hover"
              color="inherit"
              sx={{ cursor: 'pointer', fontSize: '1rem' }}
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
                  sx={{ cursor: 'pointer', fontSize: '1rem', fontWeight: isLast ? 700 : 400 }}
                  onClick={() =>
                    onNavigate(`#/explorer?path=${encodeURIComponent(bc.path)}`)
                  }
                >
                  {bc.label}
                </Link>
              );
            })}
          </Breadcrumbs>
        </Stack>

        <Stack direction="row" spacing={1} alignItems="center">
          <TextField
            size="medium"
            placeholder="Filter..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            sx={{ width: 220 }}
            slotProps={{
              htmlInput: {
                tabIndex: -1,
                'data-tv-unfocusable': 'true',
              },
              input: {
                startAdornment: (
                  <InputAdornment position="start">
                    <SearchIcon />
                  </InputAdornment>
                ),
              },
            }}
          />
          <Select
            size="medium"
            value={sortBy}
            onChange={(e) => setSortBy(e.target.value as ExplorerSortBy)}
            sx={{ fontSize: '0.95rem', minWidth: 110 }}
          >
            <MenuItem value="name">Name</MenuItem>
            <MenuItem value="size">Size</MenuItem>
            <MenuItem value="recent">Recent</MenuItem>
          </Select>
        </Stack>
      </Stack>

      {selectMode && (
        <Stack direction="row" spacing={1.25} alignItems="center" sx={{ p: 1.25, backgroundColor: COLORS.slateSurface, borderRadius: 1 }}>
          <Typography variant="body2" sx={{ flex: 1 }}>
            {selectedPaths.size} folder{selectedPaths.size === 1 ? '' : 's'} selected
          </Typography>
          <Button
            size="large"
            variant="contained"
            startIcon={<PushPinIcon />}
            disabled={selectedPaths.size === 0}
            onClick={() => void handleBulkPin(true)}
          >
            Pin Folders
          </Button>
          <Button
            size="large"
            variant="outlined"
            disabled={selectedPaths.size === 0}
            onClick={() => void handleBulkPin(false)}
          >
            Unpin
          </Button>
          <Button
            size="large"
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
        {menuItem?.type === MEDIA_ITEM_TYPE.FOLDER && (
          <MenuItem
            sx={{ minHeight: 46, fontSize: '1rem' }}
            onClick={() => {
              if (!menuItem) return;
              setMenuAnchor(null);
              void handleSinglePin(menuItem);
            }}
          >
            {menuItem.isPinned ? 'Unpin Folder' : 'Pin Folder to Home'}
          </MenuItem>
        )}
        {menuItem?.type === MEDIA_ITEM_TYPE.FOLDER && (
          <MenuItem
            sx={{ minHeight: 46, fontSize: '1rem' }}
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
        {menuItem?.type === MEDIA_ITEM_TYPE.VIDEO && (
          <MenuItem
            sx={{ minHeight: 46, fontSize: '1rem' }}
            onClick={() => {
              if (!menuItem) return;
              setMenuAnchor(null);
              onNavigate(`#/play?path=${encodeURIComponent(menuItem.path)}&start=0`);
            }}
          >
            Play from Beginning
          </MenuItem>
        )}
        {menuItem?.type === MEDIA_ITEM_TYPE.VIDEO && (
          <MenuItem
            sx={{ minHeight: 46, fontSize: '1rem' }}
            onClick={() => {
              setBookmarkTarget(menuItem);
              setMenuAnchor(null);
            }}
          >
            Bookmark to...
          </MenuItem>
        )}
        <MenuItem
          sx={{ minHeight: 46, fontSize: '1rem' }}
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
