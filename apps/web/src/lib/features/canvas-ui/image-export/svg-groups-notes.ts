// Groups and sticky notes in an exported image (EX-07, EX-08), drawn as the canvas draws them
// unselected: a group as `group-region-view.svelte` (a 6% tint of its color, a dashed border at
// 35%, the header strip at 14% with the folder icon, name and table count), a note as
// `note-view.svelte` (its paper, border, tape and text wrapped at its text size).
import type { GroupRender, NoteRender } from "@dbtablesketch/core-protocol";

import { messages } from "#lib/i18n/en.ts";

import { noteFontSizeFromCore, noteFontSizes } from "../note-styles.ts";
import { groupHeaderHeight } from "../table-geometry.ts";
import { imageNoteColor, imageTableColor, type ImageColors } from "./image-colors.ts";
import { iconSvg } from "./svg-icons.ts";
import { roundedBoxPath, shadowFilterId } from "./svg-tables.ts";
import { escapeXml, textWidth, formatNumber, svgIdOf, textSvg, truncatedText } from "./svg-text.ts";

const groupRadius = 12;
const groupBorder = 2;
const groupFontSize = 12;
const groupIconSize = 14;
const groupSidePadding = 12;
const groupItemGap = 6;

/** The border's dash and gap, the browser's dashes for a 2 px border. */
const groupDash = 6;
const groupGap = 4;

/**
 * The dashes of one straight side `length` long, as `group-region-view.svelte` fills them: one
 * dash every tile, the tile stretched so a whole number fits the side plus one gap, so the side
 * starts and ends with a dash. The browser draws the gradient tile at a whole number of pixels
 * (rounded up), with the dash's stop moved to the same share of it, paints each pixel whose
 * center lies before the stop, and scales the tile to the stretched tile: a dash is 6 or 7 px
 * of that whole tile. Offsets from the side's start, and the dash's length.
 */
function sideDashes(length: number): { offsets: number[]; dashLength: number } {
  const tileCount = Math.max(1, Math.round((length + groupGap) / (groupDash + groupGap)));
  const tile = (length + groupGap) / tileCount;
  const wholeTile = Math.ceil(tile);
  const paintedPixels = Math.round((groupDash * wholeTile) / tile);
  return {
    offsets: Array.from({ length: tileCount }, (_, index) => index * tile),
    dashLength: (paintedPixels * tile) / wholeTile,
  };
}

/**
 * The region's dashed border at 35% of its color: filled dashes on the straight sides between
 * the corners, and a dashed quarter ring of the 12 px radius at each corner.
 */
function groupBorderSvg(width: number, height: number, color: string): string {
  const horizontalLength = width - groupRadius * 2;
  const verticalLength = height - groupRadius * 2;
  const dashes: string[] = [];
  const horizontalDashes = sideDashes(horizontalLength);
  for (const offset of horizontalDashes.offsets) {
    const dashWidth = Math.min(horizontalDashes.dashLength, horizontalLength - offset);
    const left = formatNumber(groupRadius + offset);
    for (const top of [0, height - groupBorder]) {
      dashes.push(
        `<rect x="${left}" y="${formatNumber(top)}" width="${formatNumber(dashWidth)}" height="${groupBorder}"/>`,
      );
    }
  }
  const verticalDashes = sideDashes(verticalLength);
  for (const offset of verticalDashes.offsets) {
    const dashHeight = Math.min(verticalDashes.dashLength, verticalLength - offset);
    const top = formatNumber(groupRadius + offset);
    for (const left of [0, width - groupBorder]) {
      dashes.push(
        `<rect x="${formatNumber(left)}" y="${top}" width="${groupBorder}" height="${formatNumber(dashHeight)}"/>`,
      );
    }
  }
  // Each corner shows a quarter of a dashed ring (`.group-border-corner::before`). The browser
  // dashes the whole ring from its top point clockwise, 7 dashes and gaps closing it, each dash
  // 6 px along the border's inner edge (radius 10) and cut across the border, so on the
  // centerline a dash is 6.6 px. Each quarter keeps its ring's phase.
  const ringRadius = groupRadius - groupBorder / 2;
  const innerEdgeRadius = groupRadius - groupBorder;
  const ringLength = 2 * Math.PI * ringRadius;
  const ringDashCount = 7;
  const ringPeriod = ringLength / ringDashCount;
  const ringDash = (groupDash * ringRadius) / innerEdgeRadius;
  const ringGap = ringPeriod - ringDash;
  // Where the 6 px pattern's dashes end stays put; the longer dash starts earlier.
  const ringDashStart = ringDash - groupDash;
  const quarterLength = ringLength / 4;
  const right = width - groupBorder / 2;
  const bottom = height - groupBorder / 2;
  const edge = groupBorder / 2;
  // Each quarter clockwise, with how far along the ring (from its top) it starts.
  const corners = [
    {
      path: `M${edge} ${groupRadius}A${ringRadius} ${ringRadius} 0 0 1 ${groupRadius} ${edge}`,
      quarters: 3,
    },
    {
      path: `M${formatNumber(width - groupRadius)} ${edge}A${ringRadius} ${ringRadius} 0 0 1 ${formatNumber(right)} ${groupRadius}`,
      quarters: 0,
    },
    {
      path: `M${formatNumber(right)} ${formatNumber(height - groupRadius)}A${ringRadius} ${ringRadius} 0 0 1 ${formatNumber(width - groupRadius)} ${formatNumber(bottom)}`,
      quarters: 1,
    },
    {
      path: `M${groupRadius} ${formatNumber(bottom)}A${ringRadius} ${ringRadius} 0 0 1 ${edge} ${formatNumber(height - groupRadius)}`,
      quarters: 2,
    },
  ];
  const cornerPaths = corners.map(
    (corner) =>
      `<path d="${corner.path}" stroke-dashoffset="${formatNumber((corner.quarters * quarterLength + ringDashStart) % ringPeriod)}"/>`,
  );
  return [
    `<g fill="${color}" fill-opacity="0.35">${dashes.join("")}</g>`,
    `<g fill="none" stroke="${color}" stroke-opacity="0.35" stroke-width="${groupBorder}" stroke-dasharray="${formatNumber(ringDash)} ${formatNumber(ringGap)}">${cornerPaths.join("")}</g>`,
  ].join("");
}

export function groupSvg(group: GroupRender, tableCount: number, colors: ImageColors): string {
  const color = imageTableColor(group.color, colors);
  const width = formatNumber(group.w);
  const height = formatNumber(group.h);
  const innerWidth = group.w - groupBorder * 2;
  const headerTop = groupBorder;
  const headerLeft = groupBorder;
  const headerMiddle = headerTop + groupHeaderHeight / 2;
  // The header strip's top corners follow the region's inner radius; its bottom is square.
  const innerRadius = groupRadius - groupBorder;
  const headerPath = `M${headerLeft} ${headerTop + groupHeaderHeight}V${headerTop + innerRadius}a${innerRadius} ${innerRadius} 0 0 1 ${innerRadius} ${-innerRadius}h${formatNumber(innerWidth - innerRadius * 2)}a${innerRadius} ${innerRadius} 0 0 1 ${innerRadius} ${innerRadius}V${headerTop + groupHeaderHeight}Z`;
  const iconLeft = headerLeft + groupSidePadding;
  const nameLeft = iconLeft + groupIconSize + groupItemGap;
  const countText = String(tableCount);
  const countWidth = textWidth(countText, groupFontSize, "mono");
  const nameRoom = group.w - groupBorder - groupSidePadding - countWidth - groupItemGap - nameLeft;
  const name = truncatedText(group.name, nameRoom, groupFontSize, "mono", 600);
  // A cut name's box fills its room (`truncate`), and the count starts after the box.
  const nameBoxWidth = name === group.name ? textWidth(name, groupFontSize, "mono", 600) : nameRoom;
  const countLeft = nameLeft + nameBoxWidth + groupItemGap;
  return [
    `<g data-group="${escapeXml(group.id)}" transform="translate(${formatNumber(group.x)} ${formatNumber(group.y)})">`,
    `<rect width="${width}" height="${height}" rx="${groupRadius}" fill="${color}" fill-opacity="0.06"/>`,
    groupBorderSvg(group.w, group.h, color),
    `<path d="${headerPath}" fill="${color}" fill-opacity="0.14"/>`,
    iconSvg("folder", iconLeft, headerMiddle - groupIconSize / 2, groupIconSize, color),
    textSvg(name, nameLeft, headerMiddle, {
      fill: colors.cardForeground,
      size: groupFontSize,
      weight: 600,
    }),
    textSvg(countText, countLeft, headerMiddle, {
      fill: colors.mutedForeground,
      size: groupFontSize,
    }),
    "</g>",
  ].join("");
}

const notePadding = 12;
const noteBorder = 1;
const noteRadius = 6;
/** Tailwind's `leading-snug`. */
const noteLineHeight = 1.375;

/** The note's text in lines that fit its width, its own line breaks kept (`whitespace-pre-wrap`). */
function wrappedLines(text: string, maximumWidth: number, fontSize: number): string[] {
  const lines: string[] = [];
  for (const paragraph of text.split("\n")) {
    let line = "";
    for (const word of paragraph.split(" ")) {
      const candidate = line === "" ? word : `${line} ${word}`;
      if (line !== "" && textWidth(candidate, fontSize, "sans") > maximumWidth) {
        lines.push(line);
        line = word;
      } else {
        line = candidate;
      }
    }
    lines.push(line);
  }
  return lines;
}

/** The note's border as CSS paints it: the ring between its edge (radius 6) and padding edge. */
function noteBorderPath(width: number, height: number): string {
  const outer = { horizontal: noteRadius, vertical: noteRadius };
  const inner = { horizontal: noteRadius - noteBorder, vertical: noteRadius - noteBorder };
  return (
    roundedBoxPath({ left: 0, top: 0, width, height }, outer, outer) +
    roundedBoxPath(
      {
        left: noteBorder,
        top: noteBorder,
        width: width - noteBorder * 2,
        height: height - noteBorder * 2,
      },
      inner,
      inner,
    )
  );
}

export function noteSvg(note: NoteRender, colors: ImageColors, isPrint: boolean): string {
  const fontSize = noteFontSizes[noteFontSizeFromCore[note.font_size] ?? "small"];
  const width = formatNumber(note.w);
  const height = formatNumber(note.h);
  const clipId = svgIdOf("note-clip", note.id);
  const shadow = isPrint ? "" : ` filter="url(#${shadowFilterId})"`;
  const textLeft = noteBorder + notePadding;
  const textTop = noteBorder + notePadding;
  const lineHeight = fontSize * noteLineHeight;
  const isEmpty = note.content === "";
  const lines = isEmpty
    ? [messages.emptyNote]
    : wrappedLines(note.content, note.w - textLeft * 2, fontSize);
  const textLines = lines
    .map((line, linePosition) =>
      textSvg(line, textLeft, textTop + lineHeight * linePosition + lineHeight / 2, {
        fill: colors.noteForeground,
        size: fontSize,
        font: "sans",
        isItalic: isEmpty,
        lineHeight,
      }),
    )
    .join("");
  const tapeWidth = 56;
  const tapeHeight = 14;
  const tapeTop = noteBorder - 8;
  return [
    `<g data-note="${escapeXml(note.id)}" transform="translate(${formatNumber(note.x)} ${formatNumber(note.y)})">`,
    `<clipPath id="${clipId}"><rect x="${textLeft}" y="${textTop}" width="${formatNumber(Math.max(0, note.w - textLeft * 2))}" height="${formatNumber(Math.max(0, note.h - textTop * 2))}"/></clipPath>`,
    `<rect width="${width}" height="${height}" rx="${noteRadius}" fill="${imageNoteColor(note.color, colors)}"${shadow}/>`,
    `<path d="${noteBorderPath(note.w, note.h)}" fill="${colors.noteBorder}" fill-rule="evenodd"/>`,
    // `-top-2` from the padding box, inside the 1 px border, turned about its own center.
    `<rect x="${formatNumber(note.w / 2 - tapeWidth / 2)}" y="${tapeTop}" width="${tapeWidth}" height="${tapeHeight}" rx="2" fill="${colors.blueprintSoft}" fill-opacity="0.8" transform="rotate(-2 ${formatNumber(note.w / 2)} ${tapeTop + tapeHeight / 2})"/>`,
    `<g clip-path="url(#${clipId})"${isEmpty ? ' opacity="0.7"' : ""}>${textLines}</g>`,
    "</g>",
  ].join("");
}
