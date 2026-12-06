// Text in an exported SVG (EX-08.1): kept as text in the canvas's own system fonts, with no
// embedded font (D17). The stacks are Tailwind's `font-sans` and `font-mono`, which the canvas
// uses. Widths are measured in the browser that draws the image (`withTextMeasurer`) or
// estimated from the font size, and a card's clip path cuts whatever an estimate lets through.

export const sansFontStack =
  "-apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, 'Helvetica Neue', 'Noto Sans', Arial, sans-serif, 'Apple Color Emoji', 'Segoe UI Emoji', 'Segoe UI Symbol', 'Noto Color Emoji'";

export const monoFontStack =
  "ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, 'Liberation Mono', 'Courier New', monospace";

/** Text as XML character data or an attribute value. */
export function escapeXml(text: string): string {
  return text
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&apos;");
}

/** Average glyph width as a share of the font size: monospace fonts are 0.6, sans about 0.55. */
const glyphWidthShare = { mono: 0.6, sans: 0.55 } as const;

export type FontKind = keyof typeof glyphWidthShare;

/** Text measured in one of the canvas's font stacks, at a size and weight, in pixels. */
export type TextMeasurer = {
  width: (text: string, fontSize: number, font: FontKind, weight: number) => number;
  /** The font's ascent and descent, unrounded, as the browser reads them for layout. */
  fontHeight: (
    fontSize: number,
    font: FontKind,
    weight: number,
  ) => { ascent: number; descent: number };
};

/** The measurer of the image being drawn (`withTextMeasurer`), or null to estimate. */
let activeMeasurer: TextMeasurer | null = null;

/**
 * Draws with text measured by `measurer`, as the canvas lays it out, so items after a name,
 * cut names and wrapped note lines land where the canvas puts them; without one (no browser,
 * as in unit tests) widths are estimated from the font size.
 */
export function withTextMeasurer<Drawn>(
  measurer: TextMeasurer | undefined,
  draw: () => Drawn,
): Drawn {
  const previousMeasurer = activeMeasurer;
  activeMeasurer = measurer ?? null;
  try {
    return draw();
  } finally {
    activeMeasurer = previousMeasurer;
  }
}

/** The text's width: measured when a measurer is active, otherwise estimated. */
export function textWidth(text: string, fontSize: number, font: FontKind, weight = 400): number {
  if (activeMeasurer) {
    return activeMeasurer.width(text, fontSize, font, weight);
  }
  return text.length * fontSize * glyphWidthShare[font];
}

/**
 * Measures text with a 2D canvas in the browser drawing the image, in the same font stacks
 * the canvas uses, so widths match the canvas's layout; undefined where there is no canvas.
 */
export function canvasTextMeasurer(): TextMeasurer | undefined {
  if (typeof OffscreenCanvas === "undefined") {
    return undefined;
  }
  const context = new OffscreenCanvas(1, 1).getContext("2d");
  if (!context) {
    return undefined;
  }
  const measure = (text: string, fontSize: number, font: FontKind, weight: number) => {
    context.font = `${weight} ${fontSize}px ${font === "mono" ? monoFontStack : sansFontStack}`;
    return context.measureText(text);
  };
  return {
    width: (text, fontSize, font, weight) => measure(text, fontSize, font, weight).width,
    fontHeight: (fontSize, font, weight) => {
      const metrics = measure("", fontSize, font, weight);
      return { ascent: metrics.fontBoundingBoxAscent, descent: metrics.fontBoundingBoxDescent };
    },
  };
}

/** The text cut with an ellipsis to fit the width, as the canvas's `truncate` does. */
export function truncatedText(
  text: string,
  maximumWidth: number,
  fontSize: number,
  font: FontKind,
  weight = 400,
): string {
  if (textWidth(text, fontSize, font, weight) <= maximumWidth) {
    return text;
  }
  if (!activeMeasurer) {
    const glyphWidth = fontSize * glyphWidthShare[font];
    const fittingLength = Math.max(0, Math.floor(maximumWidth / glyphWidth) - 1);
    return `${text.slice(0, fittingLength)}…`;
  }
  for (let length = text.length - 1; length > 0; length--) {
    const cut = `${text.slice(0, length)}…`;
    if (textWidth(cut, fontSize, font, weight) <= maximumWidth) {
      return cut;
    }
  }
  return "…";
}

/** A number for an SVG attribute: at most two decimals, no trailing zeros. */
export function formatNumber(value: number): string {
  return String(Math.round(value * 100) / 100);
}

/** An XML id made from an object id, keeping it unique: other characters become their code. */
export function svgIdOf(prefix: string, objectId: string): string {
  return `${prefix}-${objectId.replace(/[^A-Za-z0-9-]/g, (character) => `_${character.charCodeAt(0)}_`)}`;
}

export type TextAttributes = {
  fill: string;
  size: number;
  font?: FontKind;
  weight?: number;
  anchor?: "end" | "middle";
  isItalic?: boolean;
  /** The CSS line box's height; the page's `line-height: 1.5` by default. */
  lineHeight?: number;
};

/**
 * Where the browser puts the baseline of a line box `lineHeight` tall centred on `middle`:
 * the font's ascent and descent rounded to whole pixels, and the leading's half above the text
 * rounded down. Null without a measurer, when the text is centred on `middle` instead.
 */
function baselineOf(middle: number, attributes: TextAttributes): number | null {
  if (!activeMeasurer) {
    return null;
  }
  const lineHeight = attributes.lineHeight ?? attributes.size * 1.5;
  const fontHeight = activeMeasurer.fontHeight(
    attributes.size,
    attributes.font ?? "mono",
    attributes.weight ?? 400,
  );
  const ascent = Math.round(fontHeight.ascent);
  const descent = Math.round(fontHeight.descent);
  const halfLeading = Math.floor((lineHeight - (ascent + descent)) / 2);
  return middle - lineHeight / 2 + halfLeading + ascent;
}

/**
 * One line of text on the line box centred on `y`, as the canvas lays it out; `suffix` is text
 * in another color right after it (a nullable type's `?`).
 */
export function textSvg(
  text: string,
  x: number,
  y: number,
  attributes: TextAttributes,
  suffix?: { text: string; fill: string },
): string {
  const weight = attributes.weight ? ` font-weight="${attributes.weight}"` : "";
  const anchor = attributes.anchor ? ` text-anchor="${attributes.anchor}"` : "";
  const italic = attributes.isItalic ? ' font-style="italic"' : "";
  const baseline = baselineOf(y, attributes);
  const placement =
    baseline === null
      ? `y="${formatNumber(y)}" dominant-baseline="central"`
      : `y="${formatNumber(baseline)}"`;
  const suffixBaseline = baseline === null ? ' dominant-baseline="central"' : "";
  const suffixMarkup = suffix
    ? `<tspan${suffixBaseline} fill="${suffix.fill}">${escapeXml(suffix.text)}</tspan>`
    : "";
  return `<text class="${attributes.font ?? "mono"}" x="${formatNumber(x)}" ${placement} font-size="${attributes.size}" fill="${attributes.fill}"${weight}${anchor}${italic}>${escapeXml(text)}${suffixMarkup}</text>`;
}
