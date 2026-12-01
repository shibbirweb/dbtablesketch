// The 12 table colors (TB-04.1, 06-data-model.md): a diagram stores a table's color as one of
// these hex values. The core picks the next one for a new table with the `auto` default table
// color (TB-04.3, DM-05); the canvas draws each with the theme token of the same name.
export const tableColorPalette = [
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

/**
 * The color a new table gets with the `auto` default (TB-04.3): the palette color after the
 * last table's, in turn, so new tables are never grey. Tables with no color, or a color outside
 * the palette, are passed over; with none to go by, the first color (blue).
 */
export function nextTableColor(existingColors: readonly (string | null)[]): string {
  const hexes = tableColorPalette.map((color) => color.hex as string);
  for (let position = existingColors.length - 1; position >= 0; position--) {
    const paletteIndex = hexes.indexOf(existingColors[position]?.toLowerCase() ?? "");
    if (paletteIndex >= 0) {
      return hexes[(paletteIndex + 1) % hexes.length]!;
    }
  }
  return hexes[0]!;
}
