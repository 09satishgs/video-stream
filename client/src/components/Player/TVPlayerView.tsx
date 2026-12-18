import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  Box,
  Button,
  CircularProgress,
  Drawer,
  LinearProgress,
  List,
  ListItemButton,
  ListItemText,
  Paper,
  Stack,
  Typography,
} from '@mui/material';
import PlayArrowIcon from '@mui/icons-material/PlayArrow';
import PauseIcon from '@mui/icons-material/Pause';
import AudiotrackIcon from '@mui/icons-material/Audiotrack';
import SubtitlesIcon from '@mui/icons-material/Subtitles';
import SkipPreviousIcon from '@mui/icons-material/SkipPrevious';
import SkipNextIcon from '@mui/icons-material/SkipNext';
import ReplayIcon from '@mui/icons-material/Replay';
import type { VideoPlayerActions, VideoPlayerState } from '../../hooks/useVideoPlayer';
import { useTvNavigation } from '../../hooks/useTvNavigation';
import { formatDuration } from '../../utils/format';
import { COLORS } from '../../theme';

interface TVPlayerViewProps {
  videoRef: React.RefObject<HTMLVideoElement | null>;
  containerRef: React.RefObject<HTMLDivElement | null>;
  state: VideoPlayerState;
  actions: VideoPlayerActions;
}

export const TVPlayerView: React.FC<TVPlayerViewProps> = ({
  videoRef,
  containerRef,
  state,
  actions,
}) => {
  const [osdVisible, setOsdVisible] = useState(true);
  const [drawer, setDrawer] = useState<'audio' | 'subtitle' | null>(null);
  const [seekPreviewDelta, setSeekPreviewDelta] = useState<number>(0);
  const seekCommitTimer = useRef<number | null>(null);
  const osdTimer = useRef<number | null>(null);

  const wakeOsd = useCallback(() => {
    setOsdVisible(true);
    if (osdTimer.current) window.clearTimeout(osdTimer.current);
    osdTimer.current = window.setTimeout(() => {
      if (state.isPlaying && !drawer) setOsdVisible(false);
    }, 4000);
  }, [state.isPlaying, drawer]);

  useTvNavigation({
    enabled: Boolean(drawer),
    onBack: () => setDrawer(null),
  });

  useEffect(() => {
    if (drawer) return;
    const onKeyDown = (e: KeyboardEvent) => {
      wakeOsd();
      if (e.key === ' ' || e.key === 'Enter' || e.key === 'MediaPlayPause') {
        const activeTag = document.activeElement?.tagName.toLowerCase();
        if (activeTag === 'button') return;
        e.preventDefault();
        actions.togglePlay();
      } else if (e.key === 'ArrowLeft') {
        e.preventDefault();
        setSeekPreviewDelta((prev) => {
          const next = prev - 10;
          if (seekCommitTimer.current) window.clearTimeout(seekCommitTimer.current);
          seekCommitTimer.current = window.setTimeout(() => {
            actions.seekBy(next);
            setSeekPreviewDelta(0);
          }, 450);
          return next;
        });
      } else if (e.key === 'ArrowRight') {
        e.preventDefault();
        setSeekPreviewDelta((prev) => {
          const next = prev + 10;
          if (seekCommitTimer.current) window.clearTimeout(seekCommitTimer.current);
          seekCommitTimer.current = window.setTimeout(() => {
            actions.seekBy(next);
            setSeekPreviewDelta(0);
          }, 450);
          return next;
        });
      } else if (e.key === 'Escape' || e.key === 'Backspace' || e.key === 'GoBack') {
        e.preventDefault();
        actions.closePlayer();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [drawer, actions, wakeOsd]);

  const meta = state.metadata;
  const displayTime = Math.max(0, state.currentTime + seekPreviewDelta);
  const pct = state.duration > 0 ? (displayTime / state.duration) * 100 : 0;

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
        style={{ width: '100%', height: '100%', objectFit: 'contain' }}
      />

      {state.isLoading && (
        <CircularProgress size={54} sx={{ position: 'absolute', color: COLORS.white }} />
      )}

      {seekPreviewDelta !== 0 && (
        <Paper
          sx={{
            position: 'absolute',
            top: '40%',
            px: 3,
            py: 1.5,
            backgroundColor: 'rgba(10,10,12,0.9)',
            border: `2px solid ${COLORS.white}`,
          }}
        >
          <Typography variant="h5" sx={{ fontWeight: 800 }}>
            {seekPreviewDelta > 0 ? `+${seekPreviewDelta}s` : `${seekPreviewDelta}s`} ({formatDuration(displayTime)})
          </Typography>
        </Paper>
      )}

      {state.autoNextCountdown !== null && state.nextVideo && (
        <Paper
          sx={{
            position: 'absolute',
            bottom: 120,
            right: 40,
            p: 2,
            backgroundColor: COLORS.slateDark,
            border: `2px solid ${COLORS.white}`,
          }}
        >
          <Typography variant="body2" sx={{ color: COLORS.grayMuted }}>
            UP NEXT IN {state.autoNextCountdown}S
          </Typography>
          <Typography variant="h6" sx={{ fontWeight: 700, mb: 1.5 }}>
            {state.nextVideo.name}
          </Typography>
          <Stack direction="row" spacing={1.5}>
            <Button variant="contained" size="large" startIcon={<SkipNextIcon />} onClick={actions.playNext}>
              Play Next
            </Button>
            <Button variant="outlined" size="large" onClick={actions.cancelAutoNext}>
              Cancel
            </Button>
          </Stack>
        </Paper>
      )}

      {/* 10-foot OSD Bar */}
      <Box
        sx={{
          position: 'absolute',
          bottom: 0,
          left: 0,
          right: 0,
          p: 3,
          background: 'linear-gradient(0deg, rgba(0,0,0,0.95) 0%, transparent 100%)',
          opacity: osdVisible ? 1 : 0,
          transition: 'opacity 200ms ease',
        }}
      >
        <Typography variant="h5" sx={{ fontWeight: 800, mb: 1.5 }}>
          {meta?.title || ''}
        </Typography>

        <LinearProgress
          variant="determinate"
          value={Math.min(100, Math.max(0, pct))}
          sx={{
            height: 8,
            borderRadius: 4,
            mb: 1.5,
            backgroundColor: COLORS.grayBorder,
            '& .MuiLinearProgress-bar': { backgroundColor: COLORS.white },
          }}
        />

        <Stack direction="row" alignItems="center" spacing={2}>
          <Button
            variant="outlined"
            size="large"
            startIcon={<SkipPreviousIcon />}
            disabled={!state.prevVideo}
            onClick={actions.playPrev}
          >
            Prev
          </Button>
          <Button
            variant="contained"
            size="large"
            startIcon={state.isPlaying ? <PauseIcon /> : <PlayArrowIcon />}
            onClick={actions.togglePlay}
          >
            {state.isPlaying ? 'Pause' : 'Play'}
          </Button>
          <Button
            variant="outlined"
            size="large"
            startIcon={<SkipNextIcon />}
            disabled={!state.nextVideo}
            onClick={actions.playNext}
          >
            Next
          </Button>
          <Button
            variant="outlined"
            size="large"
            startIcon={<ReplayIcon />}
            onClick={actions.restartVideo}
          >
            Restart
          </Button>
          {meta && meta.audioTracks.length > 0 && (
            <Button
              variant="outlined"
              size="large"
              startIcon={<AudiotrackIcon />}
              onClick={() => setDrawer('audio')}
            >
              Audio
            </Button>
          )}
          {meta && meta.subtitleTracks.length > 0 && (
            <Button
              variant="outlined"
              size="large"
              startIcon={<SubtitlesIcon />}
              onClick={() => setDrawer('subtitle')}
            >
              Subtitles
            </Button>
          )}
          <Typography variant="h6" sx={{ ml: 'auto', color: COLORS.grayMuted }}>
            {formatDuration(displayTime)} / {formatDuration(state.duration)}
          </Typography>
        </Stack>
      </Box>

      <Drawer anchor="right" open={Boolean(drawer)} onClose={() => setDrawer(null)}>
        <Box sx={{ width: 320, p: 2, backgroundColor: COLORS.slateDark, height: '100%' }}>
          <Typography variant="h6" sx={{ fontWeight: 700, mb: 1.5 }}>
            {drawer === 'audio' ? 'Audio Tracks' : 'Subtitles'}
          </Typography>
          <List>
            {drawer === 'subtitle' && (
              <ListItemButton
                selected={state.activeSubtitleTrack === null}
                onClick={() => {
                  actions.setSubtitleTrack(null);
                  setDrawer(null);
                }}
              >
                <ListItemText primary="Off" />
              </ListItemButton>
            )}
            {drawer === 'audio' &&
              meta?.audioTracks.map((t) => (
                <ListItemButton
                  key={t.index}
                  selected={state.activeAudioTrack === t.index}
                  onClick={() => {
                    actions.setAudioTrack(t.index);
                    setDrawer(null);
                  }}
                >
                  <ListItemText primary={`${t.title} (${t.codec})`} />
                </ListItemButton>
              ))}
            {drawer === 'subtitle' &&
              meta?.subtitleTracks.map((t) => (
                <ListItemButton
                  key={t.index}
                  selected={state.activeSubtitleTrack === t.index}
                  onClick={() => {
                    actions.setSubtitleTrack(t.index);
                    setDrawer(null);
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
