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
import { shadowFilterId } from "./svg-tables.ts";
import {
  escapeXml,
  estimatedTextWidth,
  formatNumber,
  svgIdOf,
  textSvg,
  truncatedText,
} from "./svg-text.ts";

const groupRadius = 12;
const groupBorder = 2;
const groupFontSize = 12;
const groupIconSize = 14;
const groupSidePadding = 12;
const groupItemGap = 6;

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
  const countWidth = estimatedTextWidth(countText, groupFontSize, "mono");
  const nameRoom = group.w - groupBorder - groupSidePadding - countWidth - groupItemGap - nameLeft;
  const name = truncatedText(group.name, nameRoom, groupFontSize, "mono");
  const countLeft = nameLeft + estimatedTextWidth(name, groupFontSize, "mono") + groupItemGap;
  return [
    `<g data-group="${escapeXml(group.id)}" transform="translate(${formatNumber(group.x)} ${formatNumber(group.y)})">`,
    `<rect width="${width}" height="${height}" rx="${groupRadius}" fill="${color}" fill-opacity="0.06"/>`,
    `<rect x="1" y="1" width="${formatNumber(group.w - 2)}" height="${formatNumber(group.h - 2)}" rx="${groupRadius - 1}" fill="none" stroke="${color}" stroke-opacity="0.35" stroke-width="${groupBorder}" stroke-dasharray="6 4"/>`,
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
      if (line !== "" && estimatedTextWidth(candidate, fontSize, "sans") > maximumWidth) {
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
      }),
    )
    .join("");
  const tapeWidth = 56;
  const tapeHeight = 14;
  return [
    `<g data-note="${escapeXml(note.id)}" transform="translate(${formatNumber(note.x)} ${formatNumber(note.y)})">`,
    `<clipPath id="${clipId}"><rect x="${textLeft}" y="${textTop}" width="${formatNumber(Math.max(0, note.w - textLeft * 2))}" height="${formatNumber(Math.max(0, note.h - textTop * 2))}"/></clipPath>`,
    `<rect width="${width}" height="${height}" rx="${noteRadius}" fill="${imageNoteColor(note.color, colors)}"${shadow}/>`,
    `<rect x="0.5" y="0.5" width="${formatNumber(note.w - 1)}" height="${formatNumber(note.h - 1)}" rx="${noteRadius - 0.5}" fill="none" stroke="${colors.noteBorder}"/>`,
    `<rect x="${formatNumber(note.w / 2 - tapeWidth / 2)}" y="-8" width="${tapeWidth}" height="${tapeHeight}" rx="2" fill="${colors.blueprintSoft}" fill-opacity="0.8" transform="rotate(-2 ${formatNumber(note.w / 2)} -1)"/>`,
    `<g clip-path="url(#${clipId})"${isEmpty ? ' opacity="0.7"' : ""}>${textLines}</g>`,
    "</g>",
  ].join("");
}
