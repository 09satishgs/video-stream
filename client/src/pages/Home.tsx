import React, { useCallback, useEffect, useState } from 'react';
import {
  Box,
  Button,
  CircularProgress,
  Fab,
  Menu,
  MenuItem,
  Stack,
  Tooltip,
  Typography,
} from '@mui/material';
import PlayArrowIcon from '@mui/icons-material/PlayArrow';
import FolderOpenIcon from '@mui/icons-material/FolderOpen';
import BookmarksIcon from '@mui/icons-material/Bookmarks';
import { apiFetch, withAuthToken } from '../api/client';
import { MediaCard } from '../components/Common/MediaCard';
import { BookmarkDialog } from '../components/Common/BookmarkDialog';
import { BookmarksModal } from '../components/Common/BookmarksModal';
import type {
  BookmarkCollection,
  ContinueWatchingItem,
  PinnedFolder,
  RecentVideoItem,
} from '../types/api';
import { formatDuration, formatRelativeTime } from '../utils/format';
import { COLORS } from '../theme';

interface HomeProps {
  onNavigate: (hash: string) => void;
}

function getFolderName(folderPath: string): string {
  const parts = folderPath.split('/').filter(Boolean);
  return parts[parts.length - 1] || folderPath;
}

type HomeMenuContext =
  | { kind: 'continue'; item: ContinueWatchingItem }
  | { kind: 'recent'; item: RecentVideoItem }
  | { kind: 'pin'; item: PinnedFolder };

export const Home: React.FC<HomeProps> = ({ onNavigate }) => {
  const [continueItems, setContinueItems] = useState<ContinueWatchingItem[]>([]);
  const [recentItems, setRecentItems] = useState<RecentVideoItem[]>([]);
  const [pins, setPins] = useState<PinnedFolder[]>([]);
  const [bookmarks, setBookmarks] = useState<BookmarkCollection[]>([]);
  const [loading, setLoading] = useState(true);
  const [bookmarksModalOpen, setBookmarksModalOpen] = useState(false);

  const [menuAnchor, setMenuAnchor] = useState<HTMLElement | null>(null);
  const [menuCtx, setMenuCtx] = useState<HomeMenuContext | null>(null);
  const [bookmarkTarget, setBookmarkTarget] = useState<{ path: string; title: string } | null>(null);

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const [contRes, recentRes, pinsRes, bmRes] = await Promise.all([
        apiFetch<{ items: ContinueWatchingItem[] }>('/playback/continue'),
        apiFetch<{ items: RecentVideoItem[] }>('/explorer/recent').catch(() => ({ items: [] })),
        apiFetch<{ pins: PinnedFolder[] }>('/explorer/pins'),
        apiFetch<{ collections: BookmarkCollection[] }>('/explorer/bookmarks').catch(() => ({
          collections: [],
        })),
      ]);
      setContinueItems(contRes.items);
      setRecentItems(recentRes.items);
      setPins(pinsRes.pins);
      setBookmarks(bmRes.collections);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  const hero = continueItems[0] ?? null;
  const heroPin = !hero && pins[0] ? pins[0] : null;

  const handleRemoveHistory = async (path: string) => {
    setMenuAnchor(null);
    await apiFetch(
      `/playback/history?path=${encodeURIComponent(path)}&includeProgress=true`,
      { method: 'DELETE' }
    );
    void loadData();
  };

  const handleUnpin = async (folderPath: string) => {
    setMenuAnchor(null);
    await apiFetch(`/explorer/pins?folderPath=${encodeURIComponent(folderPath)}`, {
      method: 'DELETE',
    });
    void loadData();
  };

  const handleRemoveBookmark = async (videoPath: string, collectionTitle: string) => {
    setMenuAnchor(null);
    await apiFetch(
      `/explorer/bookmarks?videoPath=${encodeURIComponent(videoPath)}&collectionTitle=${encodeURIComponent(
        collectionTitle
      )}`,
      { method: 'DELETE' }
    );
    void loadData();
  };

  if (loading) {
    return (
      <Box sx={{ display: 'flex', justifyContent: 'center', py: 6 }}>
        <CircularProgress size={28} />
      </Box>
    );
  }

  const renderHeroActions = () => {
    if (hero) {
      return (
        <>
          <Button
            variant="contained"
            startIcon={<PlayArrowIcon />}
            onClick={() => onNavigate(`#/play?path=${encodeURIComponent(hero.path)}`)}
          >
            Resume ({formatDuration(hero.positionSeconds)})
          </Button>
          <Button
            variant="outlined"
            startIcon={<FolderOpenIcon />}
            onClick={() =>
              onNavigate(`#/explorer?path=${encodeURIComponent(hero.folderPath)}`)
            }
          >
            Folder
          </Button>
        </>
      );
    }
    if (heroPin) {
      return (
        <Button
          variant="contained"
          startIcon={<FolderOpenIcon />}
          onClick={() =>
            onNavigate(`#/explorer?path=${encodeURIComponent(heroPin.folderPath)}`)
          }
        >
          Open Folder
        </Button>
      );
    }
    return null;
  };

  return (
    <Stack spacing={2}>
      {(hero || heroPin) && (
        <Box
          sx={{
            position: 'relative',
            borderRadius: 1.5,
            overflow: 'hidden',
            border: `1px solid ${COLORS.grayBorder}`,
            backgroundColor: COLORS.slateDark,
            minHeight: { xs: 180, md: 240 },
            display: 'flex',
            alignItems: 'flex-end',
          }}
        >
          {((hero && hero.thumbnailUrl) || (heroPin && heroPin.thumbnailUrl)) && (
            <Box
              component="img"
              src={withAuthToken(hero ? hero.thumbnailUrl : heroPin?.thumbnailUrl)}
              alt=""
              sx={{
                position: 'absolute',
                inset: 0,
                width: '100%',
                height: '100%',
                objectFit: 'cover',
                opacity: 0.35,
              }}
            />
          )}
          <Box
            sx={{
              position: 'relative',
              zIndex: 1,
              p: 2,
              width: '100%',
              background: 'linear-gradient(180deg, transparent 0%, rgba(10,10,12,0.92) 85%)',
            }}
          >
            <Typography variant="caption" sx={{ color: COLORS.grayMuted, fontWeight: 700 }}>
              {hero ? 'CONTINUE WATCHING' : 'PINNED FOLDER'}
            </Typography>
            <Typography variant="h5" sx={{ fontWeight: 800, mb: 1 }} noWrap>
              {hero ? hero.title : heroPin?.displayName}
            </Typography>
            <Stack direction="row" spacing={1}>
              {renderHeroActions()}
            </Stack>
          </Box>
        </Box>
      )}

      {continueItems.length > 0 && (
        <Box>
          <Typography variant="subtitle1" sx={{ fontWeight: 700, mb: 1 }}>
            Continue Watching
          </Typography>
          <Box
            sx={{
              display: 'grid',
              gridTemplateColumns: 'repeat(auto-fill, minmax(190px, 1fr))',
              gap: 1,
            }}
          >
            {continueItems.map((item) => {
              const pct =
                item.durationSeconds > 0
                  ? (item.positionSeconds / item.durationSeconds) * 100
                  : 0;
              const remaining = Math.max(0, item.durationSeconds - item.positionSeconds);
              return (
                <MediaCard
                  key={item.path}
                  type="video"
                  title={item.title}
                  subtitle={`${formatDuration(remaining)} left`}
                  thumbnailUrl={item.thumbnailUrl}
                  folderBadge={getFolderName(item.folderPath)}
                  progressPercent={pct}
                  onClick={() => onNavigate(`#/play?path=${encodeURIComponent(item.path)}`)}
                  onContextMenu={(e) => {
                    setMenuAnchor(e.currentTarget);
                    setMenuCtx({ kind: 'continue', item });
                  }}
                />
              );
            })}
          </Box>
        </Box>
      )}

      {recentItems.length > 0 && (
        <Box>
          <Typography variant="subtitle1" sx={{ fontWeight: 700, mb: 1 }}>
            Recently Added in Last Week
          </Typography>
          <Box
            sx={{
              display: 'grid',
              gridTemplateColumns: 'repeat(auto-fill, minmax(190px, 1fr))',
              gap: 1,
            }}
          >
            {recentItems.map((item) => (
              <MediaCard
                key={item.path}
                type="video"
                title={item.title}
                subtitle={`Added ${formatRelativeTime(item.createdAt)}`}
                thumbnailUrl={item.thumbnailUrl}
                folderBadge={item.folderName}
                onClick={() => onNavigate(`#/play?path=${encodeURIComponent(item.path)}`)}
                onContextMenu={(e) => {
                  setMenuAnchor(e.currentTarget);
                  setMenuCtx({ kind: 'recent', item });
                }}
              />
            ))}
          </Box>
        </Box>
      )}

      {pins.length > 0 && (
        <Box>
          <Typography variant="subtitle1" sx={{ fontWeight: 700, mb: 1 }}>
            Pinned Shortcuts
          </Typography>
          <Box
            sx={{
              display: 'grid',
              gridTemplateColumns: 'repeat(3, minmax(0, 1fr))',
              gap: 1.25,
              '& .MuiCard-root': {
                borderWidth: '1.5px',
                borderColor: COLORS.grayMuted,
                backgroundColor: COLORS.grayElevated,
                '&:hover': {
                  borderColor: COLORS.white,
                  backgroundColor: COLORS.grayHover,
                },
              },
            }}
          >
            {pins.map((pin) => (
              <MediaCard
                key={pin.folderPath}
                type="folder"
                title={pin.displayName}
                thumbnailUrl={pin.thumbnailUrl}
                folderBadge={getFolderName(pin.folderPath)}
                isPinned
                onClick={() =>
                  onNavigate(`#/explorer?path=${encodeURIComponent(pin.folderPath)}`)
                }
                onContextMenu={(e) => {
                  setMenuAnchor(e.currentTarget);
                  setMenuCtx({ kind: 'pin', item: pin });
                }}
              />
            ))}
          </Box>
        </Box>
      )}

      {continueItems.length === 0 &&
        recentItems.length === 0 &&
        pins.length === 0 && (
          <Box sx={{ textAlign: 'center', py: 6 }}>
            <Typography variant="body1" sx={{ color: COLORS.grayMuted, mb: 1.5 }}>
              No recent playback or pinned folders yet.
            </Typography>
            <Button variant="contained" onClick={() => onNavigate('#/explorer')}>
              Browse Media Explorer
            </Button>
          </Box>
        )}

      <Tooltip title="Bookmarks">
        <Fab
          size="medium"
          onClick={() => setBookmarksModalOpen(true)}
          sx={{
            position: 'fixed',
            bottom: { xs: 70, sm: 24 },
            right: 24,
            zIndex: 1050,
            backgroundColor: COLORS.white,
            color: COLORS.bgBlack,
            border: `1px solid ${COLORS.grayBorder}`,
            '&:hover': {
              backgroundColor: COLORS.whiteHover,
            },
          }}
        >
          <BookmarksIcon />
        </Fab>
      </Tooltip>

      <BookmarksModal
        open={bookmarksModalOpen}
        collections={bookmarks}
        onClose={() => setBookmarksModalOpen(false)}
        onNavigate={onNavigate}
        onRemoveBookmark={handleRemoveBookmark}
      />

      <Menu
        anchorEl={menuAnchor}
        open={Boolean(menuAnchor)}
        onClose={() => setMenuAnchor(null)}
      >
        {menuCtx?.kind === 'pin' && (
          <MenuItem
            onClick={() => {
              const targetPath = menuCtx.item.folderPath;
              setMenuAnchor(null);
              onNavigate(`#/explorer?path=${encodeURIComponent(targetPath)}`);
            }}
          >
            Open Folder
          </MenuItem>
        )}
        {menuCtx?.kind === 'pin' && (
          <MenuItem
            sx={{ color: COLORS.redDanger }}
            onClick={() => void handleUnpin(menuCtx.item.folderPath)}
          >
            Unpin
          </MenuItem>
        )}
        {menuCtx && menuCtx.kind !== 'pin' && (
          <MenuItem
            onClick={() => {
              const targetPath = menuCtx.item.path;
              setMenuAnchor(null);
              onNavigate(`#/play?path=${encodeURIComponent(targetPath)}`);
            }}
          >
            Play / Resume
          </MenuItem>
        )}
        {menuCtx && menuCtx.kind !== 'pin' && (
          <MenuItem
            onClick={() => {
              const targetPath = menuCtx.item.path;
              setMenuAnchor(null);
              onNavigate(`#/play?path=${encodeURIComponent(targetPath)}&start=0`);
            }}
          >
            Start from Beginning
          </MenuItem>
        )}
        {menuCtx && menuCtx.kind !== 'pin' && (
          <MenuItem
            onClick={() => {
              const folder = menuCtx.item.folderPath;
              setMenuAnchor(null);
              onNavigate(`#/explorer?path=${encodeURIComponent(folder)}`);
            }}
          >
            Open Containing Folder
          </MenuItem>
        )}
        {menuCtx && menuCtx.kind !== 'pin' && (
          <MenuItem
            onClick={() => {
              setBookmarkTarget({ path: menuCtx.item.path, title: menuCtx.item.title });
              setMenuAnchor(null);
            }}
          >
            Bookmark to...
          </MenuItem>
        )}
        {menuCtx?.kind === 'continue' && (
          <MenuItem
            sx={{ color: COLORS.redDanger }}
            onClick={() => handleRemoveHistory(menuCtx.item.path)}
          >
            Remove from History
          </MenuItem>
        )}
      </Menu>

      <BookmarkDialog
        open={Boolean(bookmarkTarget)}
        videoPath={bookmarkTarget?.path ?? null}
        videoTitle={bookmarkTarget?.title ?? ''}
        onClose={() => setBookmarkTarget(null)}
        onSaved={() => void loadData()}
      />
    </Stack>
  );
};
