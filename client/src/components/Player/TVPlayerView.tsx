import React, { useCallback, useEffect, useRef, useState } from 'react';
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
import ArrowBackIcon from '@mui/icons-material/ArrowBack';
import CloseIcon from '@mui/icons-material/Close';
import FullscreenIcon from '@mui/icons-material/Fullscreen';
import FullscreenExitIcon from '@mui/icons-material/FullscreenExit';
import PlayArrowIcon from '@mui/icons-material/PlayArrow';
import PauseIcon from '@mui/icons-material/Pause';
import AudiotrackIcon from '@mui/icons-material/Audiotrack';
import SubtitlesIcon from '@mui/icons-material/Subtitles';
import SkipPreviousIcon from '@mui/icons-material/SkipPrevious';
import SkipNextIcon from '@mui/icons-material/SkipNext';
import ReplayIcon from '@mui/icons-material/Replay';
import Replay30Icon from '@mui/icons-material/Replay30';
import Forward30Icon from '@mui/icons-material/Forward30';
import type { VideoPlayerActions, VideoPlayerState } from '../../hooks/useVideoPlayer';
import { useTvNavigation } from '../../hooks/useTvNavigation';
import { ShortcutBadge, useRemoteAction } from '../../tv/RemoteShortcutContext';
import { activateFocusedElement, moveSpatialFocus } from '../../tv/spatialNavigation';
import { formatDuration } from '../../utils/format';
import { COLORS } from '../../theme';

interface TVPlayerViewProps {
  videoRef: React.RefObject<HTMLVideoElement | null>;
  containerRef: React.RefObject<HTMLDivElement | null>;
  state: VideoPlayerState;
  actions: VideoPlayerActions;
}

const TV_BTN_SX = {
  minHeight: 48,
  px: 1.75,
  fontSize: '0.95rem',
} as const;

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
    }, 5000);
  }, [state.isPlaying, drawer]);

  useTvNavigation({
    enabled: Boolean(drawer),
    onBack: () => setDrawer(null),
  });

  useRemoteAction('NAV_BACK', () => {
    if (drawer) setDrawer(null);
    else actions.closePlayer();
  });
  useRemoteAction('Player_Back', actions.closePlayer);
  useRemoteAction('Player_Fullscreen', actions.toggleFullscreen);
  useRemoteAction('Player_Seek_Back_30', () => {
    wakeOsd();
    actions.seekBy(-30);
  });
  useRemoteAction('Player_Seek_Back_10', () => {
    wakeOsd();
    actions.seekBy(-10);
  });
  useRemoteAction('Player_Prev', actions.playPrev);
  useRemoteAction('Player_Play_Pause', () => {
    wakeOsd();
    actions.togglePlay();
  });
  useRemoteAction('Player_Next', actions.playNext);
  useRemoteAction('Player_Seek_Fwd_10', () => {
    wakeOsd();
    actions.seekBy(10);
  });
  useRemoteAction('Player_Seek_Fwd_30', () => {
    wakeOsd();
    actions.seekBy(30);
  });
  useRemoteAction('Player_Restart', actions.restartVideo);
  useRemoteAction('Player_Audio', () => setDrawer((d) => (d === 'audio' ? null : 'audio')));
  useRemoteAction('Player_Subtitles', () => setDrawer((d) => (d === 'subtitle' ? null : 'subtitle')));

  useRemoteAction('DPAD_UP', () => {
    wakeOsd();
    moveSpatialFocus('up');
  });
  useRemoteAction('DPAD_DOWN', () => {
    wakeOsd();
    moveSpatialFocus('down');
  });
  useRemoteAction('DPAD_LEFT', () => {
    wakeOsd();
    moveSpatialFocus('left');
  });
  useRemoteAction('DPAD_RIGHT', () => {
    wakeOsd();
    moveSpatialFocus('right');
  });
  useRemoteAction('DPAD_OK', () => {
    wakeOsd();
    if (!activateFocusedElement()) {
      actions.togglePlay();
    }
  });

  useEffect(() => {
    if (!state.isPlaying || drawer) {
      setOsdVisible(true);
    }
  }, [state.isPlaying, drawer]);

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
  const showControls = osdVisible || !state.isPlaying || Boolean(drawer);

  return (
    <Box
      ref={containerRef}
      onMouseMove={wakeOsd}
      onClick={wakeOsd}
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
        onClick={(e) => {
          e.stopPropagation();
          wakeOsd();
          actions.togglePlay();
        }}
        style={{ width: '100%', height: '100%', objectFit: 'contain' }}
      />

      {state.isLoading && (
        <CircularProgress size={54} sx={{ position: 'absolute', color: COLORS.white, pointerEvents: 'none' }} />
      )}

      {state.error && (
        <Paper
          sx={{
            position: 'absolute',
            p: 3,
            backgroundColor: COLORS.slateDark,
            border: `2px solid ${COLORS.redDanger}`,
            textAlign: 'center',
            zIndex: 10,
          }}
        >
          <Typography color="error" variant="h6" sx={{ mb: 2 }}>
            {state.error}
          </Typography>
          <Button size="large" variant="contained" startIcon={<ArrowBackIcon />} onClick={actions.closePlayer} sx={TV_BTN_SX}>
            Back
          </Button>
        </Paper>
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
            pointerEvents: 'none',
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
            bottom: 165,
            right: 40,
            p: 2,
            backgroundColor: COLORS.slateDark,
            border: `2px solid ${COLORS.white}`,
            zIndex: 6,
          }}
        >
          <Typography variant="body2" sx={{ color: COLORS.grayMuted }}>
            UP NEXT IN {state.autoNextCountdown}S
          </Typography>
          <Typography variant="h6" sx={{ fontWeight: 700, mb: 1.5 }}>
            {state.nextVideo.name}
          </Typography>
          <Stack direction="row" spacing={1.5}>
            <Button variant="contained" size="large" startIcon={<SkipNextIcon />} onClick={actions.playNext} sx={TV_BTN_SX}>
              Play Next
            </Button>
            <Button variant="outlined" size="large" onClick={actions.cancelAutoNext} sx={TV_BTN_SX}>
              Cancel
            </Button>
          </Stack>
        </Paper>
      )}

      {/* Top Navigation Bar */}
      <Box
        sx={{
          position: 'absolute',
          top: 0,
          left: 0,
          right: 0,
          p: 2.5,
          background: 'linear-gradient(180deg, rgba(0,0,0,0.92) 0%, transparent 100%)',
          display: 'flex',
          alignItems: 'center',
          gap: 2,
          opacity: showControls ? 1 : 0,
          pointerEvents: showControls ? 'auto' : 'none',
          transition: 'opacity 200ms ease',
        }}
      >
        <Button
          variant="contained"
          size="large"
          startIcon={<ArrowBackIcon />}
          onClick={actions.closePlayer}
          sx={{
            ...TV_BTN_SX,
            visibility: state.isFullscreen ? 'hidden' : 'visible',
            pointerEvents: state.isFullscreen ? 'none' : 'auto',
          }}
        >
          Back
          <ShortcutBadge varName="Player_Back" />
        </Button>
        <Typography
          variant="h5"
          sx={{
            fontWeight: 800,
            flex: 1,
            visibility: state.isFullscreen ? 'hidden' : 'visible',
          }}
          noWrap
        >
          {meta?.title || 'Loading...'}
        </Typography>
        <Button
          variant="outlined"
          size="large"
          startIcon={state.isFullscreen ? <FullscreenExitIcon /> : <FullscreenIcon />}
          onClick={actions.toggleFullscreen}
          sx={TV_BTN_SX}
        >
          {state.isFullscreen ? 'Exit Fullscreen' : 'Fullscreen'}
          <ShortcutBadge varName="Player_Fullscreen" />
        </Button>
      </Box>

      {/* Bottom 10-foot Clustered Dock */}
      <Box
        sx={{
          position: 'absolute',
          bottom: 0,
          left: 0,
          right: 0,
          px: 3,
          pb: 2.5,
          pt: 4,
          background: 'linear-gradient(0deg, rgba(0,0,0,0.96) 0%, transparent 100%)',
          opacity: showControls ? 1 : 0,
          pointerEvents: showControls ? 'auto' : 'none',
          transition: 'opacity 200ms ease',
        }}
      >
        <Stack direction="row" alignItems="center" spacing={2} sx={{ mb: 1.5 }}>
          <Typography variant="body1" sx={{ fontWeight: 700, minWidth: 68 }}>
            {formatDuration(displayTime)}
          </Typography>
          <Slider
            min={0}
            max={state.duration || 100}
            value={Math.min(displayTime, state.duration || 100)}
            onChange={(_e, val) => {
              wakeOsd();
              actions.seekTo(val as number);
            }}
            sx={{
              color: COLORS.white,
              height: 10,
              py: 1.5,
              '& .MuiSlider-rail': { backgroundColor: COLORS.grayBorder, opacity: 1 },
              '& .MuiSlider-thumb': { width: 22, height: 22 },
            }}
          />
          <Typography variant="body1" sx={{ color: COLORS.grayMuted, minWidth: 68, textAlign: 'right' }}>
            {formatDuration(state.duration)}
          </Typography>
        </Stack>

        <Stack
          direction="row"
          alignItems="center"
          justifyContent="center"
          spacing={1.25}
          flexWrap="wrap"
          useFlexGap
          sx={{
            visibility: state.isFullscreen ? 'hidden' : 'visible',
            pointerEvents: state.isFullscreen ? 'none' : 'auto',
          }}
        >
          <Button
            variant="outlined"
            size="large"
            startIcon={<Replay30Icon />}
            onClick={() => actions.seekBy(-30)}
            sx={TV_BTN_SX}
          >
            -30s
            <ShortcutBadge varName="Player_Seek_Back_30" />
          </Button>
          <Button
            variant="outlined"
            size="large"
            startIcon={<SkipPreviousIcon />}
            disabled={!state.prevVideo}
            onClick={actions.playPrev}
            sx={TV_BTN_SX}
          >
            Prev
            <ShortcutBadge varName="Player_Prev" />
          </Button>
          <Button
            variant="contained"
            size="large"
            startIcon={state.isPlaying ? <PauseIcon /> : <PlayArrowIcon />}
            onClick={actions.togglePlay}
            sx={{ ...TV_BTN_SX, px: 3 }}
          >
            {state.isPlaying ? 'Pause' : 'Play'}
            <ShortcutBadge varName="Player_Play_Pause" />
          </Button>
          <Button
            variant="outlined"
            size="large"
            startIcon={<SkipNextIcon />}
            disabled={!state.nextVideo}
            onClick={actions.playNext}
            sx={TV_BTN_SX}
          >
            Next
            <ShortcutBadge varName="Player_Next" />
          </Button>
          <Button
            variant="outlined"
            size="large"
            startIcon={<Forward30Icon />}
            onClick={() => actions.seekBy(30)}
            sx={TV_BTN_SX}
          >
            +30s
            <ShortcutBadge varName="Player_Seek_Fwd_30" />
          </Button>
          <Button
            variant="outlined"
            size="large"
            startIcon={<ReplayIcon />}
            onClick={actions.restartVideo}
            sx={TV_BTN_SX}
          >
            Restart
            <ShortcutBadge varName="Player_Restart" />
          </Button>
          {meta && meta.audioTracks.length > 0 && (
            <Button
              variant="outlined"
              size="large"
              startIcon={<AudiotrackIcon />}
              onClick={() => setDrawer('audio')}
              sx={TV_BTN_SX}
            >
              Audio
              <ShortcutBadge varName="Player_Audio" />
            </Button>
          )}
          {meta && meta.subtitleTracks.length > 0 && (
            <Button
              variant="outlined"
              size="large"
              startIcon={<SubtitlesIcon />}
              onClick={() => setDrawer('subtitle')}
              sx={TV_BTN_SX}
            >
              Subtitles
              <ShortcutBadge varName="Player_Subtitles" />
            </Button>
          )}
        </Stack>
      </Box>

      <Drawer anchor="right" open={Boolean(drawer)} onClose={() => setDrawer(null)}>
        <Box sx={{ width: 360, p: 2, backgroundColor: COLORS.slateDark, height: '100%' }}>
          <Stack direction="row" alignItems="center" justifyContent="space-between" sx={{ mb: 1.5 }}>
            <Typography variant="h6" sx={{ fontWeight: 700 }}>
              {drawer === 'audio' ? 'Audio Tracks' : 'Subtitles'}
            </Typography>
            <IconButton size="large" onClick={() => setDrawer(null)}>
              <CloseIcon />
            </IconButton>
          </Stack>
          <List>
            {drawer === 'subtitle' && (
              <ListItemButton
                sx={{ minHeight: 50 }}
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
                  sx={{ minHeight: 50 }}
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
                  sx={{ minHeight: 50 }}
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
