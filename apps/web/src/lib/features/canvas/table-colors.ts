// The 12 table colors (TB-04.1, 11-ui-architecture.md, Theming). A diagram stores a table's color
// as a hex value; the canvas and panels draw it with the theme token of the same name, so it
// reads well in light and dark themes (TB-04.2). A color from elsewhere (an imported file) is
// drawn as it is.
export const tableColors = [
  { name: "blue", hex: "#2563eb" },
  { name: "sky", hex: "#0284c7" },
  { name: "cyan", hex: "#0891b2" },
  { name: "teal", hex: "#0d9488" },
  { name: "green", hex: "#16a34a" },
  { name: "lime", hex: "#65a30d" },
  { name: "amber", hex: "#d97706" },
  { name: "orange", hex: "#ea580c" },
  { name: "rose", hex: "#e11d48" },
  { name: "pink", hex: "#db2777" },
  { name: "violet", hex: "#7c3aed" },
  { name: "slate", hex: "#475569" },
] as const;

export type TableColorName = (typeof tableColors)[number]["name"];

const namesByHex = new Map<string, TableColorName>(
  tableColors.map((color) => [color.hex, color.name]),
);

/** The palette name of a stored color, or undefined for a color outside the palette. */
export function tableColorName(color: string | null): TableColorName | undefined {
  return color ? namesByHex.get(color.toLowerCase()) : undefined;
}

/** The CSS color to draw a table's stripe with: its theme token, or the stored hex. */
export function tableColorStyle(color: string | null): string {
  const name = tableColorName(color);
  if (name) {
    return `var(--table-${name})`;
  }
  return color ?? "var(--muted-foreground)";
}
