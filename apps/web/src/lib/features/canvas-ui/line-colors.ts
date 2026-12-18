// The line colors a relationship can take (RL-13.1): Default (no color, today's muted line) and
// the 12 table colors in the palette's order, as the relationship popup offers them, drawn with
// the theme token of each name so a colored line reads well in light and dark themes (RL-13.2).
import { tableColorPalette } from "@dbtablesketch/core-protocol";

import type { TableColorName } from "#lib/features/canvas/table-colors.ts";
import { messages } from "#lib/i18n/en.ts";

/** A line color as the popup holds it: a palette name, or null for Default. */
export type PopupLineColor = TableColorName | null;

export type LineColorChoice = { name: TableColorName; label: string; swatch: string };

export const lineColorChoices: readonly LineColorChoice[] = tableColorPalette.map((color) => ({
  name: color.name,
  label: messages.tableColors[color.name],
  swatch: `var(--table-${color.name})`,
}));
