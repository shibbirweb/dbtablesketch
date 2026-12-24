// The fonts of the PDF (DC-05.3): IBM Plex Sans and Mono, and Noto Sans Math for the arrows and signs
// those lack. Each comes in files of a script each, so a diagram in English loads three small ones.
import monoRanges from "@fontsource/ibm-plex-mono/unicode.json";
import sansRanges from "@fontsource/ibm-plex-sans/unicode.json";

export type TextStyle = "regular" | "semibold" | "mono";

export type FontSource = {
  /** The file's name without `.woff`, as its package has it. */
  fileName: string;
  /** The font's own name. */
  fontName: string;
  /** Whether the file is made for a character; it may still lack it. */
  covers: (codePoint: number) => boolean;
};

function rangesReader(ranges: string): (codePoint: number) => boolean {
  const pairs = ranges.split(",").map((range) => {
    const [first = "", last = first] = range.slice("U+".length).split("-");
    return [Number.parseInt(first, 16), Number.parseInt(last, 16)] as const;
  });
  return (codePoint) => pairs.some(([first, last]) => codePoint >= first && codePoint <= last);
}

function sourcesOf(
  family: string,
  fontName: string,
  weight: number,
  rangesByScript: Record<string, string>,
): FontSource[] {
  // Latin first: it is in every diagram and has most signs.
  return Object.entries(rangesByScript)
    .toSorted(([script], [otherScript]) =>
      script === "latin" ? -1 : otherScript === "latin" ? 1 : 0,
    )
    .map(([script, ranges]) => ({
      fileName: `${family}-${script}-${weight}-normal`,
      fontName,
      covers: rangesReader(ranges),
    }));
}

const sans = sourcesOf("ibm-plex-sans", "IBMPlexSans", 400, sansRanges);
const semibold = sourcesOf("ibm-plex-sans", "IBMPlexSans-SemiBold", 600, sansRanges);
const mono = sourcesOf("ibm-plex-mono", "IBMPlexMono", 400, monoRanges);
const signs: FontSource = {
  fileName: "noto-sans-math-latin-400-normal",
  fontName: "NotoSansMath-Regular",
  covers: () => true,
};

/** Where a style's characters are looked for, in order. */
export const fontSourcesByStyle: Record<TextStyle, readonly FontSource[]> = {
  regular: [...sans, signs],
  semibold: [...semibold, signs],
  // Plex Mono has no Greek.
  mono: [...mono, ...sans, signs],
};
