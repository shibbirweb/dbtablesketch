// The 12 group colors (GR-05.2, GR-09.1): the table palette's colors in its order, as the design
// preview offers them in the group toolbar, the group's menu and its Inspector, drawn with the
// theme token of each name.
import { tableColorPalette } from "@dbtablesketch/core-protocol";

import { messages } from "#lib/i18n/en.ts";

import type { GroupColorChoice } from "./group-region.svelte";

export const groupColorChoices: readonly GroupColorChoice[] = tableColorPalette.map((color) => ({
  name: color.name,
  label: messages.tableColors[color.name],
  swatch: `var(--table-${color.name})`,
}));
