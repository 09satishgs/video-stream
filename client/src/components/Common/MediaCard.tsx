import React from 'react';
import {
  Box,
  Card,
  CardActionArea,
  IconButton,
  LinearProgress,
  Typography,
} from '@mui/material';
import FolderIcon from '@mui/icons-material/Folder';
import MovieIcon from '@mui/icons-material/Movie';
import MoreVertIcon from '@mui/icons-material/MoreVert';
import PushPinIcon from '@mui/icons-material/PushPin';
import CheckCircleIcon from '@mui/icons-material/CheckCircle';
import { withAuthToken } from '../../api/client';
import { MEDIA_ITEM_TYPE, type MediaItemType } from '../../constants';
import { COLORS } from '../../theme';

export interface MediaCardProps {
  title: string;
  subtitle?: string;
  type: MediaItemType;
  thumbnailUrl?: string | null;
  progressPercent?: number;
  isPinned?: boolean;
  folderBadge?: string;
  selectable?: boolean;
  selected?: boolean;
  tvMode?: boolean;
  onClick: () => void;
  onContextMenu?: (e: React.MouseEvent<HTMLElement>) => void;
}

export const MediaCard: React.FC<MediaCardProps> = ({
  title,
  subtitle,
  type,
  thumbnailUrl,
  progressPercent,
  isPinned,
  folderBadge,
  selectable,
  selected,
  tvMode = false,
  onClick,
  onContextMenu,
}) => {
  const resolvedThumb = withAuthToken(thumbnailUrl);

  return (
    <Card
      sx={{
        position: 'relative',
        overflow: 'hidden',
        borderColor: selected ? COLORS.white : COLORS.grayBorder,
        backgroundColor: selected ? COLORS.grayElevated : COLORS.slateSurface,
      }}
      onContextMenu={(e) => {
        if (onContextMenu) {
          e.preventDefault();
          onContextMenu(e);
        }
      }}
    >
      <CardActionArea
        data-tv-focusable="true"
        onClick={onClick}
        sx={{ display: 'flex', flexDirection: 'column', alignItems: 'stretch' }}
      >
        <Box
          sx={{
            position: 'relative',
            width: '100%',
            aspectRatio: '16 / 9',
            backgroundColor: COLORS.slateDark,
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            overflow: 'hidden',
          }}
        >
          {resolvedThumb ? (
            <Box
              component="img"
              src={resolvedThumb}
              alt={title}
              loading="lazy"
              sx={{
                width: '100%',
                height: '100%',
                objectFit: 'cover',
              }}
              onError={(e) => {
                (e.currentTarget as HTMLImageElement).style.display = 'none';
              }}
            />
          ) : null}

          {!resolvedThumb && (
            <Box sx={{ color: COLORS.grayMuted }}>
              {type === MEDIA_ITEM_TYPE.FOLDER ? (
                <FolderIcon sx={{ fontSize: 40 }} />
              ) : (
                <MovieIcon sx={{ fontSize: 40 }} />
              )}
            </Box>
          )}

          {isPinned && (
            <Box
              sx={{
                position: 'absolute',
                top: 4,
                left: 4,
                backgroundColor: 'rgba(10,10,12,0.8)',
                borderRadius: '4px',
                p: 0.25,
                display: 'flex',
              }}
            >
              <PushPinIcon sx={{ fontSize: 14, color: COLORS.white }} />
            </Box>
          )}

          {folderBadge && (
            <Box
              sx={{
                position: 'absolute',
                top: 4,
                right: 4,
                backgroundColor: 'rgba(10,10,12,0.85)',
                border: `1px solid ${COLORS.grayBorder}`,
                borderRadius: '10px',
                px: 0.75,
                py: 0.1,
                maxWidth: '65%',
              }}
            >
              <Typography
                variant="caption"
                noWrap
                sx={{ fontSize: '0.65rem', fontWeight: 600, color: COLORS.white, display: 'block' }}
              >
                {folderBadge}
              </Typography>
            </Box>
          )}

          {selectable && (
            <Box
              sx={{
                position: 'absolute',
                top: 4,
                right: 4,
                color: selected ? COLORS.white : COLORS.grayMuted,
              }}
            >
              <CheckCircleIcon sx={{ fontSize: 18 }} />
            </Box>
          )}

          {typeof progressPercent === 'number' && progressPercent > 0 && (
            <LinearProgress
              variant="determinate"
              value={Math.min(100, Math.max(0, progressPercent))}
              sx={{
                position: 'absolute',
                bottom: 0,
                left: 0,
                right: 0,
                height: 3,
                backgroundColor: 'rgba(255,255,255,0.2)',
                '& .MuiLinearProgress-bar': {
                  backgroundColor: COLORS.white,
                },
              }}
            />
          )}
        </Box>

        <Box sx={{ p: tvMode ? 1.25 : 0.75, pr: onContextMenu ? (tvMode ? 5 : 3.25) : 0.75 }}>
          <Typography
            variant={tvMode ? 'body1' : 'body2'}
            noWrap
            sx={{ fontWeight: 600, color: COLORS.white, lineHeight: 1.25 }}
            title={title}
          >
            {title}
          </Typography>
          {subtitle && (
            <Typography variant="caption" noWrap sx={{ color: COLORS.grayMuted, display: 'block' }}>
              {subtitle}
            </Typography>
          )}
        </Box>
      </CardActionArea>

      {onContextMenu && (
        <IconButton
          size={tvMode ? 'medium' : 'small'}
          aria-label="More options"
          onClick={(e) => {
            e.stopPropagation();
            onContextMenu(e);
          }}
          sx={{
            position: 'absolute',
            bottom: tvMode ? 6 : 4,
            right: tvMode ? 4 : 2,
            p: tvMode ? 1 : 0.35,
            color: COLORS.grayMuted,
            '&:hover': { color: COLORS.white, backgroundColor: COLORS.grayHover },
          }}
        >
          <MoreVertIcon fontSize={tvMode ? 'medium' : 'small'} />
        </IconButton>
      )}
    </Card>
  );
};
