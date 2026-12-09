import type { EditorMode } from "@/types/lyrics";

export type ShortcutId =
  | "playPause" | "seekBack" | "seekForward" | "seekBackBig" | "seekForwardBig" | "toStart" | "toEnd"
  | "undo" | "redo" | "save" | "export"
  | "zoomIn" | "zoomOut" | "fitTimeline" | "deleteLine" | "setStart" | "setEnd"
  | "tabLyrics" | "tabSync" | "tabStyle" | "tabBackdrop" | "tabTemplates" | "tabTracks"
  | "prevTrack" | "nextTrack" | "help" | "metrics";

export interface KeyLike {
  key: string;
  code: string;
  ctrlKey: boolean;
  metaKey: boolean;
  shiftKey: boolean;
  altKey: boolean;
}

export interface ShortcutContext {
  mode: EditorMode;
  /** focus is in a text field, select or contenteditable */
  typing: boolean;
}

interface Def {
  id: ShortcutId;
  group: "Playback" | "Editing" | "Timeline" | "Panels" | "App";
  label: string;
  /** shown in the help dialog; "Mod" means Ctrl or ⌘ */
  keys: string;
  match: (e: KeyLike) => boolean;
  /** also fires while typing (only for chords with a modifier) */
  inInput?: boolean;
  /** extra condition on the editor state */
  when?: (c: ShortcutContext) => boolean;
}

const mod = (e: KeyLike) => e.ctrlKey || e.metaKey;
const plain = (e: KeyLike) => !mod(e) && !e.altKey;
const alt = (e: KeyLike, code: string) => e.altKey && !mod(e) && !e.shiftKey && e.code === code;

export const SHORTCUTS: Def[] = [
  { id: "playPause", group: "Playback", label: "Play / pause", keys: "Space", match: (e) => plain(e) && !e.shiftKey && e.code === "Space", when: (c) => c.mode !== "sync" },
  { id: "seekBack", group: "Playback", label: "Back 1 second", keys: "←", match: (e) => plain(e) && !e.shiftKey && e.key === "ArrowLeft" },
  { id: "seekForward", group: "Playback", label: "Forward 1 second", keys: "→", match: (e) => plain(e) && !e.shiftKey && e.key === "ArrowRight" },
  { id: "seekBackBig", group: "Playback", label: "Back 5 seconds", keys: "Shift + ←", match: (e) => plain(e) && e.shiftKey && e.key === "ArrowLeft" },
  { id: "seekForwardBig", group: "Playback", label: "Forward 5 seconds", keys: "Shift + →", match: (e) => plain(e) && e.shiftKey && e.key === "ArrowRight" },
  { id: "toStart", group: "Playback", label: "Jump to start", keys: "Home", match: (e) => plain(e) && e.key === "Home" },
  { id: "toEnd", group: "Playback", label: "Jump to end", keys: "End", match: (e) => plain(e) && e.key === "End" },

  { id: "undo", group: "Editing", label: "Undo", keys: "Mod + Z", match: (e) => mod(e) && !e.shiftKey && e.key.toLowerCase() === "z" },
  { id: "redo", group: "Editing", label: "Redo", keys: "Mod + Shift + Z  or  Mod + Y", match: (e) => mod(e) && ((e.shiftKey && e.key.toLowerCase() === "z") || (!e.shiftKey && e.key.toLowerCase() === "y")) },
  { id: "deleteLine", group: "Editing", label: "Delete the selected line", keys: "Delete", match: (e) => plain(e) && !e.shiftKey && e.key === "Delete", when: (c) => c.mode !== "sync" },
  { id: "setStart", group: "Editing", label: "Set selected line's start to the playhead", keys: "[", match: (e) => plain(e) && e.key === "[" },
  { id: "setEnd", group: "Editing", label: "Set selected line's end to the playhead", keys: "]", match: (e) => plain(e) && e.key === "]" },

  { id: "zoomIn", group: "Timeline", label: "Zoom in", keys: "+", match: (e) => plain(e) && (e.key === "+" || e.key === "=") },
  { id: "zoomOut", group: "Timeline", label: "Zoom out", keys: "-", match: (e) => plain(e) && e.key === "-" },
  { id: "fitTimeline", group: "Timeline", label: "Fit the whole song", keys: "F", match: (e) => plain(e) && !e.shiftKey && e.key.toLowerCase() === "f" },

  { id: "tabLyrics", group: "Panels", label: "Lyrics panel", keys: "Alt + 1", match: (e) => alt(e, "Digit1") },
  { id: "tabSync", group: "Panels", label: "Sync panel", keys: "Alt + 2", match: (e) => alt(e, "Digit2") },
  { id: "tabStyle", group: "Panels", label: "Style panel", keys: "Alt + 3", match: (e) => alt(e, "Digit3") },
  { id: "tabBackdrop", group: "Panels", label: "Backdrop panel", keys: "Alt + 4", match: (e) => alt(e, "Digit4") },
  { id: "tabTemplates", group: "Panels", label: "Templates panel", keys: "Alt + 5", match: (e) => alt(e, "Digit5") },
  { id: "tabTracks", group: "Panels", label: "Tracks panel", keys: "Alt + 6", match: (e) => alt(e, "Digit6") },
  { id: "prevTrack", group: "Panels", label: "Previous track", keys: "Alt + ↑", match: (e) => alt(e, "ArrowUp") },
  { id: "nextTrack", group: "Panels", label: "Next track", keys: "Alt + ↓", match: (e) => alt(e, "ArrowDown") },

  { id: "save", group: "App", label: "Save project to file", keys: "Mod + S", match: (e) => mod(e) && !e.shiftKey && e.key.toLowerCase() === "s", inInput: true },
  { id: "export", group: "App", label: "Export video", keys: "Mod + E", match: (e) => mod(e) && !e.shiftKey && e.key.toLowerCase() === "e", inInput: true },
  { id: "help", group: "App", label: "Keyboard shortcuts", keys: "?", match: (e) => (e.key === "?" || e.key === "F1") && !mod(e) && !e.altKey },
  { id: "metrics", group: "App", label: "Performance panel", keys: "Alt + M", match: (e) => alt(e, "KeyM") },
];

/** Which shortcut (if any) does this key press trigger in this context? */
export function matchShortcut(e: KeyLike, ctx: ShortcutContext): ShortcutId | null {
  for (const s of SHORTCUTS) {
    if (!s.match(e)) continue;
    if (ctx.typing && !s.inInput) continue;
    if (s.when && !s.when(ctx)) continue;
    return s.id;
  }
  return null;
}

export function isTypingTarget(t: EventTarget | null): boolean {
  const el = t as HTMLElement | null;
  if (!el || !el.tagName) return false;
  if (el.isContentEditable) return true;
  if (el.tagName === "TEXTAREA" || el.tagName === "SELECT") return true;
  if (el.tagName === "INPUT") {
    const type = (el as HTMLInputElement).type;
    return !["range", "checkbox", "radio", "button", "color", "file"].includes(type);
  }
  return false;
}
