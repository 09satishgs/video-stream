import React, { useRef, useState } from 'react';
import {
  Box,
  Button,
  CircularProgress,
  Drawer,
  IconButton,
  List,
  ListItemButton,
  ListItemText,
  Paper,
  Slider,
  Stack,
  Typography,
} from '@mui/material';
import PlayArrowIcon from '@mui/icons-material/PlayArrow';
import PauseIcon from '@mui/icons-material/Pause';
import FullscreenIcon from '@mui/icons-material/Fullscreen';
import FullscreenExitIcon from '@mui/icons-material/FullscreenExit';
import AudiotrackIcon from '@mui/icons-material/Audiotrack';
import SubtitlesIcon from '@mui/icons-material/Subtitles';
import ArrowBackIcon from '@mui/icons-material/ArrowBack';
import SkipPreviousIcon from '@mui/icons-material/SkipPrevious';
import SkipNextIcon from '@mui/icons-material/SkipNext';
import ReplayIcon from '@mui/icons-material/Replay';
import type { VideoPlayerActions, VideoPlayerState } from '../../hooks/useVideoPlayer';
import { formatDuration } from '../../utils/format';
import { COLORS } from '../../theme';

interface MobilePlayerViewProps {
  videoRef: React.RefObject<HTMLVideoElement | null>;
  containerRef: React.RefObject<HTMLDivElement | null>;
  state: VideoPlayerState;
  actions: VideoPlayerActions;
}

export const MobilePlayerView: React.FC<MobilePlayerViewProps> = ({
  videoRef,
  containerRef,
  state,
  actions,
}) => {
  const [overlayOpen, setOverlayOpen] = useState(true);
  const [sheet, setSheet] = useState<'audio' | 'subtitle' | null>(null);
  const lastTapRef = useRef<{ time: number; side: 'left' | 'right' } | null>(null);

  const handleSurfaceTap = (e: React.MouseEvent<HTMLDivElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    const side = e.clientX - rect.left < rect.width / 2 ? 'left' : 'right';
    const now = Date.now();

    if (lastTapRef.current && now - lastTapRef.current.time < 280 && lastTapRef.current.side === side) {
      actions.seekBy(side === 'left' ? -10 : 10);
      lastTapRef.current = null;
    } else {
      lastTapRef.current = { time: now, side };
      setOverlayOpen((o) => !o);
    }
  };

  const meta = state.metadata;

  return (
    <Box
      ref={containerRef}
      sx={{
        position: 'fixed',
        inset: 0,
        backgroundColor: COLORS.pureBlack,
        zIndex: 1300,
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
      }}
    >
      <video
        ref={videoRef}
        playsInline
        style={{ width: '100%', height: '100%', objectFit: 'contain' }}
      />

      {/* Tap gesture layer */}
      <Box
        onClick={handleSurfaceTap}
        sx={{ position: 'absolute', inset: 0, zIndex: 1 }}
      />

      {state.isLoading && (
        <CircularProgress size={40} sx={{ position: 'absolute', color: COLORS.white, zIndex: 2 }} />
      )}

      {overlayOpen && (
        <>
          <Box
            sx={{
              position: 'absolute',
              top: 0,
              left: 0,
              right: 0,
              p: 1,
              zIndex: 3,
              background: 'linear-gradient(180deg, rgba(0,0,0,0.8) 0%, transparent 100%)',
              display: 'flex',
              alignItems: 'center',
              gap: 1,
            }}
          >
            <IconButton onClick={actions.closePlayer} sx={{ color: COLORS.white }}>
              <ArrowBackIcon />
            </IconButton>
            <Typography variant="body2" sx={{ fontWeight: 700, flex: 1 }} noWrap>
              {meta?.title || ''}
            </Typography>
          </Box>

          <Stack
            direction="row"
            alignItems="center"
            spacing={2}
            sx={{ position: 'absolute', zIndex: 3 }}
          >
            <IconButton
              onClick={actions.playPrev}
              disabled={!state.prevVideo}
              sx={{
                backgroundColor: 'rgba(0,0,0,0.6)',
                color: COLORS.white,
                '&.Mui-disabled': { color: COLORS.grayBorder, backgroundColor: 'rgba(0,0,0,0.35)' },
              }}
            >
              <SkipPreviousIcon fontSize="medium" />
            </IconButton>
            <IconButton
              onClick={actions.togglePlay}
              sx={{
                backgroundColor: 'rgba(0,0,0,0.6)',
                color: COLORS.white,
                p: 2,
              }}
            >
              {state.isPlaying ? <PauseIcon fontSize="large" /> : <PlayArrowIcon fontSize="large" />}
            </IconButton>
            <IconButton
              onClick={actions.playNext}
              disabled={!state.nextVideo}
              sx={{
                backgroundColor: 'rgba(0,0,0,0.6)',
                color: COLORS.white,
                '&.Mui-disabled': { color: COLORS.grayBorder, backgroundColor: 'rgba(0,0,0,0.35)' },
              }}
            >
              <SkipNextIcon fontSize="medium" />
            </IconButton>
          </Stack>

          <Box
            sx={{
              position: 'absolute',
              bottom: 0,
              left: 0,
              right: 0,
              p: 1.25,
              zIndex: 3,
              background: 'linear-gradient(0deg, rgba(0,0,0,0.9) 0%, transparent 100%)',
            }}
          >
            <Slider
              size="small"
              min={0}
              max={state.duration || 100}
              value={Math.min(state.currentTime, state.duration || 100)}
              onChange={(_e, val) => actions.seekTo(val as number)}
              sx={{ color: COLORS.white, py: 0.5 }}
            />
            <Stack direction="row" alignItems="center" spacing={1}>
              <Typography variant="caption" sx={{ color: COLORS.grayMuted, flex: 1 }}>
                {formatDuration(state.currentTime)} / {formatDuration(state.duration)}
              </Typography>
              <IconButton size="small" onClick={actions.restartVideo} sx={{ color: COLORS.white }} title="Restart">
                <ReplayIcon fontSize="small" />
              </IconButton>
              {meta && meta.audioTracks.length > 0 && (
                <IconButton size="small" onClick={() => setSheet('audio')} sx={{ color: COLORS.white }}>
                  <AudiotrackIcon fontSize="small" />
                </IconButton>
              )}
              {meta && meta.subtitleTracks.length > 0 && (
                <IconButton size="small" onClick={() => setSheet('subtitle')} sx={{ color: COLORS.white }}>
                  <SubtitlesIcon fontSize="small" />
                </IconButton>
              )}
              <IconButton size="small" onClick={actions.toggleFullscreen} sx={{ color: COLORS.white }}>
                {state.isFullscreen ? <FullscreenExitIcon fontSize="small" /> : <FullscreenIcon fontSize="small" />}
              </IconButton>
            </Stack>
          </Box>
        </>
      )}

      {state.autoNextCountdown !== null && state.nextVideo && (
        <Paper
          sx={{
            position: 'absolute',
            bottom: 84,
            right: 12,
            p: 1.25,
            zIndex: 4,
            backgroundColor: COLORS.slateDark,
          }}
        >
          <Typography variant="caption" sx={{ color: COLORS.grayMuted }}>
            Next in {state.autoNextCountdown}s
          </Typography>
          <Stack direction="row" spacing={1} sx={{ mt: 0.5 }}>
            <Button size="small" variant="contained" startIcon={<SkipNextIcon />} onClick={actions.playNext}>
              Play Next
            </Button>
            <Button size="small" variant="outlined" onClick={actions.cancelAutoNext}>
              Cancel
            </Button>
          </Stack>
        </Paper>
      )}

      <Drawer anchor="bottom" open={Boolean(sheet)} onClose={() => setSheet(null)}>
        <Box sx={{ p: 1.5, backgroundColor: COLORS.slateDark }}>
          <Typography variant="subtitle2" sx={{ fontWeight: 700, mb: 1 }}>
            {sheet === 'audio' ? 'Audio Tracks' : 'Subtitles'}
          </Typography>
          <List dense>
            {sheet === 'subtitle' && (
              <ListItemButton
                selected={state.activeSubtitleTrack === null}
                onClick={() => {
                  actions.setSubtitleTrack(null);
                  setSheet(null);
                }}
              >
                <ListItemText primary="Off" />
              </ListItemButton>
            )}
            {sheet === 'audio' &&
              meta?.audioTracks.map((t) => (
                <ListItemButton
                  key={t.index}
                  selected={state.activeAudioTrack === t.index}
                  onClick={() => {
                    actions.setAudioTrack(t.index);
                    setSheet(null);
                  }}
                >
                  <ListItemText primary={`${t.title} (${t.codec})`} />
                </ListItemButton>
              ))}
            {sheet === 'subtitle' &&
              meta?.subtitleTracks.map((t) => (
                <ListItemButton
                  key={t.index}
                  selected={state.activeSubtitleTrack === t.index}
                  onClick={() => {
                    actions.setSubtitleTrack(t.index);
                    setSheet(null);
                  }}
                >
                  <ListItemText primary={`${t.title} (${t.codec})`} />
                </ListItemButton>
              ))}
          </List>
        </Box>
      </Drawer>
    </Box>
  );
};
