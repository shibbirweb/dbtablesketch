// An image's size before anything is drawn (EX-07.3): the scope's bounds from the light index,
// with the renderer's margin, times the scale. Tables are measured as the renderer draws them
// (every column, comments hidden), so the size shown in the export dialog is the file's size.
import type { IndexEntry, Rect } from "@dbtablesketch/core-protocol";

import {
  imageEdgeLimit,
  imageMegapixelLimit,
  type ImageSize,
} from "../export-dialog/export-source.ts";
import { imageMargin } from "./diagram-svg.ts";
import { tableImageHeightOf } from "./svg-tables.ts";

export type SizedEntry = Pick<
  IndexEntry,
  "kind" | "x" | "y" | "w" | "h" | "collapsed" | "column_count"
>;

/** The box around the entries as the image draws them, or null when there are none. */
export function boundsOfEntries(entries: readonly SizedEntry[]): Rect | null {
  if (entries.length === 0) {
    return null;
  }
  const heightOf = (entry: SizedEntry) =>
    entry.kind === "table" ? tableImageHeightOf(entry.collapsed, entry.column_count) : entry.h;
  const left = Math.min(...entries.map((entry) => entry.x));
  const top = Math.min(...entries.map((entry) => entry.y));
  const right = Math.max(...entries.map((entry) => entry.x + entry.w));
  const bottom = Math.max(...entries.map((entry) => entry.y + heightOf(entry)));
  return { x: left, y: top, w: right - left, h: bottom - top };
}

/** The image's pixel size at a scale, or null for an empty scope. */
export function imageSizeOf(bounds: Rect | null, scale: number): ImageSize | null {
  if (!bounds) {
    return null;
  }
  const width = Math.ceil((bounds.w + imageMargin * 2) * scale);
  const height = Math.ceil((bounds.h + imageMargin * 2) * scale);
  const isTooLarge =
    width * height > imageMegapixelLimit * 1_000_000 ||
    width > imageEdgeLimit ||
    height > imageEdgeLimit;
  return { width, height, isTooLarge };
}
