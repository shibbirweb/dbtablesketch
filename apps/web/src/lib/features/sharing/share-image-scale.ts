// How large the image of a public diagram is drawn (SH-04.2).

/** The image export's Standard scale (EX-07.1). */
const standardScale = 1.25;

/** The Standard scale, or less when the longer side would pass the limit. */
export function shareImageScale(
  size: { width: number; height: number },
  longestSide: number,
): number {
  const scale = Math.min(standardScale, longestSide / Math.max(size.width, size.height));
  // Rounded down, so the image's rounded-up pixel size never passes the limit.
  return Math.floor(scale * 100_000) / 100_000;
}
