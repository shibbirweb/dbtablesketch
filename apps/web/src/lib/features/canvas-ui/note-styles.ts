// Sticky note colors, text sizes and resizing (SN-02 to SN-04), as the design preview has them,
// shared by both canvases. The core stores the text size as `s`, `m`, `l` or `xl`
// (06-data-model.md, Sticky note); the canvas names them as the preview does.

/** The 8 note colors (SN-02); yellow is the default. Each is a theme token, `--note-yellow`. */
export const noteColorNames = [
  "yellow",
  "orange",
  "pink",
  "purple",
  "blue",
  "teal",
  "green",
  "gray",
] as const;
export type NoteColorName = (typeof noteColorNames)[number];

/** Note text sizes (SN-03): 16, 18, 20 and 22 px at 100% zoom. */
export const noteFontSizes = { small: 16, medium: 18, large: 20, extraLarge: 22 } as const;
export type NoteFontSize = keyof typeof noteFontSizes;

/** The core's text size names and the canvas's. */
export const noteFontSizeFromCore = {
  s: "small",
  m: "medium",
  l: "large",
  xl: "extraLarge",
} as const satisfies Record<string, NoteFontSize>;
export type CoreNoteFontSize = keyof typeof noteFontSizeFromCore;

export const noteFontSizeToCore: Record<NoteFontSize, CoreNoteFontSize> = {
  small: "s",
  medium: "m",
  large: "l",
  extraLarge: "xl",
};

/** The size a note is added with, and the smallest it can be resized to (SN-04). */
export const newNoteSize = { width: 220, height: 140 } as const;
export const noteMinimumSize = { width: 120, height: 72 } as const;

/** The edges and corners a note can be resized from (SN-04). */
export type NoteResizeHandle = "n" | "s" | "e" | "w" | "ne" | "nw" | "se" | "sw";

export type NoteBounds = { x: number; y: number; width: number; height: number };

/**
 * A note's bounds after dragging one of its handles by a distance in diagram units: the dragged
 * edges follow the pointer (snapped to the grid); the opposite edges stay put, down to the
 * smallest note size.
 */
export function resizedNoteBounds(
  start: NoteBounds,
  handle: NoteResizeHandle,
  deltaX: number,
  deltaY: number,
  snap: (value: number) => number,
): NoteBounds {
  let left = start.x;
  let top = start.y;
  let right = start.x + start.width;
  let bottom = start.y + start.height;
  if (handle.includes("w")) {
    left = Math.min(snap(start.x + deltaX), right - noteMinimumSize.width);
  }
  if (handle.includes("e")) {
    right = Math.max(snap(right + deltaX), left + noteMinimumSize.width);
  }
  if (handle.includes("n")) {
    top = Math.min(snap(start.y + deltaY), bottom - noteMinimumSize.height);
  }
  if (handle.includes("s")) {
    bottom = Math.max(snap(bottom + deltaY), top + noteMinimumSize.height);
  }
  return { x: left, y: top, width: right - left, height: bottom - top };
}
