// TH-01.2: every text color reads on the surfaces it is drawn on, in the light and the dark
// theme. The ratios are computed from the design tokens in `packages/ui/src/theme.css` with the
// browser's mixing: `color-mix(in oklab, ...)` for a table header's tint, and a `/10`-style tint
// or a `color-mix(..., transparent)` region laid over the surface below it. Text needs 4.5:1
// (WCAG 1.4.3; all of it is under 18px), icons and lines that carry meaning 3:1 (WCAG 1.4.11).
// Field and card outlines are left to TH-04 (owner, D4 of the light and dark theme plan).
import { readFileSync } from "node:fs";

import { describe, expect, test } from "vitest";

import { tableColors } from "#lib/features/canvas/table-colors.ts";
import { mixColors, parseColor } from "#lib/features/canvas-ui/image-export/image-colors.ts";
import { noteColorNames } from "#lib/features/canvas-ui/note-styles.ts";
import { tableHeaderTintPercent } from "#lib/features/canvas-ui/table-card/table-card-model.ts";

const textContrast = 4.5;
const iconContrast = 3;

// Read from disk: Vitest hands CSS imports over empty.
function readRepositoryFile(path: string): string {
  return readFileSync(new URL(`../../../../../${path}`, import.meta.url), "utf8");
}

const themeCss = readRepositoryFile("packages/ui/src/theme.css");
const buttonSource = readRepositoryFile("packages/ui/src/lib/components/ui/button/button.svelte");
const menuItemSource = readRepositoryFile(
  "packages/ui/src/lib/components/ui/dropdown-menu/dropdown-menu-item.svelte",
);

type ThemeName = "light" | "dark";

function themeBlock(selector: string): Map<string, string> {
  const start = themeCss.indexOf(`${selector} {`);
  const block = themeCss.slice(start, themeCss.indexOf("}", start));
  return new Map(
    [...block.matchAll(/--([\w-]+):\s*(#[0-9a-f]{3,8});/gi)].map((match) => [
      match[1]!,
      match[2]!.toLowerCase(),
    ]),
  );
}

const themes: Record<ThemeName, Map<string, string>> = {
  light: themeBlock(":root"),
  dark: themeBlock(".dark"),
};

function tokenOf(themeName: ThemeName, name: string): string {
  const value = themes[themeName].get(name);
  if (!value) {
    throw new Error(`--${name} is not a hex color in the ${themeName} theme`);
  }
  return value;
}

function channelsOf(color: string): { red: number; green: number; blue: number } {
  const parsed = parseColor(color);
  if (!parsed) {
    throw new Error(`${color} is not a color`);
  }
  return parsed;
}

function hexOf(channel: number): string {
  return Math.round(channel).toString(16).padStart(2, "0");
}

/** A color at `alpha` laid over an opaque surface, as the browser composites it. */
function overSurface(color: string, alpha: number, surface: string): string {
  const top = channelsOf(color);
  const bottom = channelsOf(surface);
  const between = (from: number, to: number) => from * alpha + to * (1 - alpha);
  return `#${hexOf(between(top.red, bottom.red))}${hexOf(between(top.green, bottom.green))}${hexOf(between(top.blue, bottom.blue))}`;
}

function relativeLuminance(color: string): number {
  const linear = (channel: number) => {
    const value = channel / 255;
    return value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4;
  };
  const { red, green, blue } = channelsOf(color);
  return 0.2126 * linear(red) + 0.7152 * linear(green) + 0.0722 * linear(blue);
}

function contrastRatio(first: string, second: string): number {
  const [lighter, darker] = [relativeLuminance(first), relativeLuminance(second)].sort(
    (one, two) => two - one,
  );
  return (lighter! + 0.05) / (darker! + 0.05);
}

type ColorPair = { name: string; text: string; surface: string; minimum: number };

/** The pairs under their minimum, written so a failure names each one with its ratio. */
function failingPairs(pairs: ColorPair[]): string[] {
  return pairs
    .map((pair) => ({ ...pair, ratio: contrastRatio(pair.text, pair.surface) }))
    .filter((pair) => pair.ratio < pair.minimum)
    .map((pair) => `${pair.name}: ${pair.ratio.toFixed(2)} (needs ${pair.minimum})`);
}

/** The percentage of a `<prefix>bg-destructive/<n>` class in a component's classes. */
function destructiveTintOf(source: string, prefix: string): number {
  const escapedPrefix = prefix.replace(/[[\]=]/g, (character) => `\\${character}`);
  const match = new RegExp(`(?:^|[\\s"])${escapedPrefix}bg-destructive/(\\d+)(?=[\\s"])`).exec(
    source,
  );
  if (!match) {
    throw new Error(`no ${prefix}bg-destructive/<n> class`);
  }
  return Number(match[1]) / 100;
}

const surfaceTokens = [
  "background",
  "card",
  "popover",
  "secondary",
  "muted",
  "accent",
  "row-alternate",
  "blueprint-soft",
  "canvas",
] as const;

/** Every token surface, plus a highlighted row (`bg-blueprint-soft/70` over the card). */
function surfacesOf(themeName: ThemeName): { name: string; color: string }[] {
  return [
    ...surfaceTokens.map((name) => ({ name, color: tokenOf(themeName, name) })),
    {
      name: "blueprint-soft/70 on card",
      color: overSurface(tokenOf(themeName, "blueprint-soft"), 0.7, tokenOf(themeName, "card")),
    },
  ];
}

/** A table header: the card mixed with the table's color in oklab (`table-card.svelte`). */
function tableHeaderOf(themeName: ThemeName, cardColor: string, tableColor: string): string {
  return mixColors(tableColor, tokenOf(themeName, "card"), tableHeaderTintPercent(cardColor) / 100);
}

const themeNames: ThemeName[] = ["light", "dark"];

describe.each(themeNames)("theme contrast in the %s theme", (themeName) => {
  const token = (name: string) => tokenOf(themeName, name);

  test("TH-01.2 text tokens pass 4.5:1 and the key icon 3:1 on every surface", () => {
    const pairs: ColorPair[] = [];
    for (const surface of surfacesOf(themeName)) {
      for (const textToken of [
        "foreground",
        "muted-foreground",
        "primary",
        "blueprint",
        "destructive",
        "warning",
      ]) {
        pairs.push({
          name: `--${textToken} on ${surface.name}`,
          text: token(textToken),
          surface: surface.color,
          minimum: textContrast,
        });
      }
      pairs.push({
        name: `--key on ${surface.name}`,
        text: token("key"),
        surface: surface.color,
        minimum: iconContrast,
      });
    }
    pairs.push({
      name: "--primary-foreground on --primary",
      text: token("primary-foreground"),
      surface: token("primary"),
      minimum: textContrast,
    });
    expect(failingPairs(pairs)).toEqual([]);
  });

  test("TH-01.2 the name, count and issue badge pass 4.5:1 on each table color's header", () => {
    const pairs: ColorPair[] = [];
    for (const color of tableColors) {
      const header = tableHeaderOf(
        themeName,
        `var(--table-${color.name})`,
        token(`table-${color.name}`),
      );
      for (const textToken of ["foreground", "muted-foreground", "warning"]) {
        pairs.push({
          name: `--${textToken} on the ${color.name} header`,
          text: token(textToken),
          surface: header,
          minimum: textContrast,
        });
      }
    }
    expect(failingPairs(pairs)).toEqual([]);
  });

  test("TH-01.2 a table color from an imported file, black, white or a pure hue, keeps its header text at 4.5:1", () => {
    // Drawn as it is, so its header mixes less of it than a palette color's.
    expect(tableHeaderTintPercent("#ffffff")).toBeLessThan(
      tableHeaderTintPercent("var(--table-blue)"),
    );
    const pairs: ColorPair[] = [];
    for (const importedColor of [
      "#000000",
      "#ffffff",
      "#ff0000",
      "#00ff00",
      "#0000ff",
      "#ffff00",
    ]) {
      const header = tableHeaderOf(themeName, importedColor, importedColor);
      for (const textToken of ["foreground", "muted-foreground", "warning"]) {
        pairs.push({
          name: `--${textToken} on a ${importedColor} header`,
          text: token(textToken),
          surface: header,
          minimum: textContrast,
        });
      }
    }
    // A table with no color draws its stripe and tint with the muted text color.
    const uncoloredHeader = tableHeaderOf(
      themeName,
      "var(--muted-foreground)",
      token("muted-foreground"),
    );
    for (const textToken of ["foreground", "muted-foreground", "warning"]) {
      pairs.push({
        name: `--${textToken} on an uncolored header`,
        text: token(textToken),
        surface: uncoloredHeader,
        minimum: textContrast,
      });
    }
    expect(failingPairs(pairs)).toEqual([]);
  });

  test("CM-06.1 every color of the code editor passes 4.5:1 on its text, its line and a selection", () => {
    const pairs = ["keyword", "name", "type", "string", "number", "setting", "comment"].flatMap(
      (part) =>
        ["card", "row-alternate", "blueprint-soft"].map((surface) => ({
          name: `--code-${part} on --${surface}`,
          text: token(`code-${part}`),
          surface: token(surface),
          minimum: textContrast,
        })),
    );
    expect(failingPairs(pairs)).toEqual([]);
  });

  test("VH-05.2 compare mode's signs and the text beside them pass 4.5:1 where they are drawn", () => {
    // `change-marks.css` and `compare-bar.svelte`: the mark's color over the card at 12% on a row,
    // a header and the legend; a group's header as every group color; a note's paper is gray.
    const pairs: ColorPair[] = [];
    for (const mark of ["added", "changed", "removed"]) {
      const color = token(`change-${mark}`);
      const region = overSurface(color, 0.06, token("canvas"));
      const surfaces = {
        "row and header": tableHeaderOf(themeName, `var(--change-${mark})`, color),
        "group header": overSurface(color, 0.14, region),
      };
      for (const [surfaceName, surface] of Object.entries(surfaces)) {
        const textColors = {
          foreground: token("foreground"),
          "muted-foreground": token("muted-foreground"),
          sign: color,
          // The list's Show on canvas (VH-08.1) is in the accent color on the row's surface.
          ...(surfaceName === "row and header"
            ? { warning: token("warning"), blueprint: token("blueprint") }
            : {}),
        };
        for (const [textName, text] of Object.entries(textColors)) {
          pairs.push({
            name: `${textName} on the ${mark} ${surfaceName}`,
            text,
            surface,
            minimum: textContrast,
          });
        }
      }
      // The sign of a note and of a line's label, and a line's end labels.
      for (const surfaceToken of ["note-gray", "card", "canvas"]) {
        pairs.push({
          name: `the ${mark} sign on --${surfaceToken}`,
          text: color,
          surface: token(surfaceToken),
          minimum: textContrast,
        });
      }
    }
    expect(failingPairs(pairs)).toEqual([]);
  });

  test("TH-01.2 note text passes 4.5:1 on each of the 8 note colors", () => {
    expect(noteColorNames).toHaveLength(8);
    const pairs = noteColorNames.map((name) => ({
      name: `--note-foreground on --note-${name}`,
      text: token("note-foreground"),
      surface: token(`note-${name}`),
      minimum: textContrast,
    }));
    expect(failingPairs(pairs)).toEqual([]);
  });

  test("TH-01.2 a group's name and count pass 4.5:1 on each group color's header", () => {
    // `group-region-view.svelte`: the region is the color at 6% over the canvas, its header
    // 14% more on top.
    const pairs: ColorPair[] = [];
    for (const color of tableColors) {
      const groupColor = token(`table-${color.name}`);
      const region = overSurface(groupColor, 0.06, token("canvas"));
      const header = overSurface(groupColor, 0.14, region);
      for (const textToken of ["foreground", "muted-foreground"]) {
        pairs.push({
          name: `--${textToken} on the ${color.name} group header`,
          text: token(textToken),
          surface: header,
          minimum: textContrast,
        });
      }
    }
    expect(failingPairs(pairs)).toEqual([]);
  });

  test("TH-01.2 a destructive button and menu item pass 4.5:1 on their own tint", () => {
    // The destructive button is drawn in dialogs and the destructive item in menus, both on
    // `--popover`; delete actions in panels and popups tint on hover (`hover:bg-destructive/10`).
    const darkPrefix = themeName === "dark" ? "dark:" : "";
    const tints = [
      {
        name: "the destructive button at rest",
        share: destructiveTintOf(buttonSource, darkPrefix),
        surfaceTokens: ["popover", "card"],
      },
      {
        name: "the destructive button hovered",
        share: destructiveTintOf(buttonSource, `${darkPrefix}hover:`),
        surfaceTokens: ["popover", "card"],
      },
      {
        name: "a focused destructive menu item",
        share: destructiveTintOf(menuItemSource, `${darkPrefix}data-[variant=destructive]:focus:`),
        surfaceTokens: ["popover", "card"],
      },
      {
        name: "a hovered delete action",
        share: 0.1,
        surfaceTokens: ["popover", "card", "background"],
      },
    ];
    const pairs: ColorPair[] = [];
    for (const tint of tints) {
      for (const surfaceToken of tint.surfaceTokens) {
        pairs.push({
          name: `--destructive on ${tint.name} (${Math.round(tint.share * 100)}%) over --${surfaceToken}`,
          text: token("destructive"),
          surface: overSurface(token("destructive"), tint.share, token(surfaceToken)),
          minimum: textContrast,
        });
      }
    }
    expect(failingPairs(pairs)).toEqual([]);
  });

  test("TH-01.2 relationship lines pass 3:1 on the canvas and their labels 4.5:1", () => {
    // `relationship-line.svelte`: `text-muted-foreground/70`, `text-blueprint` when highlighted;
    // `line-label.svelte`: muted text on the card.
    const pairs: ColorPair[] = [
      {
        name: "a relationship line on --canvas",
        text: overSurface(token("muted-foreground"), 0.7, token("canvas")),
        surface: token("canvas"),
        minimum: iconContrast,
      },
      {
        name: "a highlighted relationship line on --canvas",
        text: token("blueprint"),
        surface: token("canvas"),
        minimum: iconContrast,
      },
      {
        name: "a line label on --card",
        text: token("muted-foreground"),
        surface: token("card"),
        minimum: textContrast,
      },
    ];
    expect(failingPairs(pairs)).toEqual([]);
  });
});
