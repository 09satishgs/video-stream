import React, { useEffect, useRef, useState } from 'react';
import {
  Box,
  Button,
  Chip,
  CircularProgress,
  IconButton,
  Menu,
  MenuItem,
  Paper,
  Slider,
  Stack,
  Typography,
} from '@mui/material';
import PlayArrowIcon from '@mui/icons-material/PlayArrow';
import PauseIcon from '@mui/icons-material/Pause';
import VolumeUpIcon from '@mui/icons-material/VolumeUp';
import VolumeOffIcon from '@mui/icons-material/VolumeOff';
import FullscreenIcon from '@mui/icons-material/Fullscreen';
import FullscreenExitIcon from '@mui/icons-material/FullscreenExit';
import AudiotrackIcon from '@mui/icons-material/Audiotrack';
import SubtitlesIcon from '@mui/icons-material/Subtitles';
import SettingsIcon from '@mui/icons-material/Settings';
import ArrowBackIcon from '@mui/icons-material/ArrowBack';
import SkipPreviousIcon from '@mui/icons-material/SkipPrevious';
import SkipNextIcon from '@mui/icons-material/SkipNext';
import ReplayIcon from '@mui/icons-material/Replay';
import type { StreamModePref, VideoPlayerActions, VideoPlayerState } from '../../hooks/useVideoPlayer';
import type { VideoMetadata } from '../../types/api';
import { formatBytes, formatDuration } from '../../utils/format';
import { COLORS } from '../../theme';

function buildMediaBadge(meta: VideoMetadata | null, streamMode: 'direct' | 'hls'): string {
  if (!meta) return '';
  return [
    meta.videoStream?.height ? `${meta.videoStream.height}p` : null,
    meta.videoStream?.codec?.toUpperCase(),
    meta.totalSizeBytes ? formatBytes(meta.totalSizeBytes) : null,
    streamMode.toUpperCase(),
  ]
    .filter(Boolean)
    .join(' • ');
}

interface WebPlayerViewProps {
  videoRef: React.RefObject<HTMLVideoElement | null>;
  containerRef: React.RefObject<HTMLDivElement | null>;
  state: VideoPlayerState;
  actions: VideoPlayerActions;
}

export const WebPlayerView: React.FC<WebPlayerViewProps> = ({
  videoRef,
  containerRef,
  state,
  actions,
}) => {
  const [controlsVisible, setControlsVisible] = useState(true);
  const hideTimerRef = useRef<number | null>(null);

  const [audioAnchor, setAudioAnchor] = useState<HTMLElement | null>(null);
  const [subAnchor, setSubAnchor] = useState<HTMLElement | null>(null);
  const [modeAnchor, setModeAnchor] = useState<HTMLElement | null>(null);

  const revealControls = () => {
    setControlsVisible(true);
    if (hideTimerRef.current) window.clearTimeout(hideTimerRef.current);
    hideTimerRef.current = window.setTimeout(() => {
      if (state.isPlaying) setControlsVisible(false);
    }, 3000);
  };

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const tag = (document.activeElement?.tagName || '').toLowerCase();
      if (tag === 'input' || tag === 'textarea') return;
      revealControls();
      if (e.key === ' ' || e.key.toLowerCase() === 'k') {
        e.preventDefault();
        actions.togglePlay();
      } else if (e.key === 'ArrowLeft') {
        e.preventDefault();
        actions.seekBy(-10);
      } else if (e.key === 'ArrowRight') {
        e.preventDefault();
        actions.seekBy(10);
      } else if (e.key === 'ArrowUp') {
        e.preventDefault();
        actions.setVolume(state.volume + 0.1);
      } else if (e.key === 'ArrowDown') {
        e.preventDefault();
        actions.setVolume(state.volume - 0.1);
      } else if (e.key.toLowerCase() === 'f') {
        e.preventDefault();
        actions.toggleFullscreen();
      } else if (e.key.toLowerCase() === 'm') {
        e.preventDefault();
        actions.toggleMute();
      } else if (e.key === 'Escape') {
        actions.closePlayer();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  });

  const meta = state.metadata;
  const mediaBadge = buildMediaBadge(meta, state.streamMode);

  return (
    <Box
      ref={containerRef}
      onMouseMove={revealControls}
      sx={{
        position: 'fixed',
        inset: 0,
        backgroundColor: COLORS.pureBlack,
        zIndex: 1300,
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        cursor: controlsVisible ? 'default' : 'none',
      }}
    >
      <video
        ref={videoRef}
        onClick={actions.togglePlay}
        style={{ width: '100%', height: '100%', objectFit: 'contain' }}
      />

      {state.isLoading && (
        <CircularProgress
          size={44}
          sx={{ position: 'absolute', color: COLORS.white, pointerEvents: 'none' }}
        />
      )}

      {state.error && (
        <Paper
          sx={{
            position: 'absolute',
            p: 2,
            backgroundColor: COLORS.slateDark,
            border: `1px solid ${COLORS.redDanger}`,
            textAlign: 'center',
          }}
        >
          <Typography color="error" variant="body2" sx={{ mb: 1 }}>
            {state.error}
          </Typography>
          <Button variant="outlined" onClick={actions.closePlayer}>
            Back
          </Button>
        </Paper>
      )}

      {state.autoNextCountdown !== null && state.nextVideo && (
        <Paper
          sx={{
            position: 'absolute',
            bottom: 90,
            right: 24,
            p: 1.5,
            backgroundColor: COLORS.slateDark,
            border: `1px solid ${COLORS.grayBorder}`,
            zIndex: 10,
          }}
        >
          <Typography variant="caption" sx={{ color: COLORS.grayMuted }}>
            UP NEXT IN {state.autoNextCountdown}S
          </Typography>
          <Typography variant="body2" sx={{ fontWeight: 700, mb: 1 }} noWrap>
            {state.nextVideo.name}
          </Typography>
          <Stack direction="row" spacing={1}>
            <Button variant="contained" startIcon={<SkipNextIcon />} onClick={actions.playNext}>
              Play Next
            </Button>
            <Button variant="outlined" onClick={actions.cancelAutoNext}>
              Cancel
            </Button>
          </Stack>
        </Paper>
      )}

      {/* Top Overlay */}
      <Box
        sx={{
          position: 'absolute',
          top: 0,
          left: 0,
          right: 0,
          p: 1.5,
          background: 'linear-gradient(180deg, rgba(0,0,0,0.85) 0%, transparent 100%)',
          display: 'flex',
          alignItems: 'center',
          gap: 1.5,
          opacity: controlsVisible ? 1 : 0,
          transition: 'opacity 180ms ease',
          pointerEvents: controlsVisible ? 'auto' : 'none',
        }}
      >
        <IconButton onClick={actions.closePlayer} sx={{ color: COLORS.white }}>
          <ArrowBackIcon />
        </IconButton>
        <Typography variant="subtitle1" sx={{ fontWeight: 700, flex: 1 }} noWrap>
          {meta?.title || 'Loading...'}
        </Typography>
        {mediaBadge && (
          <Chip
            size="small"
            label={mediaBadge}
            sx={{ backgroundColor: COLORS.slateSurface, color: COLORS.grayMuted, borderRadius: 1 }}
          />
        )}
      </Box>

      {/* Bottom Controls */}
      <Box
        sx={{
          position: 'absolute',
          bottom: 0,
          left: 0,
          right: 0,
          p: 1.5,
          background: 'linear-gradient(0deg, rgba(0,0,0,0.9) 0%, transparent 100%)',
          opacity: controlsVisible ? 1 : 0,
          transition: 'opacity 180ms ease',
          pointerEvents: controlsVisible ? 'auto' : 'none',
        }}
      >
        <Slider
          size="small"
          min={0}
          max={state.duration || 100}
          value={Math.min(state.currentTime, state.duration || 100)}
          onChange={(_e, val) => actions.seekTo(val as number)}
          sx={{
            color: COLORS.white,
            py: 0.5,
            '& .MuiSlider-rail': { backgroundColor: COLORS.grayBorder },
          }}
        />

        <Stack direction="row" alignItems="center" spacing={1}>
          <IconButton
            onClick={actions.playPrev}
            disabled={!state.prevVideo}
            sx={{ color: COLORS.white, '&.Mui-disabled': { color: COLORS.grayBorder } }}
            title="Previous Video"
          >
            <SkipPreviousIcon />
          </IconButton>

          <IconButton onClick={actions.togglePlay} sx={{ color: COLORS.white }}>
            {state.isPlaying ? <PauseIcon /> : <PlayArrowIcon />}
          </IconButton>

          <IconButton
            onClick={actions.playNext}
            disabled={!state.nextVideo}
            sx={{ color: COLORS.white, '&.Mui-disabled': { color: COLORS.grayBorder } }}
            title="Next Video"
          >
            <SkipNextIcon />
          </IconButton>

          <IconButton
            onClick={actions.restartVideo}
            sx={{ color: COLORS.white }}
            title="Restart from Beginning"
          >
            <ReplayIcon fontSize="small" />
          </IconButton>

          <IconButton onClick={actions.toggleMute} sx={{ color: COLORS.white }}>
            {state.isMuted || state.volume === 0 ? <VolumeOffIcon /> : <VolumeUpIcon />}
          </IconButton>
          <Slider
            size="small"
            min={0}
            max={1}
            step={0.05}
            value={state.isMuted ? 0 : state.volume}
            onChange={(_e, val) => actions.setVolume(val as number)}
            sx={{ width: 80, color: COLORS.white }}
          />

          <Typography variant="caption" sx={{ color: COLORS.grayMuted, ml: 1, flex: 1 }}>
            {formatDuration(state.currentTime)} / {formatDuration(state.duration)}
          </Typography>

          {meta && meta.audioTracks.length > 0 && (
            <Button
              size="small"
              startIcon={<AudiotrackIcon fontSize="small" />}
              onClick={(e) => setAudioAnchor(e.currentTarget)}
              sx={{ color: COLORS.white }}
            >
              Audio
            </Button>
          )}

          {meta && meta.subtitleTracks.length > 0 && (
            <Button
              size="small"
              startIcon={<SubtitlesIcon fontSize="small" />}
              onClick={(e) => setSubAnchor(e.currentTarget)}
              sx={{ color: COLORS.white }}
            >
              Subtitles
            </Button>
          )}

          <IconButton
            size="small"
            onClick={(e) => setModeAnchor(e.currentTarget)}
            sx={{ color: COLORS.white }}
            title="Stream Mode"
          >
            <SettingsIcon fontSize="small" />
          </IconButton>

          <IconButton onClick={actions.toggleFullscreen} sx={{ color: COLORS.white }}>
            {state.isFullscreen ? <FullscreenExitIcon /> : <FullscreenIcon />}
          </IconButton>
        </Stack>
      </Box>

      {/* Audio Track Menu */}
      <Menu anchorEl={audioAnchor} open={Boolean(audioAnchor)} onClose={() => setAudioAnchor(null)}>
        {meta?.audioTracks.map((t) => (
          <MenuItem
            key={t.index}
            selected={state.activeAudioTrack === t.index}
            onClick={() => {
              setAudioAnchor(null);
              actions.setAudioTrack(t.index);
            }}
          >
            {t.title} ({t.codec})
          </MenuItem>
        ))}
      </Menu>

      {/* Subtitle Track Menu */}
      <Menu anchorEl={subAnchor} open={Boolean(subAnchor)} onClose={() => setSubAnchor(null)}>
        <MenuItem
          selected={state.activeSubtitleTrack === null}
          onClick={() => {
            setSubAnchor(null);
            actions.setSubtitleTrack(null);
          }}
        >
          Off
        </MenuItem>
        {meta?.subtitleTracks.map((t) => (
          <MenuItem
            key={t.index}
            selected={state.activeSubtitleTrack === t.index}
            onClick={() => {
              setSubAnchor(null);
              actions.setSubtitleTrack(t.index);
            }}
          >
            {t.title} ({t.codec})
          </MenuItem>
        ))}
      </Menu>

      {/* Stream Mode Menu */}
      <Menu anchorEl={modeAnchor} open={Boolean(modeAnchor)} onClose={() => setModeAnchor(null)}>
        {(['auto', 'direct', 'hls'] as StreamModePref[]).map((m) => (
          <MenuItem
            key={m}
            selected={state.streamModePref === m}
            onClick={() => {
              setModeAnchor(null);
              actions.setStreamModePref(m);
            }}
          >
            Stream: {m.toUpperCase()}
          </MenuItem>
        ))}
      </Menu>
    </Box>
  );
};
