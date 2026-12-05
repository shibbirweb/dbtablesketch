// Text in an exported SVG (EX-08.1): kept as text in the canvas's own system fonts, with no
// embedded font (D17). The stacks are Tailwind's `font-sans` and `font-mono`, which the canvas
// uses. Text is never measured: widths are estimated from the font size, and a card's clip path
// cuts whatever the estimate lets through.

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

export function estimatedTextWidth(text: string, fontSize: number, font: FontKind): number {
  return text.length * fontSize * glyphWidthShare[font];
}

/** The text cut with an ellipsis to fit the width, as the canvas's `truncate` does. */
export function truncatedText(
  text: string,
  maximumWidth: number,
  fontSize: number,
  font: FontKind,
): string {
  if (estimatedTextWidth(text, fontSize, font) <= maximumWidth) {
    return text;
  }
  const glyphWidth = fontSize * glyphWidthShare[font];
  const fittingLength = Math.max(0, Math.floor(maximumWidth / glyphWidth) - 1);
  return `${text.slice(0, fittingLength)}…`;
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
