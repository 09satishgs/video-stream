import React, { useEffect, useState } from 'react';
import {
  Box,
  Breadcrumbs,
  Dialog,
  DialogContent,
  DialogTitle,
  IconButton,
  Link,
  List,
  ListItemButton,
  ListItemText,
  Stack,
  Typography,
} from '@mui/material';
import ArrowBackIcon from '@mui/icons-material/ArrowBack';
import CloseIcon from '@mui/icons-material/Close';
import ChevronRightIcon from '@mui/icons-material/ChevronRight';
import DeleteIcon from '@mui/icons-material/Delete';
import FolderOpenIcon from '@mui/icons-material/FolderOpen';
import PlayArrowIcon from '@mui/icons-material/PlayArrow';
import { withAuthToken } from '../../api/client';
import type { BookmarkCollection } from '../../types/api';
import { COLORS } from '../../theme';

interface BookmarksModalProps {
  open: boolean;
  collections: BookmarkCollection[];
  onClose: () => void;
  onNavigate: (hash: string) => void;
  onRemoveBookmark: (videoPath: string, collectionTitle: string) => Promise<void>;
}

export const BookmarksModal: React.FC<BookmarksModalProps> = ({
  open,
  collections,
  onClose,
  onNavigate,
  onRemoveBookmark,
}) => {
  const [activeTitle, setActiveTitle] = useState<string | null>(null);

  useEffect(() => {
    if (!open) {
      setActiveTitle(null);
    }
  }, [open]);

  const activeCollection = activeTitle
    ? collections.find((c) => c.title === activeTitle) ?? null
    : null;

  return (
    <Dialog open={open} onClose={onClose} maxWidth="sm" fullWidth>
      <DialogTitle
        sx={{
          py: 1,
          px: 1.5,
          display: 'flex',
          alignItems: 'center',
          gap: 1,
          borderBottom: `1px solid ${COLORS.grayBorder}`,
        }}
      >
        {activeTitle && (
          <IconButton size="small" onClick={() => setActiveTitle(null)} title="Back to collections">
            <ArrowBackIcon fontSize="small" />
          </IconButton>
        )}

        <Breadcrumbs
          separator={<ChevronRightIcon fontSize="small" />}
          sx={{ flex: 1, color: COLORS.grayMuted }}
        >
          <Link
            underline={activeTitle ? 'hover' : 'none'}
            color={activeTitle ? 'inherit' : COLORS.white}
            sx={{
              cursor: activeTitle ? 'pointer' : 'default',
              fontWeight: activeTitle ? 500 : 700,
              fontSize: '0.95rem',
            }}
            onClick={() => activeTitle && setActiveTitle(null)}
          >
            Bookmarks
          </Link>
          {activeTitle && (
            <Typography sx={{ color: COLORS.white, fontWeight: 700, fontSize: '0.95rem' }}>
              {activeTitle}
            </Typography>
          )}
        </Breadcrumbs>

        <IconButton size="small" onClick={onClose}>
          <CloseIcon fontSize="small" />
        </IconButton>
      </DialogTitle>
      <DialogContent sx={{ p: 1.25, minHeight: 260, maxHeight: '70vh', overflowY: 'auto' }}>
        {!activeTitle ? (
          collections.length === 0 ? (
            <Box sx={{ py: 6, textAlign: 'center' }}>
              <Typography variant="body2" sx={{ color: COLORS.grayMuted }}>
                No bookmarked videos yet. Use "Bookmark to..." on any video to create a collection.
              </Typography>
            </Box>
          ) : (
            <List dense>
              {collections.map((col) => (
                <ListItemButton
                  key={col.title}
                  onClick={() => setActiveTitle(col.title)}
                  sx={{
                    mb: 0.5,
                    borderRadius: 1,
                    border: `1px solid ${COLORS.grayBorder}`,
                    backgroundColor: COLORS.slateSurface,
                    '&:hover': {
                      backgroundColor: COLORS.grayHover,
                      borderColor: COLORS.grayMuted,
                    },
                  }}
                >
                  <ListItemText
                    primary={col.title}
                    secondary={`${col.items.length} video${col.items.length === 1 ? '' : 's'}`}
                    slotProps={{
                      primary: { sx: { fontWeight: 700, color: COLORS.white } },
                      secondary: { sx: { color: COLORS.grayMuted } },
                    }}
                  />
                  <ChevronRightIcon fontSize="small" sx={{ color: COLORS.grayMuted }} />
                </ListItemButton>
              ))}
            </List>
          )
        ) : !activeCollection || activeCollection.items.length === 0 ? (
          <Box sx={{ py: 6, textAlign: 'center' }}>
            <Typography variant="body2" sx={{ color: COLORS.grayMuted }}>
              No videos in this collection.
            </Typography>
          </Box>
        ) : (
          <Stack sx={{ paddingTop: 0.75 }} spacing={0.75}>
            {activeCollection.items.map((item) => (
              <Box
                key={item.videoPath}
                sx={{
                  display: 'flex',
                  alignItems: 'center',
                  gap: 1,
                  p: 0.75,
                  borderRadius: 1,
                  border: `1px solid ${COLORS.grayBorder}`,
                  backgroundColor: COLORS.slateSurface,
                  '&:hover': { backgroundColor: COLORS.grayHover },
                }}
              >
                <Box
                  onClick={() => {
                    onClose();
                    onNavigate(`#/play?path=${encodeURIComponent(item.videoPath)}`);
                  }}
                  sx={{
                    width: 96,
                    aspectRatio: '16 / 9',
                    borderRadius: 0.75,
                    overflow: 'hidden',
                    backgroundColor: COLORS.slateDark,
                    flexShrink: 0,
                    cursor: 'pointer',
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
                </Box>

                <Box sx={{ flex: 1, minWidth: 0 }}>
                  <Typography
                    variant="body2"
                    noWrap
                    sx={{ fontWeight: 600, cursor: 'pointer' }}
                    onClick={() => {
                      onClose();
                      onNavigate(`#/play?path=${encodeURIComponent(item.videoPath)}`);
                    }}
                  >
                    {item.title}
                  </Typography>
                  <Typography variant="caption" noWrap sx={{ color: COLORS.grayMuted, display: 'block' }}>
                    {item.folderName}
                  </Typography>
                </Box>

                <Stack direction="row" spacing={0.25}>
                  <IconButton
                    size="small"
                    title="Play"
                    onClick={() => {
                      onClose();
                      onNavigate(`#/play?path=${encodeURIComponent(item.videoPath)}`);
                    }}
                  >
                    <PlayArrowIcon fontSize="small" />
                  </IconButton>
                  <IconButton
                    size="small"
                    title="Open Folder"
                    onClick={() => {
                      onClose();
                      onNavigate(`#/explorer?path=${encodeURIComponent(item.folderPath)}`);
                    }}
                  >
                    <FolderOpenIcon fontSize="small" />
                  </IconButton>
                  <IconButton
                    size="small"
                    color="error"
                    title={`Remove from ${activeCollection.title}`}
                    onClick={() => void onRemoveBookmark(item.videoPath, activeCollection.title)}
                  >
                    <DeleteIcon fontSize="small" />
                  </IconButton>
                </Stack>
              </Box>
            ))}
          </Stack>
        )}
      </DialogContent>
    </Dialog>
  );
};
