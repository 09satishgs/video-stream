export type RemoteShortcutVar =
  | 'DPAD_UP'
  | 'DPAD_DOWN'
  | 'DPAD_LEFT'
  | 'DPAD_RIGHT'
  | 'DPAD_OK'
  | 'NAV_BACK'
  | 'SCROLL_UP'
  | 'SCROLL_DOWN'
  | 'Go_To_Homepage'
  | 'Go_To_Explorer'
  | 'Go_To_History'
  | 'Toggle_Fullscreen'
  | 'Open_Bookmarks'
  | 'Sync_Library'
  | 'Explorer_Back'
  | 'Player_Back'
  | 'Player_Fullscreen'
  | 'Player_Seek_Back_30'
  | 'Player_Seek_Back_10'
  | 'Player_Prev'
  | 'Player_Play_Pause'
  | 'Player_Next'
  | 'Player_Seek_Fwd_10'
  | 'Player_Seek_Fwd_30'
  | 'Player_Restart'
  | 'Player_Audio'
  | 'Player_Subtitles';

export interface RemoteShortcutMapping {
  var: RemoteShortcutVar;
  KEY?: string | null;
  code?: string | null;
  keyCode?: number | null;
  which?: number | null;
  loc?: number | null;
  displayLabel: string | number;
}

/**
 * Edit this list to bind physical TV remote button codes (captured via Debug Toast)
 * to each accessibility shortcut variable. Leave KEY/code/keyCode/which unset/null
 * until you assign a physical remote button.
 *
 * Reserved digits (do not assign here): 2, 4, 5, 6, 8
 * D-Pad buttons (ArrowUp/Down/Left/Right, Enter) are left unassigned for browser navigation.
 */
export const REMOTE_SHORTCUT_MAPPINGS: RemoteShortcutMapping[] = [
  // Virtual D-Pad (Focus navigation & OK click)
  { var: 'DPAD_UP', KEY: "2", code: "Digit2", keyCode: 50, which: 50, loc: 0, displayLabel: "2 ↑" },
  { var: 'DPAD_LEFT', KEY: "4", code: "Digit4", keyCode: 52, which: 52, loc: 0, displayLabel: "4 ←" },
  { var: 'DPAD_OK', KEY: "5", code: "Digit5", keyCode: 53, which: 53, loc: 0, displayLabel: "5 OK" },
  { var: 'DPAD_RIGHT', KEY: "6", code: "Digit6", keyCode: 54, which: 54, loc: 0, displayLabel: "6 →" },
  { var: 'DPAD_DOWN', KEY: "8", code: "Digit8", keyCode: 56, which: 56, loc: 0, displayLabel: "8 ↓" },

  // Global navigation & scrolling
  { var: 'NAV_BACK', KEY: "Backspace", code: "Backspace", keyCode: 8, which: 8, loc: 0, displayLabel: "Back" },
  { var: 'SCROLL_UP', KEY: "PageUp", code: "PageUp", keyCode: 33, which: 33, loc: 0, displayLabel: "↑" },
  { var: 'SCROLL_DOWN', KEY: "PageDown", code: "PageDown", keyCode: 34, which: 34, loc: 0, displayLabel: "↓" },

  // TV Layout top bar (using unreserved digits: 0, 1, 3, 7, 9)
  { var: 'Go_To_Homepage', KEY: "0", code: "Digit0", keyCode: 48, which: 48, loc: 0, displayLabel: 0 },
  { var: 'Go_To_Explorer', KEY: "1", code: "Digit1", keyCode: 49, which: 49, loc: 0, displayLabel: 1 },
  { var: 'Go_To_History', KEY: "3", code: "Digit3", keyCode: 51, which: 51, loc: 0, displayLabel: 3 },
  { var: 'Toggle_Fullscreen', KEY: "7", code: "Digit7", keyCode: 55, which: 55, loc: 0, displayLabel: 7 },
  { var: 'Open_Bookmarks', KEY: "9", code: "Digit9", keyCode: 57, which: 57, loc: 0, displayLabel: 9 },
  { var: 'Sync_Library', KEY: "w", code: "KeyW", keyCode: 87, which: 87, loc: 0, displayLabel: "W" },

  // TV Explorer
  { var: 'Explorer_Back', KEY: "Backspace", code: "Backspace", keyCode: 8, which: 8, loc: 0, displayLabel: "Back" },

  // TV Video Player (reuses digits 1, 3, 7, 9, 0 since TVLayout is unmounted during playback)
  { var: 'Player_Back', KEY: "1", code: "Digit1", keyCode: 49, which: 49, loc: 0, displayLabel: 1 },
  { var: 'Player_Fullscreen', KEY: "0", code: "Digit0", keyCode: 48, which: 48, loc: 0, displayLabel: 0 },
  { var: 'Player_Seek_Back_30', KEY: "MediaRewind", code: "MediaRewind", keyCode: 227, which: 227, loc: 0, displayLabel: "◀◀" },
  { var: 'Player_Seek_Back_10', KEY: "j", code: "KeyJ", keyCode: 74, which: 74, loc: 0, displayLabel: "J" },
  { var: 'Player_Prev', KEY: "MediaTrackPrevious", code: "MediaTrackPrevious", keyCode: 177, which: 177, loc: 0, displayLabel: "⏮" },
  { var: 'Player_Play_Pause', KEY: "MediaPlayPause", code: "MediaPlayPause", keyCode: 179, which: 179, loc: 0, displayLabel: "⏯" },
  { var: 'Player_Next', KEY: "MediaTrackNext", code: "MediaTrackNext", keyCode: 176, which: 176, loc: 0, displayLabel: "⏭" },
  { var: 'Player_Seek_Fwd_10', KEY: "l", code: "KeyL", keyCode: 76, which: 76, loc: 0, displayLabel: "L" },
  { var: 'Player_Seek_Fwd_30', KEY: "MediaFastForward", code: "MediaFastForward", keyCode: 228, which: 228, loc: 0, displayLabel: "▶▶" },
  { var: 'Player_Restart', KEY: "3", code: "Digit3", keyCode: 51, which: 51, loc: 0, displayLabel: 3 },
  { var: 'Player_Audio', KEY: "7", code: "Digit7", keyCode: 55, which: 55, loc: 0, displayLabel: 7 },
  { var: 'Player_Subtitles', KEY: "9", code: "Digit9", keyCode: 57, which: 57, loc: 0, displayLabel: 9 },
];
