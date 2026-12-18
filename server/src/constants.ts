export const ERROR_MESSAGES = {
  ACCESS_DENIED: 'Access denied',
} as const;

export const MEDIA_ITEM_TYPE = {
  FOLDER: 'folder',
  VIDEO: 'video',
} as const;

export type MediaItemType = (typeof MEDIA_ITEM_TYPE)[keyof typeof MEDIA_ITEM_TYPE];

export const STREAM_PROXY_BASE = '/api/stream/video/proxy';
export const THUMBNAIL_API_PATH = '/api/stream/video/thumbnail';

export const DEFAULT_HLS_TRANSCODE_PARAMS = {
  VideoCodec: 'h264',
  AudioCodec: 'aac,mp3',
  VideoBitrate: '20000000',
  MaxStreamingBitrate: '20000000',
  AudioBitrate: '320000',
  MaxWidth: '1920',
  MaxHeight: '1080',
  TranscodingMaxAudioChannels: '6',
  AllowVideoStreamCopy: 'true',
  AllowAudioStreamCopy: 'true',
  SegmentContainer: 'mp4',
  MinSegments: '1',
  BreakOnNonKeyFrames: 'true',
  SubtitleMethod: 'Encode',
} as const;
