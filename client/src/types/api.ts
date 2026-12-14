export interface PublicProfile {
  id: string;
  name: string;
  hasPin: boolean;
  isAdmin: boolean;
}

export interface AuthenticatedProfile {
  id: string;
  name: string;
  isAdmin: boolean;
  allowedPaths: string[];
}

export interface ExplorerItem {
  name: string;
  path: string;
  type: 'folder' | 'video';
  sizeBytes?: number;
  modifiedAt?: string;
  isPinned?: boolean;
  thumbnailUrl?: string | null;
  progress?: {
    positionSeconds: number;
    durationSeconds: number;
    audioTrackIndex: number | null;
    subtitleTrackIndex: number | null;
    updatedAt: string;
  } | null;
}

export interface PinnedFolder {
  id: number;
  folderPath: string;
  displayName: string;
  thumbnailUrl: string | null;
  createdAt: string;
}

export interface BookmarkVideoItem {
  videoPath: string;
  title: string;
  folderPath: string;
  folderName: string;
  thumbnailUrl: string | null;
  createdAt: string;
}

export interface BookmarkCollection {
  title: string;
  items: BookmarkVideoItem[];
}

export interface RecentVideoItem {
  path: string;
  title: string;
  folderPath: string;
  folderName: string;
  thumbnailUrl: string | null;
  createdAt: string;
}

export interface ContinueWatchingItem {
  path: string;
  title: string;
  folderPath: string;
  positionSeconds: number;
  durationSeconds: number;
  audioTrackIndex: number | null;
  subtitleTrackIndex: number | null;
  thumbnailUrl: string | null;
  updatedAt: string;
}

export interface WatchHistoryItem {
  path: string;
  title: string;
  folderPath: string;
  watchedAt: string;
  positionSeconds: number;
  durationSeconds: number;
  thumbnailUrl: string | null;
}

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

export interface ImageSearchResult {
  title: string;
  image: string;
  thumbnail: string;
  source: string;
  width: number;
  height: number;
}
