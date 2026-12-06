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

/** A text's width in pixels in one of the canvas's font stacks, at a size and weight. */
export type TextMeasurer = (
  text: string,
  fontSize: number,
  font: FontKind,
  weight: number,
) => number;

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
    return activeMeasurer(text, fontSize, font, weight);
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
  return (text, fontSize, font, weight) => {
    context.font = `${weight} ${fontSize}px ${font === "mono" ? monoFontStack : sansFontStack}`;
    return context.measureText(text).width;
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
};

/** One line of text centred on `y`; `extra` is markup appended inside (a `<tspan>`). */
export function textSvg(
  text: string,
  x: number,
  y: number,
  attributes: TextAttributes,
  extra = "",
): string {
  const weight = attributes.weight ? ` font-weight="${attributes.weight}"` : "";
  const anchor = attributes.anchor ? ` text-anchor="${attributes.anchor}"` : "";
  const italic = attributes.isItalic ? ' font-style="italic"' : "";
  return `<text class="${attributes.font ?? "mono"}" x="${formatNumber(x)}" y="${formatNumber(y)}" dominant-baseline="central" font-size="${attributes.size}" fill="${attributes.fill}"${weight}${anchor}${italic}>${escapeXml(text)}${extra}</text>`;
}
