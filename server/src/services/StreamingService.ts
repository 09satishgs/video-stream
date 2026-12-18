import fs from 'node:fs/promises';
import path from 'node:path';
import crypto from 'node:crypto';
import type { Request, Response } from 'express';
import { Readable } from 'node:stream';
import { config } from '../config.js';
import { pool } from '../db/index.js';
import type { AuthenticatedProfile } from './AuthService.js';
import { AuthService } from './AuthService.js';
import { ThumbnailService } from './ThumbnailService.js';
import {
  getBaseName,
  getParentPath,
  isSupportedVideo,
  naturalSort,
  normalizeMediaPath,
} from '../utils/pathUtils.js';
import {
  DEFAULT_HLS_TRANSCODE_PARAMS,
  ERROR_MESSAGES,
  STREAM_PROXY_BASE,
} from '../constants.js';

export interface VideoTrackInfo {
  codec: string;
  width?: number;
  height?: number;
  bitrate?: number;
}

export interface AudioTrackInfo {
  index: number;
  language: string;
  title: string;
  codec: string;
  channels?: number;
  isDefault: boolean;
}

export interface SubtitleTrackInfo {
  index: number;
  language: string;
  title: string;
  codec: string;
  isExternal: boolean;
  isDefault: boolean;
}

export interface VideoMetadata {
  itemId: string;
  path: string;
  title: string;
  durationSeconds: number;
  totalSizeBytes: number;
  container: string;
  videoStream: VideoTrackInfo | null;
  audioTracks: AudioTrackInfo[];
  subtitleTracks: SubtitleTrackInfo[];
  supportsDirectPlay: boolean;
  savedProgress?: {
    positionSeconds: number;
    durationSeconds: number;
    audioTrackIndex: number | null;
    subtitleTrackIndex: number | null;
  } | null;
}

interface JellyfinMediaStream {
  Type?: string;
  Index?: number;
  Language?: string;
  DisplayTitle?: string;
  Title?: string;
  Codec?: string;
  Width?: number;
  Height?: number;
  BitRate?: number;
  Channels?: number;
  IsDefault?: boolean;
  IsExternal?: boolean;
}

interface JellyfinMediaSource {
  Id?: string;
  Container?: string;
  Size?: number;
  RunTimeTicks?: number;
  SupportsDirectPlay?: boolean;
  MediaStreams?: JellyfinMediaStream[];
}

interface JellyfinItem {
  Id: string;
  Name?: string;
  Path?: string;
  Container?: string;
  RunTimeTicks?: number;
  MediaSources?: JellyfinMediaSource[];
}

const DIRECT_PLAY_CONTAINERS = new Set(['mp4', 'm4v', 'webm', 'mov']);
const DIRECT_PLAY_VIDEO_CODECS = new Set(['h264', 'avc', 'avc1', 'vp8', 'vp9', 'av1']);

function isEnglishSubtitle(s: JellyfinMediaStream): boolean {
  const lang = (s.Language || '').trim().toLowerCase();
  const title = (s.DisplayTitle || s.Title || '').trim().toLowerCase();
  if (/^en\b|^eng\b|english|-eng$/i.test(lang)) return true;
  if (/\benglish\b|\beng\b|-eng\b/i.test(title)) return true;
  return false;
}

export class StreamingService {
  private static jellyfinHeaders(): Record<string, string> {
    return {
      Authorization: `MediaBrowser Token="${config.jellyfinApiKey}"`,
      Accept: 'application/json',
    };
  }

  private static async fetchJellyfinJson<T>(apiPath: string, init?: RequestInit): Promise<T> {
    const url = `${config.jellyfinUrl}${apiPath}`;
    const res = await fetch(url, {
      ...init,
      headers: {
        ...StreamingService.jellyfinHeaders(),
        ...(init?.headers || {}),
      },
    });
    if (!res.ok) {
      const text = await res.text().catch(() => '');
      const err = new Error(
        `Jellyfin API error ${res.status} on ${apiPath}: ${text.slice(0, 200)}`
      ) as Error & { status?: number };
      err.status = res.status === 404 ? 404 : 502;
      throw err;
    }
    return (await res.json()) as T;
  }

  static async resolveItemIdByPath(videoPath: string): Promise<JellyfinItem> {
    const normalized = normalizeMediaPath(videoPath);

    const queryItems = async (): Promise<JellyfinItem | null> => {
      const params = new URLSearchParams({
        Recursive: 'true',
        IncludeItemTypes: 'Video,Movie,Episode',
        Fields: 'Path,MediaSources,Container,RunTimeTicks',
      });
      if (config.jellyfinLibraryId) {
        params.set('ParentId', config.jellyfinLibraryId);
      }
      const data = await StreamingService.fetchJellyfinJson<{ Items?: JellyfinItem[] }>(
        `/Items?${params.toString()}`
      );
      const exact = data.Items?.find(
        (item) => item.Path && normalizeMediaPath(item.Path) === normalized
      );
      return exact ?? null;
    };

    let found = await queryItems();
    if (found) return found;

    // Trigger targeted Jellyfin library scan and retry briefly
    try {
      await fetch(`${config.jellyfinUrl}/Library/Media/Updated`, {
        method: 'POST',
        headers: {
          ...StreamingService.jellyfinHeaders(),
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          Updates: [{ Path: normalized, UpdateType: 'Created' }],
        }),
      });
    } catch {
      // ignore scan trigger failure
    }

    for (let attempt = 0; attempt < 2; attempt++) {
      await new Promise((r) => setTimeout(r, 1200));
      found = await queryItems();
      if (found) return found;
    }

    const err = new Error('Media item is not yet indexed in Jellyfin') as Error & {
      status?: number;
    };
    err.status = 202;
    throw err;
  }

  static async getMetadata(
    profile: AuthenticatedProfile,
    videoPath: string
  ): Promise<VideoMetadata> {
    const normalized = normalizeMediaPath(videoPath);
    if (!AuthService.isPathAllowed(normalized, profile.allowedPaths)) {
      const err = new Error(ERROR_MESSAGES.ACCESS_DENIED) as Error & { status?: number };
      err.status = 403;
      throw err;
    }

    const item = await StreamingService.resolveItemIdByPath(normalized);
    const playbackInfo = await StreamingService.fetchJellyfinJson<{
      MediaSources?: JellyfinMediaSource[];
    }>(`/Items/${item.Id}/PlaybackInfo`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({}),
    });

    const source = playbackInfo.MediaSources?.[0] ?? item.MediaSources?.[0];
    const streams = source?.MediaStreams ?? [];

    const videoRaw = streams.find((s) => s.Type === 'Video');
    const videoStream: VideoTrackInfo | null = videoRaw
      ? {
          codec: (videoRaw.Codec || 'unknown').toLowerCase(),
          width: videoRaw.Width,
          height: videoRaw.Height,
          bitrate: videoRaw.BitRate,
        }
      : null;

    const audioTracks: AudioTrackInfo[] = streams
      .filter((s) => s.Type === 'Audio' && s.Index !== undefined)
      .map((s) => ({
        index: s.Index!,
        language: s.Language || 'und',
        title: s.DisplayTitle || s.Title || `Audio ${s.Index}`,
        codec: (s.Codec || 'unknown').toLowerCase(),
        channels: s.Channels,
        isDefault: Boolean(s.IsDefault),
      }));

    const subtitleTracks: SubtitleTrackInfo[] = streams
      .filter((s) => s.Type === 'Subtitle' && s.Index !== undefined && isEnglishSubtitle(s))
      .map((s) => ({
        index: s.Index!,
        language: s.Language || 'eng',
        title: s.DisplayTitle || s.Title || `Subtitle ${s.Index}`,
        codec: (s.Codec || 'unknown').toLowerCase(),
        isExternal: Boolean(s.IsExternal),
        isDefault: Boolean(s.IsDefault),
      }));

    const container = (
      source?.Container ||
      item.Container ||
      path.posix.extname(normalized).replace(/^\./, '')
    ).toLowerCase();

    const durationTicks = source?.RunTimeTicks || item.RunTimeTicks || 0;
    const durationSeconds = durationTicks > 0 ? durationTicks / 10_000_000 : 0;

    let totalSizeBytes = source?.Size || 0;
    if (!totalSizeBytes) {
      try {
        const stat = await fs.stat(normalized);
        totalSizeBytes = stat.size;
      } catch {
        // ignore
      }
    }

    const supportsDirectPlay =
      DIRECT_PLAY_CONTAINERS.has(container) &&
      (!videoStream || DIRECT_PLAY_VIDEO_CODECS.has(videoStream.codec));

    const progressRes = await pool.query<{
      position_seconds: number;
      duration_seconds: number;
      audio_track_index: number | null;
      subtitle_track_index: number | null;
    }>(
      `SELECT position_seconds, duration_seconds, audio_track_index, subtitle_track_index
       FROM playback_progress WHERE profile_id = $1 AND video_path = $2`,
      [profile.id, normalized]
    );

    const savedRow = progressRes.rows[0];

    return {
      itemId: item.Id,
      path: normalized,
      title: item.Name || getBaseName(normalized),
      durationSeconds,
      totalSizeBytes,
      container,
      videoStream,
      audioTracks,
      subtitleTracks,
      supportsDirectPlay,
      savedProgress: savedRow
        ? {
            positionSeconds: savedRow.position_seconds,
            durationSeconds: savedRow.duration_seconds,
            audioTrackIndex: savedRow.audio_track_index,
            subtitleTrackIndex: savedRow.subtitle_track_index,
          }
        : null,
    };
  }

  static async getPlayUrl(
    profile: AuthenticatedProfile,
    sessionToken: string,
    opts: {
      path: string;
      startTime?: number;
      audioTrack?: number | null;
      subtitleTrack?: number | null;
      mode?: 'auto' | 'direct' | 'hls';
    }
  ): Promise<{
    url: string;
    mode: 'direct' | 'hls';
    itemId: string;
    startTime: number;
  }> {
    const metadata = await StreamingService.getMetadata(profile, opts.path);
    const startTime = Math.max(0, Number(opts.startTime) || 0);

    const defaultAudio = metadata.audioTracks.find((t) => t.isDefault)?.index ?? metadata.audioTracks[0]?.index ?? null;
    const hasCustomAudio =
      opts.audioTrack !== undefined &&
      opts.audioTrack !== null &&
      opts.audioTrack !== defaultAudio;
    const hasCustomSubtitle =
      opts.subtitleTrack !== undefined && opts.subtitleTrack !== null;

    let resolvedMode: 'direct' | 'hls';
    if (opts.mode === 'direct') {
      resolvedMode = 'direct';
    } else if (opts.mode === 'hls') {
      resolvedMode = 'hls';
    } else {
      // Auto: direct play compatible MP4/WebM on default tracks; HLS otherwise
      resolvedMode =
        metadata.supportsDirectPlay && !hasCustomAudio && !hasCustomSubtitle
          ? 'direct'
          : 'hls';
    }

    const playSessionId = crypto.randomUUID().replace(/-/g, '');

    if (resolvedMode === 'direct') {
      const proxyPath = `${STREAM_PROXY_BASE}/Videos/${metadata.itemId}/stream`;
      const query = new URLSearchParams({
        Static: 'true',
        MediaSourceId: metadata.itemId,
        token: sessionToken,
        mediaPath: metadata.path,
      });
      return {
        url: `${proxyPath}?${query.toString()}`,
        mode: 'direct',
        itemId: metadata.itemId,
        startTime,
      };
    }

    const hlsParams = new URLSearchParams({
      MediaSourceId: metadata.itemId,
      PlaySessionId: playSessionId,
      VideoCodec: DEFAULT_HLS_TRANSCODE_PARAMS.VideoCodec,
      AudioCodec: DEFAULT_HLS_TRANSCODE_PARAMS.AudioCodec,
      VideoBitrate: DEFAULT_HLS_TRANSCODE_PARAMS.VideoBitrate,
      MaxStreamingBitrate: DEFAULT_HLS_TRANSCODE_PARAMS.MaxStreamingBitrate,
      AudioBitrate: DEFAULT_HLS_TRANSCODE_PARAMS.AudioBitrate,
      MaxWidth: DEFAULT_HLS_TRANSCODE_PARAMS.MaxWidth,
      MaxHeight: DEFAULT_HLS_TRANSCODE_PARAMS.MaxHeight,
      TranscodingMaxAudioChannels: DEFAULT_HLS_TRANSCODE_PARAMS.TranscodingMaxAudioChannels,
      AllowVideoStreamCopy: DEFAULT_HLS_TRANSCODE_PARAMS.AllowVideoStreamCopy,
      AllowAudioStreamCopy: DEFAULT_HLS_TRANSCODE_PARAMS.AllowAudioStreamCopy,
      SegmentContainer: DEFAULT_HLS_TRANSCODE_PARAMS.SegmentContainer,
      MinSegments: DEFAULT_HLS_TRANSCODE_PARAMS.MinSegments,
      BreakOnNonKeyFrames: DEFAULT_HLS_TRANSCODE_PARAMS.BreakOnNonKeyFrames,
      token: sessionToken,
      mediaPath: metadata.path,
    });

    if (opts.audioTrack !== undefined && opts.audioTrack !== null) {
      hlsParams.set('AudioStreamIndex', String(opts.audioTrack));
    }
    if (opts.subtitleTrack !== undefined && opts.subtitleTrack !== null) {
      hlsParams.set('SubtitleStreamIndex', String(opts.subtitleTrack));
      hlsParams.set('SubtitleMethod', DEFAULT_HLS_TRANSCODE_PARAMS.SubtitleMethod);
    }

    const proxyPath = `${STREAM_PROXY_BASE}/Videos/${metadata.itemId}/master.m3u8`;

    return {
      url: `${proxyPath}?${hlsParams.toString()}`,
      mode: 'hls',
      itemId: metadata.itemId,
      startTime,
    };
  }

  static async proxyStream(req: Request, res: Response): Promise<void> {
    const profile = req.profile!;
    const sessionToken = req.sessionToken!;
    const mediaPath = typeof req.query.mediaPath === 'string' ? req.query.mediaPath : '';

    if (!mediaPath || !AuthService.isPathAllowed(mediaPath, profile.allowedPaths)) {
      res.status(403).json({ error: ERROR_MESSAGES.ACCESS_DENIED });
      return;
    }

    // Extract Jellyfin path after /api/stream/video/proxy
    const prefix = '/proxy';
    const idx = req.path.indexOf(prefix);
    const jellyfinSubPath = idx >= 0 ? req.path.slice(idx + prefix.length) : req.path;

    const forwardQuery = new URLSearchParams();
    for (const [k, v] of Object.entries(req.query)) {
      if (k === 'token' || k === 'mediaPath') continue;
      if (typeof v === 'string') {
        forwardQuery.set(k, v);
      }
    }

    const qs = forwardQuery.toString();
    const targetUrl = `${config.jellyfinUrl}${jellyfinSubPath}${qs ? `?${qs}` : ''}`;

    const forwardHeaders: Record<string, string> = {
      Authorization: `MediaBrowser Token="${config.jellyfinApiKey}"`,
    };
    if (req.headers.range) {
      forwardHeaders['Range'] = req.headers.range;
    }

    const upstream = await fetch(targetUrl, {
      method: req.method === 'HEAD' ? 'HEAD' : 'GET',
      headers: forwardHeaders,
    });

    const contentType = upstream.headers.get('content-type') || '';
    const isM3u8 =
      jellyfinSubPath.endsWith('.m3u8') ||
      contentType.includes('mpegurl') ||
      contentType.includes('m3u8');

    if (isM3u8 && upstream.ok) {
      const rawPlaylist = await upstream.text();
      const baseDir = path.posix.dirname(jellyfinSubPath);
      const rewriteUri = (rawUri: string): string => {
        const resolvedSubPath = rawUri.startsWith('/')
          ? rawUri
          : path.posix.join(baseDir, rawUri);
        const [subPathname, subSearch] = resolvedSubPath.split('?');
        const params = new URLSearchParams(subSearch || '');
        params.set('token', sessionToken);
        params.set('mediaPath', mediaPath);
        return `${STREAM_PROXY_BASE}${subPathname}?${params.toString()}`;
      };

      const rewritten = rawPlaylist
        .split('\n')
        .map((line) => {
          const trimmed = line.trim();
          if (!trimmed) {
            return line;
          }
          if (trimmed.startsWith('#EXT-X-MAP:')) {
            return line.replace(/URI="([^"]+)"/, (_m, uri: string) => `URI="${rewriteUri(uri)}"`);
          }
          if (trimmed.startsWith('#')) {
            return line;
          }
          return rewriteUri(trimmed);
        })
        .join('\n');

      res.status(upstream.status);
      res.setHeader('Content-Type', 'application/vnd.apple.mpegurl');
      res.setHeader('Cache-Control', 'no-cache');
      res.send(rewritten);
      return;
    }

    res.status(upstream.status);
    for (const headerName of [
      'content-type',
      'content-length',
      'content-range',
      'accept-ranges',
      'cache-control',
    ]) {
      const val = upstream.headers.get(headerName);
      if (val) res.setHeader(headerName, val);
    }

    if (req.method === 'HEAD' || !upstream.body) {
      res.end();
      return;
    }

    const nodeStream = Readable.fromWeb(upstream.body as never);
    nodeStream.on('error', () => {
      if (!res.headersSent) res.status(502);
      res.end();
    });
    nodeStream.pipe(res);
  }

  static async serveThumbnail(req: Request, res: Response): Promise<void> {
    const profile = req.profile!;
    const rawPath = typeof req.query.path === 'string' ? req.query.path : '';
    if (!rawPath || !AuthService.isPathAllowed(rawPath, profile.allowedPaths)) {
      res.status(403).json({ error: ERROR_MESSAGES.ACCESS_DENIED });
      return;
    }

    const served = await ThumbnailService.serveThumbnailFile(rawPath, res);
    if (!served) {
      res.status(404).end();
    }
  }

  static async getAdjacentVideos(
    profile: AuthenticatedProfile,
    videoPath: string
  ): Promise<{
    next: { path: string; name: string } | null;
    prev: { path: string; name: string } | null;
  }> {
    const normalized = normalizeMediaPath(videoPath);
    if (!AuthService.isPathAllowed(normalized, profile.allowedPaths)) {
      const err = new Error(ERROR_MESSAGES.ACCESS_DENIED) as Error & { status?: number };
      err.status = 403;
      throw err;
    }

    const parentDir = getParentPath(normalized);
    const entries = await fs.readdir(parentDir, { withFileTypes: true });
    const videos = entries
      .filter((e) => e.isFile() && isSupportedVideo(e.name))
      .map((e) => e.name)
      .sort(naturalSort);

    const currentName = getBaseName(normalized);
    const idx = videos.indexOf(currentName);
    if (idx === -1) {
      return { next: null, prev: null };
    }

    const prevName = idx > 0 ? videos[idx - 1] : null;
    const nextName = idx + 1 < videos.length ? videos[idx + 1] : null;

    return {
      prev: prevName ? { name: prevName, path: path.posix.join(parentDir, prevName) } : null,
      next: nextName ? { name: nextName, path: path.posix.join(parentDir, nextName) } : null,
    };
  }

  static async refreshLibrary(): Promise<void> {
    const res = await fetch(`${config.jellyfinUrl}/Library/Refresh`, {
      method: 'POST',
      headers: StreamingService.jellyfinHeaders(),
    });
    if (!res.ok) {
      const err = new Error(`Jellyfin library refresh failed (${res.status})`) as Error & {
        status?: number;
      };
      err.status = 502;
      throw err;
    }
  }
}
