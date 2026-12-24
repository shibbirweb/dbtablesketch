// The share image is drawn in the light theme whatever theme the page has (SH-04.2), from colors
// written down in image-colors.ts: they must be the theme's own.
import { readFileSync } from "node:fs";

import { afterEach, expect, test, vi } from "vitest";

import { lightThemeColors, readImageColors } from "./image-colors.ts";

afterEach(() => {
  vi.unstubAllGlobals();
});

test("SH-04.2 the light theme's colors are the ones of theme.css", () => {
  // Read from disk: Vitest hands CSS imports over empty.
  const themeCss = readFileSync(
    new URL("../../../../../../../packages/ui/src/theme.css", import.meta.url),
    "utf8",
  );
  const lightBlock = themeCss.slice(themeCss.indexOf(":root {"), themeCss.indexOf(".dark {"));
  const readNames: string[] = [];
  vi.stubGlobal("getComputedStyle", () => ({
    getPropertyValue: (name: string) => {
      readNames.push(name);
      return new RegExp(`${name}: ([^;]+);`).exec(lightBlock)?.[1] ?? "missing";
    },
  }));

  expect(readImageColors({} as Element)).toEqual(lightThemeColors);
  expect(readNames).toContain("--canvas");
});
