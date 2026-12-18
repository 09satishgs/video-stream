import { useCallback, useEffect, useRef, useState } from 'react';
import Hls from 'hls.js';
import { apiFetch } from '../api/client';
import type { VideoMetadata } from '../types/api';

export type StreamModePref = 'auto' | 'direct' | 'hls';

export interface NextVideoInfo {
  path: string;
  name: string;
}

export interface VideoPlayerState {
  isPlaying: boolean;
  currentTime: number;
  duration: number;
  buffered: number;
  volume: number;
  isMuted: boolean;
  isFullscreen: boolean;
  isLoading: boolean;
  error: string | null;
  metadata: VideoMetadata | null;
  activeAudioTrack: number | null;
  activeSubtitleTrack: number | null;
  streamMode: 'direct' | 'hls';
  streamModePref: StreamModePref;
  prevVideo: NextVideoInfo | null;
  nextVideo: NextVideoInfo | null;
  autoNextCountdown: number | null;
}

export interface VideoPlayerActions {
  togglePlay: () => void;
  seekTo: (seconds: number) => void;
  seekBy: (deltaSeconds: number) => void;
  restartVideo: () => void;
  setVolume: (vol: number) => void;
  toggleMute: () => void;
  toggleFullscreen: () => void;
  setAudioTrack: (index: number | null) => void;
  setSubtitleTrack: (index: number | null) => void;
  setStreamModePref: (mode: StreamModePref) => void;
  playPrev: () => void;
  playNext: () => void;
  cancelAutoNext: () => void;
  closePlayer: () => void;
}

function resolveStartPosition(
  initialTime: number | undefined,
  saved: VideoMetadata['savedProgress']
): number {
  if (typeof initialTime === 'number') return initialTime;
  if (saved && saved.positionSeconds >= 5) return saved.positionSeconds;
  return 0;
}

function buildPlayHash(path: string, start = 0): string {
  return `#/play?path=${encodeURIComponent(path)}&start=${start}`;
}

export function useVideoPlayer(
  videoPath: string,
  initialTime?: number,
  onNavigate?: (hash: string) => void,
  onClose?: () => void
) {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const containerRef = useRef<HTMLDivElement | null>(null);
  const hlsRef = useRef<Hls | null>(null);
  const streamOffsetRef = useRef<number>(0);
  const activeModeRef = useRef<'direct' | 'hls'>('direct');

  const [state, setState] = useState<VideoPlayerState>({
    isPlaying: false,
    currentTime: 0,
    duration: 0,
    buffered: 0,
    volume: 1,
    isMuted: false,
    isFullscreen: false,
    isLoading: true,
    error: null,
    metadata: null,
    activeAudioTrack: null,
    activeSubtitleTrack: null,
    streamMode: 'direct',
    streamModePref: 'auto',
    prevVideo: null,
    nextVideo: null,
    autoNextCountdown: null,
  });

  const latestStateRef = useRef(state);
  latestStateRef.current = state;

  const syncProgress = useCallback(async () => {
    const s = latestStateRef.current;
    if (!s.metadata || s.duration <= 0) return;
    try {
      await apiFetch('/playback/progress', {
        method: 'POST',
        body: JSON.stringify({
          path: videoPath,
          positionSeconds: s.currentTime,
          durationSeconds: s.duration,
          audioTrackIndex: s.activeAudioTrack,
          subtitleTrackIndex: s.activeSubtitleTrack,
        }),
      });
    } catch {
      // ignore background progress sync errors
    }
  }, [videoPath]);

  const loadStream = useCallback(
    async (
      _meta: VideoMetadata,
      startTime: number,
      audioTrack: number | null,
      subtitleTrack: number | null,
      modePref: StreamModePref
    ) => {
      setState((prev) => ({ ...prev, isLoading: true, error: null }));
      try {
        const res = await apiFetch<{
          url: string;
          mode: 'direct' | 'hls';
          startTime: number;
        }>('/video/play-url', {
          method: 'POST',
          body: JSON.stringify({
            path: videoPath,
            startTime,
            audioTrack,
            subtitleTrack,
            mode: modePref,
          }),
        });

        const videoEl = videoRef.current;
        if (!videoEl) return;

        if (hlsRef.current) {
          hlsRef.current.destroy();
          hlsRef.current = null;
        }

        activeModeRef.current = res.mode;
        streamOffsetRef.current = 0;

        setState((prev) => ({
          ...prev,
          streamMode: res.mode,
          currentTime: res.startTime,
        }));

        if (res.mode === 'hls' && Hls.isSupported()) {
          const targetStart = res.startTime > 0 ? res.startTime : 0;
          const hls = new Hls({
            enableWorker: true,
            lowLatencyMode: false,
            capLevelToPlayerSize: false,
            autoStartLoad: false,
            startPosition: targetStart > 0 ? targetStart : -1,
          });
          hlsRef.current = hls;
          hls.loadSource(res.url);
          hls.attachMedia(videoEl);
          hls.on(Hls.Events.MANIFEST_PARSED, () => {
            if (targetStart > 0) {
              videoEl.currentTime = targetStart;
            }
            hls.startLoad(targetStart > 0 ? targetStart : -1);
            const onCanPlay = () => {
              videoEl.removeEventListener('canplay', onCanPlay);
              setState((prev) => ({ ...prev, isLoading: false }));
              videoEl.play().catch(() => {});
            };
            videoEl.addEventListener('canplay', onCanPlay);
          });
          hls.on(Hls.Events.ERROR, (_evt, data) => {
            if (data.fatal) {
              setState((prev) => ({
                ...prev,
                isLoading: false,
                error: `Playback error (${data.type})`,
              }));
            }
          });
        } else {
          videoEl.src = res.url;
          const onLoaded = () => {
            if (res.startTime > 0) {
              videoEl.currentTime = res.startTime;
            }
            setState((prev) => ({ ...prev, isLoading: false }));
            videoEl.play().catch(() => {});
            videoEl.removeEventListener('loadedmetadata', onLoaded);
          };
          videoEl.addEventListener('loadedmetadata', onLoaded);
        }
      } catch (err) {
        setState((prev) => ({
          ...prev,
          isLoading: false,
          error: err instanceof Error ? err.message : 'Failed to start playback',
        }));
      }
    },
    [videoPath]
  );

  // Initial metadata + stream load
  useEffect(() => {
    let cancelled = false;

    const init = async () => {
      setState((prev) => ({
        ...prev,
        isLoading: true,
        error: null,
        autoNextCountdown: null,
      }));

      try {
        const [meta, adjRes] = await Promise.all([
          apiFetch<VideoMetadata>(`/video/metadata?path=${encodeURIComponent(videoPath)}`),
          apiFetch<{ prev: NextVideoInfo | null; next: NextVideoInfo | null }>(
            `/video/next?path=${encodeURIComponent(videoPath)}`
          ).catch(() => ({ prev: null, next: null })),
        ]);
        if (cancelled) return;

        const saved = meta.savedProgress;
        const startAt = resolveStartPosition(initialTime, saved);

        let defaultAudio: number | null =
          saved?.audioTrackIndex ??
          meta.audioTracks.find((t) => t.isDefault)?.index ??
          meta.audioTracks[0]?.index ??
          null;
        let defaultSub: number | null = saved?.subtitleTrackIndex ?? null;

        // For a new video (no saved progress), ask backend TrackPreferenceService for top-ranked tracks
        if (!saved) {
          try {
            const resolved = await apiFetch<{
              audioTrackIndex: number | null;
              subtitleTrackIndex: number | null;
            }>('/video/resolve-tracks', {
              method: 'POST',
              body: JSON.stringify({
                audioTracks: meta.audioTracks,
                subtitleTracks: meta.subtitleTracks,
              }),
            });
            if (cancelled) return;
            defaultAudio = resolved.audioTrackIndex;
            defaultSub = resolved.subtitleTrackIndex;
          } catch {
            // fallback to defaults above
          }
        }

        setState((prev) => ({
          ...prev,
          metadata: meta,
          duration: meta.durationSeconds || saved?.durationSeconds || 0,
          activeAudioTrack: defaultAudio,
          activeSubtitleTrack: defaultSub,
          prevVideo: adjRes.prev,
          nextVideo: adjRes.next,
        }));

        await loadStream(meta, startAt, defaultAudio, defaultSub, 'auto');
      } catch (err) {
        if (cancelled) return;
        setState((prev) => ({
          ...prev,
          isLoading: false,
          error: err instanceof Error ? err.message : 'Failed to load video metadata',
        }));
      }
    };

    void init();

    return () => {
      cancelled = true;
      void syncProgress();
      if (hlsRef.current) {
        hlsRef.current.destroy();
        hlsRef.current = null;
      }
    };
  }, [videoPath, initialTime, loadStream, syncProgress]);

  // 5-second periodic progress sync
  useEffect(() => {
    const interval = setInterval(() => {
      if (latestStateRef.current.isPlaying) {
        void syncProgress();
      }
    }, 5000);
    return () => clearInterval(interval);
  }, [syncProgress]);

  // Video element event listeners
  useEffect(() => {
    const videoEl = videoRef.current;
    if (!videoEl) return;

    const onPlay = () => setState((prev) => ({ ...prev, isPlaying: true }));
    const onPause = () => {
      setState((prev) => ({ ...prev, isPlaying: false }));
      void syncProgress();
    };
    const onTimeUpdate = () => {
      if (latestStateRef.current.isLoading) return;
      const actualTime = streamOffsetRef.current + (videoEl.currentTime || 0);
      const dur =
        latestStateRef.current.metadata?.durationSeconds ||
        (Number.isFinite(videoEl.duration) ? streamOffsetRef.current + videoEl.duration : 0);

      let bufferedEnd = 0;
      if (videoEl.buffered.length > 0) {
        bufferedEnd = streamOffsetRef.current + videoEl.buffered.end(videoEl.buffered.length - 1);
      }

      setState((prev) => ({
        ...prev,
        currentTime: actualTime,
        duration: dur || prev.duration,
        buffered: bufferedEnd,
      }));
    };
    const onEnded = () => {
      setState((prev) => ({
        ...prev,
        isPlaying: false,
        autoNextCountdown: prev.nextVideo ? 5 : null,
      }));
      void syncProgress();
    };
    const onVolumeChange = () => {
      setState((prev) => ({
        ...prev,
        volume: videoEl.volume,
        isMuted: videoEl.muted,
      }));
    };

    videoEl.addEventListener('play', onPlay);
    videoEl.addEventListener('pause', onPause);
    videoEl.addEventListener('timeupdate', onTimeUpdate);
    videoEl.addEventListener('ended', onEnded);
    videoEl.addEventListener('volumechange', onVolumeChange);

    return () => {
      videoEl.removeEventListener('play', onPlay);
      videoEl.removeEventListener('pause', onPause);
      videoEl.removeEventListener('timeupdate', onTimeUpdate);
      videoEl.removeEventListener('ended', onEnded);
      videoEl.removeEventListener('volumechange', onVolumeChange);
    };
  }, [syncProgress]);

  // Auto-next countdown timer
  useEffect(() => {
    if (state.autoNextCountdown === null) return;
    if (state.autoNextCountdown <= 0) {
      if (state.nextVideo && onNavigate) {
        onNavigate(buildPlayHash(state.nextVideo.path));
      }
      return;
    }
    const t = setTimeout(() => {
      setState((prev) =>
        prev.autoNextCountdown !== null
          ? { ...prev, autoNextCountdown: prev.autoNextCountdown - 1 }
          : prev
      );
    }, 1000);
    return () => clearTimeout(t);
  }, [state.autoNextCountdown, state.nextVideo, onNavigate]);

  // Fullscreen listener
  useEffect(() => {
    const onFs = () => {
      setState((prev) => ({ ...prev, isFullscreen: Boolean(document.fullscreenElement) }));
    };
    document.addEventListener('fullscreenchange', onFs);
    return () => document.removeEventListener('fullscreenchange', onFs);
  }, []);

  const togglePlay = useCallback(() => {
    const v = videoRef.current;
    if (!v) return;
    if (v.paused) v.play().catch(() => {});
    else v.pause();
  }, []);

  const seekTo = useCallback((seconds: number) => {
    const s = latestStateRef.current;
    const target = Math.max(0, Math.min(s.duration || seconds, seconds));
    const v = videoRef.current;
    if (!v) return;

    v.currentTime = target;
    setState((prev) => ({ ...prev, currentTime: target }));
  }, []);

  const seekBy = useCallback(
    (deltaSeconds: number) => {
      seekTo(latestStateRef.current.currentTime + deltaSeconds);
    },
    [seekTo]
  );

  const restartVideo = useCallback(() => {
    seekTo(0);
    videoRef.current?.play().catch(() => {});
  }, [seekTo]);

  const setVolume = useCallback((vol: number) => {
    const v = videoRef.current;
    if (!v) return;
    const clamped = Math.max(0, Math.min(1, vol));
    v.volume = clamped;
    v.muted = clamped === 0;
  }, []);

  const toggleMute = useCallback(() => {
    const v = videoRef.current;
    if (!v) return;
    v.muted = !v.muted;
  }, []);

  const toggleFullscreen = useCallback(() => {
    const el = containerRef.current;
    if (!el) return;
    if (!document.fullscreenElement) {
      el.requestFullscreen().catch(() => {});
    } else {
      document.exitFullscreen().catch(() => {});
    }
  }, []);

  const setAudioTrack = useCallback(
    (index: number | null) => {
      const s = latestStateRef.current;
      setState((prev) => ({ ...prev, activeAudioTrack: index }));
      if (index !== null && s.metadata) {
        const track = s.metadata.audioTracks.find((t) => t.index === index);
        if (track) {
          void apiFetch('/video/track-preference', {
            method: 'POST',
            body: JSON.stringify({ trackType: 'audio', title: track.title }),
          }).catch(() => {});
        }
      }
      if (s.metadata) {
        void loadStream(
          s.metadata,
          s.currentTime,
          index,
          s.activeSubtitleTrack,
          s.streamModePref
        );
      }
    },
    [loadStream]
  );

  const setSubtitleTrack = useCallback(
    (index: number | null) => {
      const s = latestStateRef.current;
      setState((prev) => ({ ...prev, activeSubtitleTrack: index }));
      if (index !== null && s.metadata) {
        const track = s.metadata.subtitleTracks.find((t) => t.index === index);
        if (track) {
          void apiFetch('/video/track-preference', {
            method: 'POST',
            body: JSON.stringify({ trackType: 'subtitle', title: track.title }),
          }).catch(() => {});
        }
      }
      if (s.metadata) {
        void loadStream(
          s.metadata,
          s.currentTime,
          s.activeAudioTrack,
          index,
          s.streamModePref
        );
      }
    },
    [loadStream]
  );

  const setStreamModePref = useCallback(
    (mode: StreamModePref) => {
      const s = latestStateRef.current;
      setState((prev) => ({ ...prev, streamModePref: mode }));
      if (s.metadata) {
        void loadStream(
          s.metadata,
          s.currentTime,
          s.activeAudioTrack,
          s.activeSubtitleTrack,
          mode
        );
      }
    },
    [loadStream]
  );

  const playPrev = useCallback(() => {
    const prev = latestStateRef.current.prevVideo;
    if (prev && onNavigate) {
      void syncProgress();
      onNavigate(buildPlayHash(prev.path));
    }
  }, [onNavigate, syncProgress]);

  const playNext = useCallback(() => {
    const next = latestStateRef.current.nextVideo;
    if (next && onNavigate) {
      void syncProgress();
      onNavigate(buildPlayHash(next.path));
    }
  }, [onNavigate, syncProgress]);

  const cancelAutoNext = useCallback(() => {
    setState((prev) => ({ ...prev, autoNextCountdown: null }));
  }, []);

  const closePlayer = useCallback(() => {
    void syncProgress();
    if (document.fullscreenElement) {
      document.exitFullscreen().catch(() => {});
    }
    if (onClose) onClose();
    else if (onNavigate) onNavigate('#/home');
  }, [onClose, onNavigate, syncProgress]);

  return {
    videoRef,
    containerRef,
    state,
    actions: {
      togglePlay,
      seekTo,
      seekBy,
      restartVideo,
      setVolume,
      toggleMute,
      toggleFullscreen,
      setAudioTrack,
      setSubtitleTrack,
      setStreamModePref,
      playPrev,
      playNext,
      cancelAutoNext,
      closePlayer,
    } satisfies VideoPlayerActions,
  };
}
