import React, { useCallback, useEffect, useState } from 'react';
import {
  Box,
  Button,
  CircularProgress,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  Grid2 as Grid,
  InputAdornment,
  Stack,
  TextField,
  Typography,
} from '@mui/material';
import SearchIcon from '@mui/icons-material/Search';
import { apiFetch } from '../../api/client';
import { getErrorMessage } from '../../constants';
import type { ImageSearchResult } from '../../types/api';
import { COLORS } from '../../theme';

interface ThumbnailDialogProps {
  open: boolean;
  targetPath: string | null;
  targetName: string;
  onClose: () => void;
  onSaved: () => void;
}

export const ThumbnailDialog: React.FC<ThumbnailDialogProps> = ({
  open,
  targetPath,
  targetName,
  onClose,
  onSaved,
}) => {
  const [customUrl, setCustomUrl] = useState('');
  const [searchQuery, setSearchQuery] = useState('');
  const [results, setResults] = useState<ImageSearchResult[]>([]);
  const [searching, setSearching] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const runSearch = useCallback(async (queryToRun: string) => {
    const q = queryToRun.trim();
    if (!q) return;
    setSearching(true);
    setError(null);
    try {
      const res = await apiFetch<{ results: ImageSearchResult[] }>(
        `/search-images?q=${encodeURIComponent(q)}`
      );
      setResults(res.results);
    } catch (err) {
      setError(getErrorMessage(err, 'Image search failed'));
    } finally {
      setSearching(false);
    }
  }, []);

  useEffect(() => {
    if (!open) return;
    const cleaned = targetName
      .replace(/\.(mp4|mkv|avi|mov|webm|m4v|ts|m2ts|flv|wmv|mpg|mpeg|3gp|ogv)$/i, '')
      .trim();
    setCustomUrl('');
    setResults([]);
    setError(null);
    setSearchQuery(cleaned);
    if (cleaned) {
      void runSearch(cleaned);
    }
  }, [open, targetName, runSearch]);

  const handleSearch = async (e?: React.FormEvent) => {
    e?.preventDefault();
    await runSearch(searchQuery);
  };

  const handleSave = async (urlToSave: string) => {
    if (!targetPath || !urlToSave.trim()) return;
    setSaving(true);
    setError(null);
    try {
      await apiFetch('/explorer/thumbnail', {
        method: 'POST',
        body: JSON.stringify({ targetPath, thumbnailUrl: urlToSave.trim() }),
      });
      onSaved();
      onClose();
    } catch (err) {
      setError(getErrorMessage(err, 'Failed to save thumbnail'));
    } finally {
      setSaving(false);
    }
  };

  const handleReset = async () => {
    if (!targetPath) return;
    setSaving(true);
    setError(null);
    try {
      await apiFetch(`/explorer/thumbnail?targetPath=${encodeURIComponent(targetPath)}`, {
        method: 'DELETE',
      });
      onSaved();
      onClose();
    } catch (err) {
      setError(getErrorMessage(err, 'Failed to reset thumbnail'));
    } finally {
      setSaving(false);
    }
  };

  return (
    <Dialog open={open} onClose={onClose} maxWidth="md" fullWidth>
      <DialogTitle sx={{ py: 1.25, px: 2, fontSize: '1rem' }}>
        Set Custom Thumbnail — {targetName}
      </DialogTitle>
      <DialogContent dividers sx={{ p: 1.5 }}>
        <Stack spacing={1.5}>
          <Stack direction="row" spacing={1}>
            <TextField
              size="small"
              fullWidth
              label="Direct Image URL"
              placeholder="https://..."
              value={customUrl}
              onChange={(e) => setCustomUrl(e.target.value)}
            />
            <Button
              variant="contained"
              disabled={!customUrl.trim() || saving}
              onClick={() => handleSave(customUrl)}
            >
              Save URL
            </Button>
          </Stack>

          <Box component="form" onSubmit={handleSearch}>
            <Stack direction="row" spacing={1}>
              <TextField
                size="small"
                fullWidth
                label="Search DuckDuckGo Images"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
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
              <Button type="submit" variant="outlined" disabled={searching}>
                {searching ? <CircularProgress size={16} /> : 'Search'}
              </Button>
            </Stack>
          </Box>

          {error && (
            <Typography variant="caption" color="error">
              {error}
            </Typography>
          )}

          {results.length > 0 && (
            <Grid container spacing={1} sx={{ maxHeight: 340, overflowY: 'auto' }}>
              {results.map((item, idx) => (
                <Grid size={{ xs: 6, sm: 4, md: 3 }} key={`${item.image}-${idx}`}>
                  <Box
                    onClick={() => handleSave(item.image)}
                    sx={{
                      cursor: 'pointer',
                      border: `1px solid ${COLORS.grayBorder}`,
                      borderRadius: 1,
                      overflow: 'hidden',
                      backgroundColor: COLORS.slateSurface,
                      '&:hover': {
                        borderColor: COLORS.white,
                        backgroundColor: COLORS.grayHover,
                      },
                    }}
                  >
                    <Box
                      component="img"
                      src={item.thumbnail || item.image}
                      alt={item.title}
                      loading="lazy"
                      sx={{
                        width: '100%',
                        aspectRatio: '16 / 9',
                        objectFit: 'cover',
                        display: 'block',
                      }}
                    />
                    <Typography variant="caption" noWrap sx={{ p: 0.5, display: 'block' }}>
                      {item.title || `${item.width}x${item.height}`}
                    </Typography>
                  </Box>
                </Grid>
              ))}
            </Grid>
          )}
        </Stack>
      </DialogContent>
      <DialogActions sx={{ px: 2, py: 1, justifyContent: 'space-between' }}>
        <Button color="error" variant="outlined" onClick={handleReset} disabled={saving}>
          Reset Thumbnail
        </Button>
        <Button onClick={onClose} disabled={saving}>
          Close
        </Button>
      </DialogActions>
    </Dialog>
  );
};
