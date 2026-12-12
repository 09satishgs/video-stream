import React, { useCallback, useEffect, useState } from 'react';
import {
  Box,
  Button,
  CircularProgress,
  IconButton,
  LinearProgress,
  Paper,
  Stack,
  Typography,
} from '@mui/material';
import DeleteIcon from '@mui/icons-material/Delete';
import PlayArrowIcon from '@mui/icons-material/PlayArrow';
import FolderOpenIcon from '@mui/icons-material/FolderOpen';
import { apiFetch, withAuthToken } from '../api/client';
import type { WatchHistoryItem } from '../types/api';
import { formatDuration, formatRelativeTime } from '../utils/format';
import { COLORS } from '../theme';

interface HistoryProps {
  onNavigate: (hash: string) => void;
}

export const History: React.FC<HistoryProps> = ({ onNavigate }) => {
  const [items, setItems] = useState<WatchHistoryItem[]>([]);
  const [loading, setLoading] = useState(true);

  const loadHistory = useCallback(async () => {
    setLoading(true);
    try {
      const res = await apiFetch<{ items: WatchHistoryItem[] }>('/playback/history');
      setItems(res.items);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadHistory();
  }, [loadHistory]);

  const handleDeleteOne = async (path: string) => {
    await apiFetch(`/playback/history?path=${encodeURIComponent(path)}`, {
      method: 'DELETE',
    });
    void loadHistory();
  };

  const handleClearAll = async () => {
    await apiFetch('/playback/history', { method: 'DELETE' });
    void loadHistory();
  };

  return (
    <Stack spacing={1.25}>
      <Stack direction="row" justifyContent="space-between" alignItems="center">
        <Typography variant="subtitle1" sx={{ fontWeight: 700 }}>
          Watch History
        </Typography>
        {items.length > 0 && (
          <Button
            color="error"
            variant="outlined"
            startIcon={<DeleteIcon fontSize="small" />}
            onClick={handleClearAll}
          >
            Clear All History
          </Button>
        )}
      </Stack>

      {loading ? (
        <Box sx={{ display: 'flex', justifyContent: 'center', py: 6 }}>
          <CircularProgress size={28} />
        </Box>
      ) : items.length === 0 ? (
        <Typography variant="body2" sx={{ color: COLORS.grayMuted, py: 4, textAlign: 'center' }}>
          No watch history yet.
        </Typography>
      ) : (
        <Stack spacing={0.75}>
          {items.map((item) => {
            const pct =
              item.durationSeconds > 0
                ? (item.positionSeconds / item.durationSeconds) * 100
                : 0;
            return (
              <Paper
                key={item.path}
                sx={{
                  p: 1,
                  display: 'flex',
                  alignItems: 'center',
                  gap: 1.25,
                  backgroundColor: COLORS.slateSurface,
                  border: `1px solid ${COLORS.grayBorder}`,
                }}
              >
                <Box
                  onClick={() => onNavigate(`#/play?path=${encodeURIComponent(item.path)}`)}
                  sx={{
                    width: 112,
                    aspectRatio: '16 / 9',
                    backgroundColor: COLORS.slateDark,
                    borderRadius: 0.75,
                    overflow: 'hidden',
                    flexShrink: 0,
                    cursor: 'pointer',
                    position: 'relative',
                  }}
                >
                  {item.thumbnailUrl && (
                    <Box
                      component="img"
                      src={withAuthToken(item.thumbnailUrl)}
                      alt={item.title}
                      sx={{ width: '100%', height: '100%', objectFit: 'cover' }}
                    />
                  )}
                  {pct > 0 && (
                    <LinearProgress
                      variant="determinate"
                      value={Math.min(100, pct)}
                      sx={{
                        position: 'absolute',
                        bottom: 0,
                        left: 0,
                        right: 0,
                        height: 3,
                        backgroundColor: 'rgba(255,255,255,0.2)',
                        '& .MuiLinearProgress-bar': { backgroundColor: COLORS.white },
                      }}
                    />
                  )}
                </Box>

                <Box sx={{ flex: 1, minWidth: 0 }}>
                  <Typography variant="body2" noWrap sx={{ fontWeight: 600 }}>
                    {item.title}
                  </Typography>
                  <Typography variant="caption" sx={{ color: COLORS.grayMuted, display: 'block' }}>
                    Watched {formatRelativeTime(item.watchedAt)}
                    {item.durationSeconds > 0
                      ? ` • ${formatDuration(item.positionSeconds)} / ${formatDuration(item.durationSeconds)}`
                      : ''}
                  </Typography>
                </Box>

                <Stack direction="row" spacing={0.5}>
                  <Button
                    variant="contained"
                    startIcon={<PlayArrowIcon fontSize="small" />}
                    onClick={() => onNavigate(`#/play?path=${encodeURIComponent(item.path)}`)}
                  >
                    Resume
                  </Button>
                  <IconButton
                    size="small"
                    title="Open Folder"
                    onClick={() =>
                      onNavigate(`#/explorer?path=${encodeURIComponent(item.folderPath)}`)
                    }
                  >
                    <FolderOpenIcon fontSize="small" />
                  </IconButton>
                  <IconButton
                    size="small"
                    color="error"
                    title="Remove Entry"
                    onClick={() => handleDeleteOne(item.path)}
                  >
                    <DeleteIcon fontSize="small" />
                  </IconButton>
                </Stack>
              </Paper>
            );
          })}
        </Stack>
      )}
    </Stack>
  );
};
