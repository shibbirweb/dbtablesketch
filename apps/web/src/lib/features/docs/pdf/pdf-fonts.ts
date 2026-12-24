// The text of the PDF: which font draws each character, how wide it is, the codes it is written
// with, and the fonts embedded with only the glyphs used (DC-05.3). Every code says which text it
// stands for, so what is drawn can be searched and copied, also a character that no font has, which
// is drawn as a box.
import { readFontFile, type FontFile } from "./font-file.ts";
import { fontSourcesByStyle, type FontSource, type TextStyle } from "./font-sources.ts";
import { hexOf, pdfNumber, utf16Hex, type PdfFile } from "./pdf-file.ts";
import { charactersOf, tidyText } from "./text-characters.ts";

/** Reads a font file by its name (`ibm-plex-sans-latin-400-normal`). */
export type LoadFont = (fileName: string) => Promise<Uint8Array<ArrayBuffer>>;

type EmbeddedFont = {
  /** What the pages call it. */
  resourceName: string;
  source: FontSource;
  file: FontFile;
  /** What each code draws and says; code 0 is not used. */
  codes: { glyph: number; width: number; text: string }[];
};

type DrawnGlyph = {
  font: EmbeddedFont;
  glyph: number;
  /** In thousandths of the font's size. */
  width: number;
  text: string;
  /** Given when it is first drawn, so only what is drawn is embedded; 0 until then. */
  code: number;
};

/** Glyphs in a row of one font, as hexadecimal codes. */
export type GlyphRun = { resourceName: string; codes: string; width: number };

/** What the writer itself puts between the diagram's texts. */
const ownCharacters = Array.from({ length: 0x7f - 0x20 }, (_, position) =>
  String.fromCharCode(0x20 + position),
).join("");

const invisible = /^\p{Default_Ignorable_Code_Point}$/u;

/** The characters of every string in `value`, whatever it is made of. */
function collectCharacters(value: unknown, characters: Set<string>): void {
  if (typeof value === "string") {
    for (const character of charactersOf(tidyText(value))) {
      if (character !== "\n") {
        characters.add(character);
      }
    }
  } else if (typeof value === "object" && value !== null) {
    for (const part of Object.values(value)) {
      collectCharacters(part, characters);
    }
  }
}

export class PdfFonts {
  #glyphsByStyle: Record<TextStyle, Map<string, readonly DrawnGlyph[]>> = {
    regular: new Map(),
    semibold: new Map(),
    mono: new Map(),
  };
  #fonts = new Map<string, Promise<EmbeddedFont>>();
  #loadFont: LoadFont;
  /** Characters that no font has, in the order of their numbers. */
  missingCharacters: readonly string[] = [];

  private constructor(loadFont: LoadFont) {
    this.#loadFont = loadFont;
  }

  /** The fonts for every text in `texts`, an object of any shape. */
  static async load(texts: unknown, loadFont: LoadFont): Promise<PdfFonts> {
    const fonts = new PdfFonts(loadFont);
    const characters = new Set(ownCharacters);
    collectCharacters(texts, characters);
    const missing = new Set<string>();
    // In a fixed order, so the same diagram gives the same file.
    const sorted = [...characters].toSorted();
    for (const style of ["regular", "semibold", "mono"] as const) {
      for (const character of sorted) {
        fonts.#glyphsByStyle[style].set(
          character,
          await fonts.#findGlyphs(style, character, missing),
        );
      }
    }
    fonts.missingCharacters = [...missing].toSorted(
      (first, second) => first.codePointAt(0)! - second.codePointAt(0)!,
    );
    return fonts;
  }

  #open(source: FontSource): Promise<EmbeddedFont> {
    let opening = this.#fonts.get(source.fileName);
    if (opening === undefined) {
      const resourceName = `F${this.#fonts.size + 1}`;
      opening = this.#loadFont(source.fileName).then(async (bytes) => ({
        resourceName,
        source,
        file: await readFontFile(bytes),
        codes: [{ glyph: 0, width: 0, text: "" }],
      }));
      this.#fonts.set(source.fileName, opening);
    }
    return opening;
  }

  async #findGlyph(style: TextStyle, codePoint: number, text: string): Promise<DrawnGlyph | null> {
    for (const source of fontSourcesByStyle[style]) {
      if (source.covers(codePoint)) {
        const font = await this.#open(source);
        const glyph = font.file.glyphOf(codePoint);
        if (glyph !== undefined) {
          return glyphIn(font, glyph, text);
        }
      }
    }
    return null;
  }

  async #findGlyphs(
    style: TextStyle,
    character: string,
    missing: Set<string>,
  ): Promise<DrawnGlyph[]> {
    // A letter and its accent written apart are drawn as the one glyph made for both.
    const composed = [...character.normalize("NFC")];
    if (composed.length === 1 && !invisible.test(character)) {
      const drawn = await this.#findGlyph(style, composed[0]!.codePointAt(0)!, character);
      if (drawn !== null) {
        return [drawn];
      }
    }
    const glyphs: DrawnGlyph[] = [];
    for (const part of character) {
      const isInvisible = invisible.test(part);
      const drawn = isInvisible ? null : await this.#findGlyph(style, part.codePointAt(0)!, part);
      if (drawn !== null) {
        glyphs.push(drawn);
      } else {
        const latin = await this.#open(fontSourcesByStyle[style][0]!);
        if (isInvisible) {
          glyphs.push(glyphIn(latin, latin.file.glyphOf(0x20)!, part, 0));
        } else {
          missing.add(part);
          // Glyph 0 is the font's box for a missing character.
          glyphs.push(glyphIn(latin, 0, part));
        }
      }
    }
    return glyphs;
  }

  #glyphsOf(style: TextStyle, character: string): readonly DrawnGlyph[] {
    const glyphs = this.#glyphsByStyle[style];
    const found = glyphs.get(character);
    if (found !== undefined) {
      return found;
    }
    // A name that starts with a mark, written after a character of ours: each is known by itself.
    const [first = "", ...marks] = character;
    return [...(glyphs.get(first) ?? []), ...(glyphs.get(marks.join("")) ?? [])];
  }

  /** The width of one character of `charactersOf`, in points. */
  characterWidth(style: TextStyle, size: number, character: string): number {
    let width = 0;
    for (const glyph of this.#glyphsOf(style, character)) {
      width += glyph.width;
    }
    return (width * size) / 1000;
  }

  textWidth(style: TextStyle, size: number, text: string): number {
    let width = 0;
    for (const character of charactersOf(text)) {
      width += this.characterWidth(style, size, character);
    }
    return width;
  }

  runsOf(style: TextStyle, size: number, text: string): GlyphRun[] {
    const runs: GlyphRun[] = [];
    for (const character of charactersOf(text)) {
      for (const drawn of this.#glyphsOf(style, character)) {
        const { font, glyph, width, text: drawnText } = drawn;
        if (drawn.code === 0) {
          drawn.code = font.codes.push({ glyph, width, text: drawnText }) - 1;
        }
        let run = runs.at(-1);
        if (run?.resourceName !== font.resourceName) {
          run = { resourceName: font.resourceName, codes: "", width: 0 };
          runs.push(run);
        }
        run.codes += hexOf(drawn.code);
        run.width += (width * size) / 1000;
      }
    }
    return runs;
  }

  /** Writes the fonts into the file; returns the pages' font resources. */
  async write(file: PdfFile): Promise<string> {
    const resources: string[] = [];
    for (const opening of this.#fonts.values()) {
      const font = await opening;
      if (font.codes.length > 1) {
        resources.push(`/${font.resourceName} ${await writeFont(file, font)} 0 R`);
      }
    }
    return `<< ${resources.join(" ")} >>`;
  }
}

function glyphIn(font: EmbeddedFont, glyph: number, text: string, width?: number): DrawnGlyph {
  const { unitsPerEm } = font.file.metrics;
  return {
    font,
    glyph,
    text,
    width: width ?? Math.round((font.file.widthOf(glyph) * 1000) / unitsPerEm),
    code: 0,
  };
}

/** Six letters that tell this set of glyphs from another of the same font (ISO 32000-1, 9.6.4). */
function subsetTag(glyphs: readonly number[]): string {
  let hash = 7;
  for (const glyph of glyphs) {
    hash = (hash * 31 + glyph) % 26 ** 6;
  }
  return Array.from({ length: 6 }, (_, position) =>
    String.fromCharCode(65 + (Math.floor(hash / 26 ** position) % 26)),
  ).join("");
}

function unicodeMap(codes: EmbeddedFont["codes"]): string {
  const rows = codes.slice(1).map(({ text }, position) => {
    return `<${hexOf(position + 1)}> <${utf16Hex(text)}>`;
  });
  const blocks: string[] = [];
  // The specification allows 100 rows in a block.
  for (let first = 0; first < rows.length; first += 100) {
    const block = rows.slice(first, first + 100);
    blocks.push(`${block.length} beginbfchar\n${block.join("\n")}\nendbfchar`);
  }
  return [
    "/CIDInit /ProcSet findresource begin",
    "12 dict begin",
    "begincmap",
    "/CIDSystemInfo << /Registry (Adobe) /Ordering (UCS) /Supplement 0 >> def",
    "/CMapName /Adobe-Identity-UCS def",
    "/CMapType 2 def",
    "1 begincodespacerange\n<0000> <ffff>\nendcodespacerange",
    ...blocks,
    "endcmap",
    "CMapName currentdict /CMap defineresource pop",
    "end",
    "end",
  ].join("\n");
}

async function writeFont(file: PdfFile, { source, file: font, codes }: EmbeddedFont) {
  const glyphs = [...new Set(codes.map(({ glyph }) => glyph))].filter((glyph) => glyph !== 0);
  const newGlyphs = new Map(glyphs.map((glyph, position) => [glyph, position + 1]));
  const glyphsByCode = new DataView(new ArrayBuffer(codes.length * 2));
  for (const [code, { glyph }] of codes.entries()) {
    glyphsByCode.setUint16(code * 2, newGlyphs.get(glyph) ?? 0);
  }
  const fontName = `${subsetTag(glyphs)}+${source.fontName}`;
  const [fontNumber, descendant, descriptor, program, codeGlyphs, unicode] = Array.from(
    { length: 6 },
    () => file.reserve(),
  ) as [number, number, number, number, number, number];
  const { unitsPerEm, ascent, descent, boundingBox } = font.metrics;
  const scaled = (value: number) => pdfNumber((value * 1000) / unitsPerEm);

  file.write(
    fontNumber,
    `<< /Type /Font /Subtype /Type0 /BaseFont /${fontName} /Encoding /Identity-H ` +
      `/DescendantFonts [${descendant} 0 R] /ToUnicode ${unicode} 0 R >>`,
  );
  file.write(
    descendant,
    `<< /Type /Font /Subtype /CIDFontType2 /BaseFont /${fontName} ` +
      `/CIDSystemInfo << /Registry (Adobe) /Ordering (Identity) /Supplement 0 >> ` +
      `/FontDescriptor ${descriptor} 0 R /CIDToGIDMap ${codeGlyphs} 0 R ` +
      `/W [0 [${codes.map(({ width }) => width).join(" ")}]] >>`,
  );
  file.write(
    descriptor,
    `<< /Type /FontDescriptor /FontName /${fontName} /Flags 4 /ItalicAngle 0 /StemV 80 ` +
      `/FontBBox [${boundingBox.map(scaled).join(" ")}] /Ascent ${scaled(ascent)} ` +
      `/Descent ${scaled(descent)} /CapHeight ${scaled(ascent)} /FontFile2 ${program} 0 R >>`,
  );
  const subset = font.subset(glyphs);
  await file.writeStream(program, subset, `/Length1 ${subset.length} `);
  await file.writeStream(codeGlyphs, new Uint8Array(glyphsByCode.buffer));
  await file.writeStream(unicode, unicodeMap(codes));
  return fontNumber;
}
