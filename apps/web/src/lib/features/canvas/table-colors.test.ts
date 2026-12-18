// The 12 table colors (TB-04): every one keeps header text readable in both themes. The header
// draws the theme's foreground on the card mixed with 12% of the table color in oklab, the way
// the canvas styles it (`color-mix(in oklab, var(--table-color) 12%, var(--card))`).
import { readFileSync } from "node:fs";

import { describe, expect, test } from "vitest";

import { tableColorHex, tableColorName, tableColors } from "./table-colors.ts";

type Rgb = [number, number, number];

// Read from disk: Vitest hands CSS imports over empty.
const themeCss = readFileSync(
  new URL("../../../../../../packages/ui/src/theme.css", import.meta.url),
  "utf8",
);

function themeBlock(selector: string): Map<string, string> {
  const start = themeCss.indexOf(`${selector} {`);
  const block = themeCss.slice(start, themeCss.indexOf("}", start));
  return new Map(
    [...block.matchAll(/--([\w-]+):\s*(#[0-9a-f]{6});/gi)].map((match) => [match[1]!, match[2]!]),
  );
}

function hexToRgb(hex: string): Rgb {
  const value = Number.parseInt(hex.slice(1), 16);
  return [(value >> 16) / 255, ((value >> 8) & 255) / 255, (value & 255) / 255];
}

const toLinear = (channel: number) =>
  channel <= 0.04045 ? channel / 12.92 : ((channel + 0.055) / 1.055) ** 2.4;
const fromLinear = (channel: number) =>
  channel <= 0.0031308 ? channel * 12.92 : 1.055 * channel ** (1 / 2.4) - 0.055;

function toOklab([red, green, blue]: Rgb): Rgb {
  const [r, g, b] = [toLinear(red), toLinear(green), toLinear(blue)];
  const l = Math.cbrt(0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b);
  const m = Math.cbrt(0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b);
  const s = Math.cbrt(0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b);
  return [
    0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s,
    1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s,
    0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s,
  ];
}

function fromOklab([lightness, a, b]: Rgb): Rgb {
  const l = (lightness + 0.3963377774 * a + 0.2158037573 * b) ** 3;
  const m = (lightness - 0.1055613458 * a - 0.0638541728 * b) ** 3;
  const s = (lightness - 0.0894841775 * a - 1.291485548 * b) ** 3;
  const clamp = (channel: number) => Math.min(1, Math.max(0, fromLinear(channel)));
  return [
    clamp(4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s),
    clamp(-1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s),
    clamp(-0.0041960863 * l - 0.7034186147 * m + 1.707614701 * s),
  ];
}

function mixInOklab(first: Rgb, second: Rgb, firstShare: number): Rgb {
  const [one, two] = [toOklab(first), toOklab(second)];
  return fromOklab(
    [0, 1, 2].map((index) => one[index]! * firstShare + two[index]! * (1 - firstShare)) as Rgb,
  );
}

function luminance(color: Rgb): number {
  const [r, g, b] = color.map(toLinear) as Rgb;
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

function contrast(first: Rgb, second: Rgb): number {
  const [lighter, darker] = [luminance(first), luminance(second)].sort((one, two) => two - one);
  return (lighter! + 0.05) / (darker! + 0.05);
}

describe("table colors", () => {
  test("TB-04.1 there are 12, each with a theme token in the light and dark themes", () => {
    expect(tableColors).toHaveLength(12);
    for (const theme of [themeBlock(":root"), themeBlock(".dark")]) {
      for (const color of tableColors) {
        expect(theme.has(`table-${color.name}`), color.name).toBe(true);
      }
    }
    // A diagram stores the light theme's value.
    const light = themeBlock(":root");
    for (const color of tableColors) {
      expect(light.get(`table-${color.name}`)).toBe(color.hex);
    }
  });

  test("TB-04.2 every color keeps header text at a contrast of at least 4.5:1 in both themes", () => {
    for (const [themeName, theme] of [
      ["light", themeBlock(":root")],
      ["dark", themeBlock(".dark")],
    ] as const) {
      const foreground = hexToRgb(theme.get("foreground")!);
      const card = hexToRgb(theme.get("card")!);
      for (const color of tableColors) {
        const header = mixInOklab(hexToRgb(theme.get(`table-${color.name}`)!), card, 0.12);
        expect(
          contrast(foreground, header),
          `${color.name} in ${themeName}`,
        ).toBeGreaterThanOrEqual(4.5);
      }
    }
  });

  test("RL-13.1 a palette color's name gives the hex a diagram stores, and the hex its name back", () => {
    for (const color of tableColors) {
      expect(tableColorHex(color.name)).toBe(color.hex);
      expect(tableColorName(tableColorHex(color.name))).toBe(color.name);
    }
  });
});
