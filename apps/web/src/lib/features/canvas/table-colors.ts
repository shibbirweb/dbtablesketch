// The 12 table colors (TB-04.1, 11-ui-architecture.md, Theming), shared with the core
// (`tableColorPalette`, which picks a new table's color, TB-04.3). A diagram stores a table's
// color as a hex value; the canvas and panels draw it with the theme token of the same name, so
// it reads well in light and dark themes (TB-04.2). A color from elsewhere (an imported file) is
// drawn as it is.
import { tableColorPalette } from "@dbtablesketch/core-protocol";

export const tableColors = tableColorPalette;

export type TableColorName = (typeof tableColors)[number]["name"];

const namesByHex = new Map<string, TableColorName>(
  tableColors.map((color) => [color.hex, color.name]),
);

/** The palette name of a stored color, or undefined for a color outside the palette. */
export function tableColorName(color: string | null): TableColorName | undefined {
  return color ? namesByHex.get(color.toLowerCase()) : undefined;
}

/** The hex value a diagram stores for a palette color (RL-13.1, as tables store theirs). */
export function tableColorHex(name: TableColorName): string {
  return tableColors.find((color) => color.name === name)!.hex;
}

/** The CSS color to draw a table's stripe with: its theme token, or the stored hex. */
export function tableColorStyle(color: string | null): string {
  const name = tableColorName(color);
  if (name) {
    return `var(--table-${name})`;
  }
  return color ?? "var(--muted-foreground)";
}
