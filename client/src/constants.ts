export const MEDIA_ITEM_TYPE = {
  FOLDER: 'folder',
  VIDEO: 'video',
} as const;

export type MediaItemType = (typeof MEDIA_ITEM_TYPE)[keyof typeof MEDIA_ITEM_TYPE];

export function getErrorMessage(err: unknown, fallback: string): string {
  return err instanceof Error ? err.message : fallback;
}
