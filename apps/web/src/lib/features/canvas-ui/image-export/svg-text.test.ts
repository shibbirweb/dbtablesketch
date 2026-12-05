// Text and color helpers of the image renderer.
import { describe, expect, test } from "vitest";

import { mixColors, parseColor } from "./image-colors.ts";
import { escapeXml, svgIdOf, truncatedText } from "./svg-text.ts";

describe("svg text", () => {
  test("escapeXml escapes markup characters", () => {
    expect(escapeXml(`<a href="x">Tom & Jerry's</a>`)).toBe(
      "&lt;a href=&quot;x&quot;&gt;Tom &amp; Jerry&apos;s&lt;/a&gt;",
    );
    expect(escapeXml("plain_name")).toBe("plain_name");
  });

  test("truncatedText keeps text that fits and cuts longer text with an ellipsis", () => {
    expect(truncatedText("orders", 100, 12, "mono")).toBe("orders");
    const cut = truncatedText("a_very_long_column_name", 72, 12, "mono");
    expect(cut.endsWith("…")).toBe(true);
    expect(cut.length).toBeLessThanOrEqual(10);
  });

  test("svgIdOf keeps ids unique and valid", () => {
    expect(svgIdOf("table-clip", "orders")).toBe("table-clip-orders");
    expect(svgIdOf("table-clip", "a b")).not.toBe(svgIdOf("table-clip", "a_b"));
    expect(svgIdOf("table-clip", "a.b:c")).toMatch(/^[A-Za-z0-9_-]+$/);
  });
});

describe("image colors", () => {
  test("parseColor reads the theme's hex and rgb colors", () => {
    expect(parseColor("#2563eb")).toEqual({ red: 37, green: 99, blue: 235, alpha: 1 });
    expect(parseColor("#fff")).toEqual({ red: 255, green: 255, blue: 255, alpha: 1 });
    expect(parseColor("rgb(29 78 216 / 0.06)")).toEqual({
      red: 29,
      green: 78,
      blue: 216,
      alpha: 0.06,
    });
    expect(parseColor("var(--table-blue)")).toBeNull();
  });

  test("mixColors mixes in oklab as color-mix does", () => {
    expect(mixColors("#2563eb", "#ffffff", 1)).toBe("#2563eb");
    expect(mixColors("#2563eb", "#ffffff", 0)).toBe("#ffffff");
    // color-mix(in oklab, #2563eb 12%, #ffffff), as a browser computes it.
    const tint = parseColor(mixColors("#2563eb", "#ffffff", 0.12))!;
    expect(tint.blue).toBeGreaterThan(245);
    expect(tint.red).toBeGreaterThan(220);
    expect(tint.red).toBeLessThan(240);
    expect(mixColors("not a color", "#ffffff", 0.5)).toBe("not a color");
  });
});
