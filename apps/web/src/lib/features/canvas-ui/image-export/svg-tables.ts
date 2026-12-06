// A table in an exported image (EX-07, EX-08), drawn as the shared table card draws it
// (`table-card/table-card.svelte`) at 100%, unselected, every column shown and comments hidden:
// the tinted header with its color stripe and name, then one row per column with its key icon,
// name, comment icon, AI and `=` badges, and the type with `?` for nullable. Sizes come from
// `table-geometry.ts`, the same source as the canvas; a clip path cuts text at the card's edge.
import type { ColumnRender, TableRender } from "@dbtablesketch/core-protocol";

import { messages } from "#lib/i18n/en.ts";

import { cardColumnOf } from "../../canvas/table-card-values.ts";
import type { KeyIcon } from "../table-card/table-card-model.ts";
import { columnRowHeight, tableHeaderHeight } from "../table-geometry.ts";
import { imageTableColor, mixColors, type ImageColors } from "./image-colors.ts";
import { iconSvg, type IconName } from "./svg-icons.ts";
import {
  escapeXml,
  estimatedTextWidth,
  formatNumber,
  svgIdOf,
  textSvg,
  truncatedText,
} from "./svg-text.ts";

/** The id of the shadow filter `diagramSvg` defines once, for tables and notes. */
export const shadowFilterId = "card-shadow";

/** The card's `px-3` padding, its border, the key icon's box and the gaps between items. */
const sidePadding = 12;
const cardBorder = 1;
const keyIconBox = 14;
const itemGap = 8;
const smallIconSize = 12;
const headerStripe = 3;
const cardRadius = 8;
const tableFontSize = 12;
const countFontSize = 11;
const badgeFontSize = 9;
const badgeHeight = 14;

/** The drawn height: the header alone when collapsed, otherwise one row per column (at least one). */
export function tableImageHeight(table: Pick<TableRender, "collapsed" | "columns">): number {
  return tableImageHeightOf(table.collapsed, table.columns.length);
}

/** The same height from a column count, as the light index gives it (the image's size, EX-07.3). */
export function tableImageHeightOf(isCollapsed: boolean, columnCount: number): number {
  if (isCollapsed) {
    return tableHeaderHeight;
  }
  return tableHeaderHeight + Math.max(1, columnCount) * columnRowHeight;
}

const keyIconNames: Record<Exclude<KeyIcon, null>, IconName> = {
  primary: "primary",
  foreign: "foreign",
  unique: "unique",
  index: "index",
};

function keyIconColor(keyIcon: Exclude<KeyIcon, null>, colors: ImageColors): string {
  if (keyIcon === "primary") {
    return colors.key;
  }
  return keyIcon === "foreign" ? colors.line : colors.mutedForeground;
}

/** An AI or `=` badge with its left edge at `x`; returns the SVG and the badge's width. */
function badgeSvg(label: string, x: number, middle: number, colors: ImageColors) {
  const width = estimatedTextWidth(label, badgeFontSize, "sans") + 8;
  const svg = `<rect x="${formatNumber(x)}" y="${formatNumber(middle - badgeHeight / 2)}" width="${formatNumber(width)}" height="${badgeHeight}" rx="3" fill="${colors.muted}"/>${textSvg(label, x + width / 2, middle, { fill: colors.mutedForeground, size: badgeFontSize, font: "sans", weight: 600, anchor: "middle" })}`;
  return { svg, width };
}

function headerSvg(table: TableRender, colors: ImageColors): string {
  const stripeColor = imageTableColor(table.color, colors);
  const tint = mixColors(stripeColor, colors.card, 0.12);
  const middle = headerStripe + (tableHeaderHeight - headerStripe) / 2;
  const parts = [
    `<rect x="0" y="0" width="${formatNumber(table.w)}" height="${tableHeaderHeight}" fill="${tint}"/>`,
    `<rect x="0" y="0" width="${formatNumber(table.w)}" height="${headerStripe}" fill="${stripeColor}"/>`,
  ];
  if (!table.collapsed) {
    parts.push(
      `<rect x="0" y="${tableHeaderHeight - 1}" width="${formatNumber(table.w)}" height="1" fill="${colors.border}"/>`,
    );
  }
  // The items at the right of the name, laid out from the card's right edge inwards.
  let right = table.w - cardBorder - sidePadding;
  const rightItems: string[] = [];
  if (table.collapsed) {
    rightItems.push(iconSvg("chevronRight", right - 14, middle - 7, 14, colors.mutedForeground));
    right -= 16 + itemGap;
  }
  if (table.locked) {
    rightItems.push(
      iconSvg(
        "lock",
        right - 14,
        middle - smallIconSize / 2,
        smallIconSize,
        colors.mutedForeground,
      ),
    );
    right -= 16 + itemGap;
  }
  if (table.collapsed) {
    const countText = messages.columnCount(table.column_count);
    rightItems.push(
      textSvg(countText, right, middle, {
        fill: colors.mutedForeground,
        size: countFontSize,
        anchor: "end",
      }),
    );
    right -= estimatedTextWidth(countText, countFontSize, "mono") + itemGap;
  }
  if (table.has_comment && !table.collapsed) {
    rightItems.push(
      iconSvg(
        "comment",
        right - smallIconSize,
        middle - smallIconSize / 2,
        smallIconSize,
        colors.mutedForeground,
      ),
    );
    right -= smallIconSize + itemGap;
  }
  const nameLeft = cardBorder + sidePadding;
  const name = truncatedText(table.name, right - nameLeft, tableFontSize, "mono");
  parts.push(
    textSvg(name, nameLeft, middle, {
      fill: colors.cardForeground,
      size: tableFontSize,
      weight: 600,
    }),
    ...rightItems,
  );
  return parts.join("");
}

function rowSvg(
  column: ColumnRender,
  rowPosition: number,
  tableWidth: number,
  colors: ImageColors,
): string {
  const cardColumn = cardColumnOf(column);
  const top = tableHeaderHeight + rowPosition * columnRowHeight;
  const middle = top + columnRowHeight / 2;
  const parts: string[] = [];
  if (rowPosition % 2 === 1) {
    parts.push(
      `<rect x="0" y="${top}" width="${formatNumber(tableWidth)}" height="${columnRowHeight}" fill="${colors.rowAlternate}"/>`,
    );
  }
  const iconLeft = cardBorder + sidePadding;
  if (cardColumn.keyIcon) {
    parts.push(
      iconSvg(
        keyIconNames[cardColumn.keyIcon],
        iconLeft + (keyIconBox - smallIconSize) / 2,
        middle - smallIconSize / 2,
        smallIconSize,
        keyIconColor(cardColumn.keyIcon, colors),
      ),
    );
  }

  // The type at the right edge, an enum's cut at half the row as the card does.
  const typeRight = tableWidth - cardBorder - sidePadding;
  const nullableWidth = cardColumn.isNullable ? estimatedTextWidth("?", tableFontSize, "mono") : 0;
  const typeText = cardColumn.enumValues
    ? truncatedText(cardColumn.typeText, tableWidth / 2 - nullableWidth, tableFontSize, "mono")
    : cardColumn.typeText;
  const typeWidth = estimatedTextWidth(typeText, tableFontSize, "mono") + nullableWidth;
  const nullableMark = cardColumn.isNullable
    ? `<tspan dominant-baseline="central" fill="${colors.warning}">?</tspan>`
    : "";
  parts.push(
    textSvg(
      typeText,
      typeRight,
      middle,
      { fill: colors.mutedForeground, size: tableFontSize, anchor: "end" },
      nullableMark,
    ),
  );

  // The name, then its comment icon and badges, all left of the type.
  const badges = [
    ...(cardColumn.isAutoIncrement ? ["AI"] : []),
    ...(cardColumn.defaultValue ? ["="] : []),
  ];
  const trailingWidth =
    (cardColumn.hasComment ? smallIconSize + itemGap : 0) +
    badges.reduce(
      (total, badge) => total + estimatedTextWidth(badge, badgeFontSize, "sans") + 8 + itemGap,
      0,
    );
  const nameLeft = iconLeft + keyIconBox + itemGap;
  const nameRoom = typeRight - typeWidth - itemGap - trailingWidth - nameLeft;
  const name = truncatedText(cardColumn.name, nameRoom, tableFontSize, "mono");
  parts.push(
    textSvg(name, nameLeft, middle, {
      fill: colors.cardForeground,
      size: tableFontSize,
      ...(cardColumn.keyIcon === "primary" ? { weight: 600 } : {}),
    }),
  );
  let left = nameLeft + estimatedTextWidth(name, tableFontSize, "mono") + itemGap;
  if (cardColumn.hasComment) {
    parts.push(
      iconSvg("comment", left, middle - smallIconSize / 2, smallIconSize, colors.mutedForeground),
    );
    left += smallIconSize + itemGap;
  }
  for (const badge of badges) {
    const drawn = badgeSvg(badge, left, middle, colors);
    parts.push(drawn.svg);
    left += drawn.width + itemGap;
  }
  return parts.join("");
}

export function tableSvg(table: TableRender, colors: ImageColors, isPrint: boolean): string {
  const height = tableImageHeight(table);
  const clipId = svgIdOf("table-clip", table.id);
  const width = formatNumber(table.w);
  const shadow = isPrint ? "" : ` filter="url(#${shadowFilterId})"`;
  const rows = table.collapsed
    ? ""
    : table.columns
        .map((column, rowPosition) => rowSvg(column, rowPosition, table.w, colors))
        .join("");
  return [
    `<g data-table="${escapeXml(table.id)}" transform="translate(${formatNumber(table.x)} ${formatNumber(table.y)})">`,
    `<clipPath id="${clipId}"><rect width="${width}" height="${height}" rx="${cardRadius}"/></clipPath>`,
    `<rect width="${width}" height="${height}" rx="${cardRadius}" fill="${colors.card}"${shadow}/>`,
    `<g clip-path="url(#${clipId})">${headerSvg(table, colors)}${rows}</g>`,
    `<rect x="0.5" y="0.5" width="${formatNumber(table.w - 1)}" height="${height - 1}" rx="${cardRadius - 0.5}" fill="none" stroke="${colors.border}"/>`,
    "</g>",
  ].join("");
}
