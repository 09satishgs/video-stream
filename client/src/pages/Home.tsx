import React, { useCallback, useEffect, useState } from 'react';
import {
  Box,
  Button,
  CircularProgress,
  Menu,
  MenuItem,
  Stack,
  Typography,
} from '@mui/material';
import PlayArrowIcon from '@mui/icons-material/PlayArrow';
import FolderOpenIcon from '@mui/icons-material/FolderOpen';
import { apiFetch, withAuthToken } from '../api/client';
import { MediaCard } from '../components/Common/MediaCard';
import type { ContinueWatchingItem, PinnedFolder } from '../types/api';
import { formatDuration } from '../utils/format';
import { COLORS } from '../theme';

interface HomeProps {
  onNavigate: (hash: string) => void;
}

export const Home: React.FC<HomeProps> = ({ onNavigate }) => {
  const [continueItems, setContinueItems] = useState<ContinueWatchingItem[]>([]);
  const [pins, setPins] = useState<PinnedFolder[]>([]);
  const [loading, setLoading] = useState(true);

  const [menuAnchor, setMenuAnchor] = useState<HTMLElement | null>(null);
  const [menuItem, setMenuItem] = useState<ContinueWatchingItem | null>(null);

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const [contRes, pinsRes] = await Promise.all([
        apiFetch<{ items: ContinueWatchingItem[] }>('/playback/continue'),
        apiFetch<{ pins: PinnedFolder[] }>('/explorer/pins'),
      ]);
      setContinueItems(contRes.items);
      setPins(pinsRes.pins);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  const hero = continueItems[0] ?? null;
  const heroPin = !hero && pins[0] ? pins[0] : null;

  const handleRemoveHistory = async (item: ContinueWatchingItem) => {
    setMenuAnchor(null);
    await apiFetch(
      `/playback/history?path=${encodeURIComponent(item.path)}&includeProgress=true`,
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
              {hero ? (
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
              ) : heroPin ? (
                <Button
                  variant="contained"
                  startIcon={<FolderOpenIcon />}
                  onClick={() =>
                    onNavigate(`#/explorer?path=${encodeURIComponent(heroPin.folderPath)}`)
                  }
                >
                  Open Folder
                </Button>
              ) : null}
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
                  progressPercent={pct}
                  onClick={() => onNavigate(`#/play?path=${encodeURIComponent(item.path)}`)}
                  onContextMenu={(e) => {
                    setMenuAnchor(e.currentTarget);
                    setMenuItem(item);
                  }}
                />
              );
            })}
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
              gridTemplateColumns: 'repeat(auto-fill, minmax(170px, 1fr))',
              gap: 1,
            }}
          >
            {pins.map((pin) => (
              <MediaCard
                key={pin.folderPath}
                type="folder"
                title={pin.displayName}
                thumbnailUrl={pin.thumbnailUrl}
                isPinned
                onClick={() =>
                  onNavigate(`#/explorer?path=${encodeURIComponent(pin.folderPath)}`)
                }
              />
            ))}
          </Box>
        </Box>
      )}

      {continueItems.length === 0 && pins.length === 0 && (
        <Box sx={{ textAlign: 'center', py: 6 }}>
          <Typography variant="body1" sx={{ color: COLORS.grayMuted, mb: 1.5 }}>
            No recent playback or pinned folders yet.
          </Typography>
          <Button variant="contained" onClick={() => onNavigate('#/explorer')}>
            Browse Media Explorer
          </Button>
        </Box>
      )}

      <Menu
        anchorEl={menuAnchor}
        open={Boolean(menuAnchor)}
        onClose={() => setMenuAnchor(null)}
      >
        <MenuItem
          onClick={() => {
            if (!menuItem) return;
            setMenuAnchor(null);
            onNavigate(`#/play?path=${encodeURIComponent(menuItem.path)}`);
          }}
        >
          Play / Resume
        </MenuItem>
        <MenuItem
          onClick={() => {
            if (!menuItem) return;
            setMenuAnchor(null);
            onNavigate(`#/play?path=${encodeURIComponent(menuItem.path)}&start=0`);
          }}
        >
          Start from Beginning
        </MenuItem>
        <MenuItem
          onClick={() => {
            if (!menuItem) return;
            setMenuAnchor(null);
            onNavigate(`#/explorer?path=${encodeURIComponent(menuItem.folderPath)}`);
          }}
        >
          Open Containing Folder
        </MenuItem>
        <MenuItem
          sx={{ color: COLORS.redDanger }}
          onClick={() => menuItem && handleRemoveHistory(menuItem)}
        >
          Remove from History
        </MenuItem>
      </Menu>
    </Stack>
  );
};
