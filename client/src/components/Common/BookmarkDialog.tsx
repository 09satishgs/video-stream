import React, { useEffect, useState } from 'react';
import {
  Button,
  Chip,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  Stack,
  TextField,
  Typography,
} from '@mui/material';
import { apiFetch } from '../../api/client';
import type { BookmarkCollection } from '../../types/api';
import { COLORS } from '../../theme';

interface BookmarkDialogProps {
  open: boolean;
  videoPath: string | null;
  videoTitle: string;
  onClose: () => void;
  onSaved?: () => void;
}

const DEFAULT_SUGGESTIONS = ['Favorites', 'Rewatch', 'Watch Later'];

export const BookmarkDialog: React.FC<BookmarkDialogProps> = ({
  open,
  videoPath,
  videoTitle,
  onClose,
  onSaved,
}) => {
  const [collections, setCollections] = useState<BookmarkCollection[]>([]);
  const [collectionTitle, setCollectionTitle] = useState('');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    setCollectionTitle('');
    setError(null);
    apiFetch<{ collections: BookmarkCollection[] }>('/explorer/bookmarks')
      .then((res) => setCollections(res.collections))
      .catch(() => {});
  }, [open]);

  const existingTitles = Array.from(
    new Set([...collections.map((c) => c.title), ...DEFAULT_SUGGESTIONS])
  );

  const handleAdd = async (titleToUse: string) => {
    const trimmed = titleToUse.trim();
    if (!videoPath || !trimmed) return;
    setSaving(true);
    setError(null);
    try {
      await apiFetch('/explorer/bookmarks', {
        method: 'POST',
        body: JSON.stringify({ videoPath, collectionTitle: trimmed }),
      });
      onSaved?.();
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to save bookmark');
    } finally {
      setSaving(false);
    }
  };

  return (
    <Dialog open={open} onClose={onClose} maxWidth="xs" fullWidth>
      <DialogTitle sx={{ py: 1.25, px: 2, fontSize: '1rem' }}>
        Bookmark — {videoTitle}
      </DialogTitle>
      <DialogContent dividers sx={{ p: 1.5 }}>
        <Stack spacing={1.5}>
          <Typography variant="caption" sx={{ color: COLORS.grayMuted }}>
            Pick a collection or create a new theme:
          </Typography>
          <Stack direction="row" flexWrap="wrap" gap={0.75}>
            {existingTitles.map((t) => (
              <Chip
                key={t}
                label={t}
                size="small"
                clickable
                onClick={() => handleAdd(t)}
                disabled={saving}
                sx={{
                  backgroundColor: COLORS.slateSurface,
                  border: `1px solid ${COLORS.grayBorder}`,
                  color: COLORS.white,
                  '&:hover': { backgroundColor: COLORS.grayHover, borderColor: COLORS.white },
                }}
              />
            ))}
          </Stack>

          <Stack direction="row" spacing={1}>
            <TextField
              size="small"
              fullWidth
              label="New or custom collection"
              placeholder="e.g. Weekend Watch"
              value={collectionTitle}
              onChange={(e) => setCollectionTitle(e.target.value)}
            />
            <Button
              variant="contained"
              disabled={!collectionTitle.trim() || saving}
              onClick={() => handleAdd(collectionTitle)}
            >
              Add
            </Button>
          </Stack>

          {error && (
            <Typography variant="caption" color="error">
              {error}
            </Typography>
          )}
        </Stack>
      </DialogContent>
      <DialogActions sx={{ px: 2, py: 1 }}>
        <Button onClick={onClose} disabled={saving}>
          Cancel
        </Button>
      </DialogActions>
    </Dialog>
  );
};
