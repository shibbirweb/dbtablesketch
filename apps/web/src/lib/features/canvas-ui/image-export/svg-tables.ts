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
import { escapeXml, textWidth, formatNumber, svgIdOf, textSvg, truncatedText } from "./svg-text.ts";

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
/** A badge's `px-1`. */
const badgePadding = 4;
/** The collapse toggle's `size-4` box and its `size-3.5` chevron. */
const toggleBox = 16;
const chevronSize = 14;

/** The core's height: the header alone when collapsed, otherwise one row per column. */
export function tableImageHeight(table: Pick<TableRender, "collapsed" | "columns">): number {
  return tableImageHeightOf(table.collapsed, table.columns.length);
}

/** The same height from a column count, as the light index gives it (the image's size, EX-07.3). */
export function tableImageHeightOf(isCollapsed: boolean, columnCount: number): number {
  if (isCollapsed) {
    return tableHeaderHeight;
  }
  return tableHeaderHeight + columnCount * columnRowHeight;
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
  const width = textWidth(label, badgeFontSize, "sans", 600) + badgePadding * 2;
  const svg = `<rect x="${formatNumber(x)}" y="${formatNumber(middle - badgeHeight / 2)}" width="${formatNumber(width)}" height="${badgeHeight}" rx="3" fill="${colors.muted}"/>${textSvg(label, x + badgePadding, middle, { fill: colors.mutedForeground, size: badgeFontSize, font: "sans", weight: 600, lineHeight: badgeHeight })}`;
  return { svg, width };
}

/**
 * A path for a box with its own corner radii (horizontal and vertical, as CSS draws a border's
 * inner edge), top corners then bottom corners.
 */
export function roundedBoxPath(
  box: { left: number; top: number; width: number; height: number },
  top: { horizontal: number; vertical: number },
  bottom: { horizontal: number; vertical: number },
): string {
  const right = box.left + box.width;
  const lower = box.top + box.height;
  const corner = (radius: { horizontal: number; vertical: number }, toX: number, toY: number) =>
    radius.horizontal > 0 && radius.vertical > 0
      ? `A${formatNumber(radius.horizontal)} ${formatNumber(radius.vertical)} 0 0 1 ${formatNumber(toX)} ${formatNumber(toY)}`
      : `L${formatNumber(toX)} ${formatNumber(toY)}`;
  return [
    `M${formatNumber(box.left)} ${formatNumber(box.top + top.vertical)}`,
    corner(top, box.left + top.horizontal, box.top),
    `H${formatNumber(right - top.horizontal)}`,
    corner(top, right, box.top + top.vertical),
    `V${formatNumber(lower - bottom.vertical)}`,
    corner(bottom, right - bottom.horizontal, lower),
    `H${formatNumber(box.left + bottom.horizontal)}`,
    corner(bottom, box.left, lower - bottom.vertical),
    "Z",
  ].join("");
}

/**
 * A rounded box's 3 px top border: its top edge with the card's radius, back along the
 * border's inner edge, whose corners curve with `innerRadius` and meet the sides where the
 * outer corners end.
 */
function topBorderPath(
  box: { left: number; top: number; width: number },
  innerRadius: { horizontal: number; vertical: number },
): string {
  const right = box.left + box.width;
  const sideBottom = box.top + cardRadius;
  const innerTop = box.top + headerStripe;
  const outer = formatNumber(cardRadius);
  const innerHorizontal = formatNumber(innerRadius.horizontal);
  const innerVertical = formatNumber(innerRadius.vertical);
  return [
    `M${formatNumber(box.left)} ${formatNumber(sideBottom)}`,
    `A${outer} ${outer} 0 0 1 ${formatNumber(box.left + cardRadius)} ${formatNumber(box.top)}`,
    `H${formatNumber(right - cardRadius)}`,
    `A${outer} ${outer} 0 0 1 ${formatNumber(right)} ${formatNumber(sideBottom)}`,
    `A${innerHorizontal} ${innerVertical} 0 0 0 ${formatNumber(right - innerRadius.horizontal)} ${formatNumber(innerTop)}`,
    `H${formatNumber(box.left + innerRadius.horizontal)}`,
    `A${innerHorizontal} ${innerVertical} 0 0 0 ${formatNumber(box.left)} ${formatNumber(sideBottom)}`,
    "Z",
  ].join("");
}

/**
 * The header, in the card's coordinates: a box inside the card's 1 px border with `rounded-t-lg`
 * (`rounded-lg` when collapsed), its 3 px top border in the table's color (thicker at the
 * corners, where the border's inner edge curves with radii 8 by 5, as CSS draws it), the tint
 * under it and a 1 px bottom border when the rows follow.
 */
function headerSvg(table: TableRender, colors: ImageColors): string {
  const stripeColor = imageTableColor(table.color, colors);
  const tint = mixColors(stripeColor, colors.card, 0.12);
  const bottomBorder = table.collapsed ? 0 : 1;
  const headerBox = {
    left: cardBorder,
    top: cardBorder,
    width: table.w - cardBorder * 2,
    height: tableHeaderHeight,
  };
  const outerRadius = { horizontal: cardRadius, vertical: cardRadius };
  const square = { horizontal: 0, vertical: 0 };
  const bottomRadius = table.collapsed ? outerRadius : square;
  const innerBox = {
    left: headerBox.left,
    top: headerBox.top + headerStripe,
    width: headerBox.width,
    height: tableHeaderHeight - headerStripe - bottomBorder,
  };
  const innerTopRadius = { horizontal: cardRadius, vertical: cardRadius - headerStripe };
  const middle = innerBox.top + innerBox.height / 2;
  const parts = [
    // As CSS paints it: the tint over the whole rounded header, then the top border over it.
    `<path d="${roundedBoxPath(headerBox, outerRadius, bottomRadius)}" fill="${tint}"/>`,
    `<path d="${topBorderPath(headerBox, innerTopRadius)}" fill="${stripeColor}"/>`,
  ];
  if (!table.collapsed) {
    parts.push(
      `<rect x="${cardBorder}" y="${cardBorder + tableHeaderHeight - 1}" width="${formatNumber(headerBox.width)}" height="1" fill="${colors.border}"/>`,
    );
  }
  // The items at the right of the name, laid out from the card's right edge inwards.
  // The chevron's 16 px box is always there; its icon shows only when the table is collapsed.
  let right = table.w - cardBorder - sidePadding;
  const rightItems: string[] = [];
  if (table.collapsed) {
    rightItems.push(
      iconSvg(
        "chevronRight",
        right - toggleBox + (toggleBox - chevronSize) / 2,
        middle - chevronSize / 2,
        chevronSize,
        colors.mutedForeground,
      ),
    );
  }
  right -= toggleBox + itemGap;
  if (table.locked) {
    rightItems.push(
      iconSvg(
        "lock",
        right - toggleBox + (toggleBox - smallIconSize) / 2,
        middle - smallIconSize / 2,
        smallIconSize,
        colors.mutedForeground,
      ),
    );
    right -= toggleBox + itemGap;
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
    right -= textWidth(countText, countFontSize, "mono") + itemGap;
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
  const name = truncatedText(table.name, right - nameLeft, tableFontSize, "mono", 600);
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
  isLastRow: boolean,
  tableWidth: number,
  colors: ImageColors,
): string {
  const cardColumn = cardColumnOf(column);
  const top = cardBorder + tableHeaderHeight + rowPosition * columnRowHeight;
  const middle = top + columnRowHeight / 2;
  const parts: string[] = [];
  if (rowPosition % 2 === 1) {
    // Inside the side borders; the last row has `rounded-b-lg`.
    const rowBox = {
      left: cardBorder,
      top,
      width: tableWidth - cardBorder * 2,
      height: columnRowHeight,
    };
    const square = { horizontal: 0, vertical: 0 };
    const bottomRadius = isLastRow ? { horizontal: cardRadius, vertical: cardRadius } : square;
    parts.push(
      `<path d="${roundedBoxPath(rowBox, square, bottomRadius)}" fill="${colors.rowAlternate}"/>`,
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
  const nullableWidth = cardColumn.isNullable ? textWidth("?", tableFontSize, "mono") : 0;
  // `max-w-1/2` of the row's content box, inside the borders and the padding.
  const typeRoom = (tableWidth - cardBorder * 2 - sidePadding * 2) / 2;
  const typeText = cardColumn.enumValues
    ? truncatedText(cardColumn.typeText, typeRoom - nullableWidth, tableFontSize, "mono")
    : cardColumn.typeText;
  const isTypeCut = typeText !== cardColumn.typeText;
  // A cut enum fills its half: its text starts there and the `?` sits at the right edge.
  const typeWidth = isTypeCut
    ? typeRoom
    : textWidth(typeText, tableFontSize, "mono") + nullableWidth;
  const nullableMark = cardColumn.isNullable ? { text: "?", fill: colors.warning } : undefined;
  const typeAttributes = { fill: colors.mutedForeground, size: tableFontSize };
  if (isTypeCut) {
    parts.push(textSvg(typeText, typeRight - typeRoom, middle, typeAttributes));
    if (nullableMark) {
      parts.push(
        textSvg(nullableMark.text, typeRight - nullableWidth, middle, {
          ...typeAttributes,
          fill: nullableMark.fill,
        }),
      );
    }
  } else {
    parts.push(
      textSvg(typeText, typeRight, middle, { ...typeAttributes, anchor: "end" }, nullableMark),
    );
  }

  // The name, then its comment icon and badges, all left of the type.
  const badges = [
    ...(cardColumn.isAutoIncrement ? ["AI"] : []),
    ...(cardColumn.defaultValue ? ["="] : []),
  ];
  const trailingWidth =
    (cardColumn.hasComment ? smallIconSize + itemGap : 0) +
    badges.reduce(
      (total, badge) =>
        total + textWidth(badge, badgeFontSize, "sans", 600) + badgePadding * 2 + itemGap,
      0,
    );
  const nameLeft = iconLeft + keyIconBox + itemGap;
  const nameRoom = typeRight - typeWidth - itemGap - trailingWidth - nameLeft;
  const nameWeight = cardColumn.keyIcon === "primary" ? 600 : 400;
  const name = truncatedText(cardColumn.name, nameRoom, tableFontSize, "mono", nameWeight);
  parts.push(
    textSvg(name, nameLeft, middle, {
      fill: colors.cardForeground,
      size: tableFontSize,
      ...(cardColumn.keyIcon === "primary" ? { weight: 600 } : {}),
    }),
  );
  // A cut name's box fills its room (`truncate`), and what follows starts after the box.
  const nameBoxWidth =
    name === cardColumn.name ? textWidth(name, tableFontSize, "mono", nameWeight) : nameRoom;
  let left = nameLeft + nameBoxWidth + itemGap;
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

/**
 * The card as the canvas draws it: `table.w` wide and 2 px taller than the core's height, since
 * its 1 px border lies outside the header and rows. The core's height still places the lines.
 */
export function tableCardHeight(table: Pick<TableRender, "collapsed" | "columns">): number {
  return tableImageHeight(table) + cardBorder * 2;
}

export function tableSvg(table: TableRender, colors: ImageColors, isPrint: boolean): string {
  const height = tableCardHeight(table);
  const clipId = svgIdOf("table-clip", table.id);
  const width = formatNumber(table.w);
  const shadow = isPrint ? "" : ` filter="url(#${shadowFilterId})"`;
  const rows = table.collapsed
    ? ""
    : table.columns
        .map((column, rowPosition) =>
          rowSvg(column, rowPosition, rowPosition === table.columns.length - 1, table.w, colors),
        )
        .join("");
  // The border as CSS paints a rounded one: the card's rounded box in the border color, and its
  // padding box (radius 7) in the card color over it.
  const innerWidth = formatNumber(table.w - cardBorder * 2);
  const innerHeight = height - cardBorder * 2;
  // The clip only cuts text at the card's sides; the header's square bottom corners of a table
  // with no columns are painted over the rounded corner, as on the canvas.
  return [
    `<g data-table="${escapeXml(table.id)}" transform="translate(${formatNumber(table.x)} ${formatNumber(table.y)})">`,
    `<clipPath id="${clipId}"><rect width="${width}" height="${height}"/></clipPath>`,
    `<rect width="${width}" height="${height}" rx="${cardRadius}" fill="${colors.border}"${shadow}/>`,
    `<rect x="${cardBorder}" y="${cardBorder}" width="${innerWidth}" height="${innerHeight}" rx="${cardRadius - cardBorder}" fill="${colors.card}"/>`,
    `<g clip-path="url(#${clipId})">${headerSvg(table, colors)}${rows}</g>`,
    "</g>",
  ].join("");
}
