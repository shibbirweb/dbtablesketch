// The colors an exported image is drawn with (EX-07.2, 11-ui-architecture.md, Image export).
// An SVG file cannot read the page's theme variables, so the renderer gets plain colors: Online
// docs reads the design tokens the canvas shows (once, before rendering), Print uses the light
// theme's fixed values on white. Color mixes the canvas writes with CSS `color-mix(in oklab, ...)`
// are worked out here, so the file looks the same in any SVG viewer.
import { noteColorNames, type NoteColorName } from "../note-styles.ts";
import { tableColorName, tableColors, type TableColorName } from "../../canvas/table-colors.ts";

export type ImageColors = {
  /** The canvas behind the diagram (`--canvas`). */
  background: string;
  card: string;
  cardForeground: string;
  border: string;
  muted: string;
  mutedForeground: string;
  /** The blueprint grid's fine and strong lines and the dot grid's dots. */
  grid: string;
  gridStrong: string;
  gridDot: string;
  /** Blueprint ink: the foreign key icon and highlighted lines. */
  line: string;
  /** Relationship lines, drawn at 70% as the canvas draws them. */
  lineMuted: string;
  /** The primary key icon. */
  key: string;
  /** The `?` of a nullable type. */
  warning: string;
  rowAlternate: string;
  /** A sticky note's tape. */
  blueprintSoft: string;
  noteBorder: string;
  noteForeground: string;
  tableColors: Record<TableColorName, string>;
  noteColors: Record<NoteColorName, string>;
};

/** The light theme's values (`packages/ui/src/theme.css`), on a white page. */
export const printColors: ImageColors = {
  background: "#ffffff",
  card: "#ffffff",
  cardForeground: "#0b1324",
  border: "#d3deee",
  muted: "#eaf0f9",
  mutedForeground: "#46546b",
  grid: "rgb(29 78 216 / 0.06)",
  gridStrong: "rgb(29 78 216 / 0.12)",
  gridDot: "rgb(29 78 216 / 0.2)",
  line: "#1d4ed8",
  lineMuted: "#46546b",
  key: "#a3530a",
  warning: "#975406",
  rowAlternate: "#f3f7fd",
  blueprintSoft: "#dbe7fb",
  noteBorder: "rgb(43 34 8 / 0.18)",
  noteForeground: "#2b2208",
  tableColors: Object.fromEntries(tableColors.map((color) => [color.name, color.hex])) as Record<
    TableColorName,
    string
  >,
  noteColors: {
    yellow: "#fdf4c8",
    orange: "#fde3c8",
    pink: "#fbdbe6",
    purple: "#e9defb",
    blue: "#dbe8fb",
    teal: "#d3f1ec",
    green: "#dcf2d3",
    gray: "#e7ebf1",
  },
};

/** The light theme as the canvas shows it, whatever theme the page has: Print's page is white. */
export const lightThemeColors: ImageColors = { ...printColors, background: "#f6f8fc" };

/** The page's design tokens as the canvas shows them; a token that is not set keeps Print's. */
export function readImageColors(element: Element = document.documentElement): ImageColors {
  const style = getComputedStyle(element);
  const token = (name: string, fallback: string) =>
    style.getPropertyValue(`--${name}`).trim() || fallback;
  return {
    background: token("canvas", printColors.background),
    card: token("card", printColors.card),
    cardForeground: token("card-foreground", printColors.cardForeground),
    border: token("border", printColors.border),
    muted: token("muted", printColors.muted),
    mutedForeground: token("muted-foreground", printColors.mutedForeground),
    grid: token("grid-line", printColors.grid),
    gridStrong: token("grid-line-strong", printColors.gridStrong),
    gridDot: token("grid-dot", printColors.gridDot),
    line: token("blueprint", printColors.line),
    lineMuted: token("muted-foreground", printColors.lineMuted),
    key: token("key", printColors.key),
    warning: token("warning", printColors.warning),
    rowAlternate: token("row-alternate", printColors.rowAlternate),
    blueprintSoft: token("blueprint-soft", printColors.blueprintSoft),
    noteBorder: token("note-border", printColors.noteBorder),
    noteForeground: token("note-foreground", printColors.noteForeground),
    tableColors: Object.fromEntries(
      tableColors.map((color) => [
        color.name,
        token(`table-${color.name}`, printColors.tableColors[color.name]),
      ]),
    ) as Record<TableColorName, string>,
    noteColors: Object.fromEntries(
      noteColorNames.map((name) => [name, token(`note-${name}`, printColors.noteColors[name])]),
    ) as Record<NoteColorName, string>,
  };
}

type RgbColor = { red: number; green: number; blue: number; alpha: number };

/** A CSS color as the theme writes them: `#rgb`, `#rrggbb` (with alpha too) or `rgb(...)`. */
export function parseColor(text: string): RgbColor | null {
  const color = text.trim().toLowerCase();
  const hex = /^#([0-9a-f]{3,8})$/.exec(color)?.[1];
  if (hex && [3, 4, 6, 8].includes(hex.length)) {
    const isShort = hex.length <= 4;
    const channel = (position: number) =>
      isShort
        ? parseInt(hex[position]! + hex[position]!, 16)
        : parseInt(hex.slice(position * 2, position * 2 + 2), 16);
    const hasAlpha = hex.length === 4 || hex.length === 8;
    return {
      red: channel(0),
      green: channel(1),
      blue: channel(2),
      alpha: hasAlpha ? channel(3) / 255 : 1,
    };
  }
  const functional = /^rgba?\(([^)]*)\)$/.exec(color)?.[1];
  if (functional) {
    const parts = functional.split(/[\s,/]+/).filter((part) => part !== "");
    if (parts.length < 3) {
      return null;
    }
    const numberOf = (part: string, scale: number) =>
      part.endsWith("%") ? (parseFloat(part) / 100) * scale : parseFloat(part);
    const values = {
      red: numberOf(parts[0]!, 255),
      green: numberOf(parts[1]!, 255),
      blue: numberOf(parts[2]!, 255),
      alpha: parts[3] === undefined ? 1 : numberOf(parts[3], 1),
    };
    return Object.values(values).some(Number.isNaN) ? null : values;
  }
  return null;
}

function toLinear(channel: number): number {
  const value = channel / 255;
  return value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4;
}

function fromLinear(value: number): number {
  const gamma = value <= 0.0031308 ? 12.92 * value : 1.055 * value ** (1 / 2.4) - 0.055;
  return Math.round(Math.min(1, Math.max(0, gamma)) * 255);
}

type OklabColor = { lightness: number; greenRed: number; blueYellow: number };

function toOklab(color: RgbColor): OklabColor {
  const red = toLinear(color.red);
  const green = toLinear(color.green);
  const blue = toLinear(color.blue);
  const long = Math.cbrt(0.4122214708 * red + 0.5363325363 * green + 0.0514459929 * blue);
  const medium = Math.cbrt(0.2119034982 * red + 0.6806995451 * green + 0.1073969566 * blue);
  const short = Math.cbrt(0.0883024619 * red + 0.2817188376 * green + 0.6299787005 * blue);
  return {
    lightness: 0.2104542553 * long + 0.793617785 * medium - 0.0040720468 * short,
    greenRed: 1.9779984951 * long - 2.428592205 * medium + 0.4505937099 * short,
    blueYellow: 0.0259040371 * long + 0.7827717662 * medium - 0.808675766 * short,
  };
}

function fromOklab(color: OklabColor): Omit<RgbColor, "alpha"> {
  const long =
    (color.lightness + 0.3963377774 * color.greenRed + 0.2158037573 * color.blueYellow) ** 3;
  const medium =
    (color.lightness - 0.1055613458 * color.greenRed - 0.0638541728 * color.blueYellow) ** 3;
  const short =
    (color.lightness - 0.0894841775 * color.greenRed - 1.291485548 * color.blueYellow) ** 3;
  return {
    red: fromLinear(4.0767416621 * long - 3.3077115913 * medium + 0.2309699292 * short),
    green: fromLinear(-1.2684380046 * long + 2.6097574011 * medium - 0.3413193965 * short),
    blue: fromLinear(-0.0041960863 * long - 0.7034186147 * medium + 1.707614701 * short),
  };
}

function hexOf(channel: number): string {
  return channel.toString(16).padStart(2, "0");
}

/**
 * `color-mix(in oklab, color share%, base)` as a hex value, for opaque colors. A color that
 * cannot be read is returned as it is.
 */
export function mixColors(color: string, base: string, colorShare: number): string {
  const first = parseColor(color);
  const second = parseColor(base);
  if (!first || !second) {
    return color;
  }
  const firstLab = toOklab(first);
  const secondLab = toOklab(second);
  const between = (from: number, to: number) => from * colorShare + to * (1 - colorShare);
  const mixed = fromOklab({
    lightness: between(firstLab.lightness, secondLab.lightness),
    greenRed: between(firstLab.greenRed, secondLab.greenRed),
    blueYellow: between(firstLab.blueYellow, secondLab.blueYellow),
  });
  return `#${hexOf(mixed.red)}${hexOf(mixed.green)}${hexOf(mixed.blue)}`;
}

/**
 * A table's or group's stored color as the image draws it: the theme's value of its palette
 * name, a color from elsewhere as it is, and none as the muted text color, as the canvas does
 * (`tableColorStyle`).
 */
export function imageTableColor(color: string | null, colors: ImageColors): string {
  const name = tableColorName(color);
  if (name) {
    return colors.tableColors[name];
  }
  return color ?? colors.mutedForeground;
}

/** A note's color name as the image draws it; a name outside the 8 is yellow, as on the canvas. */
export function imageNoteColor(colorName: string, colors: ImageColors): string {
  return (noteColorNames as readonly string[]).includes(colorName)
    ? colors.noteColors[colorName as NoteColorName]
    : colors.noteColors.yellow;
}
