// Reads a TrueType font in a WOFF file: which glyph draws a character, how wide it is, and a font of
// only the glyphs a text uses, for the PDF (DC-05.3). Tables and fields have the names of the
// OpenType specification.
import { inflate } from "./deflate.ts";

type Bytes = Uint8Array<ArrayBuffer>;

export type FontMetrics = {
  unitsPerEm: number;
  ascent: number;
  descent: number;
  boundingBox: readonly [number, number, number, number];
};

export type FontFile = {
  metrics: FontMetrics;
  /** The glyph of a character; undefined when the font has none. */
  glyphOf: (codePoint: number) => number | undefined;
  /** In font units. */
  widthOf: (glyph: number) => number;
  /** A font of these glyphs, in this order after the glyph for a missing character. */
  subset: (glyphs: readonly number[]) => Bytes;
};

const viewOf = (bytes: Bytes) => new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);

async function readWoffTables(file: Bytes): Promise<Map<string, Bytes>> {
  const view = viewOf(file);
  if (file.length < 44 || view.getUint32(0) !== 0x774f4646) {
    throw new Error("The font is not a WOFF file");
  }
  const headerLength = 44;
  const entryLength = 20;
  const tables = await Promise.all(
    Array.from({ length: view.getUint16(12) }, async (_, position) => {
      const entry = headerLength + position * entryLength;
      const tag = String.fromCharCode(...file.subarray(entry, entry + 4));
      const start = view.getUint32(entry + 4);
      const storedLength = view.getUint32(entry + 8);
      const stored = file.subarray(start, start + storedLength);
      const isCompressed = storedLength < view.getUint32(entry + 12);
      return [tag, isCompressed ? await inflate(stored) : stored] as const;
    }),
  );
  return new Map(tables);
}

/** Characters to glyphs, from the table's Unicode subtables (formats 4 and 12). */
function readCharacterMap(table: Bytes): Map<number, number> {
  const view = viewOf(table);
  const glyphs = new Map<number, number>();
  const add = (codePoint: number, glyph: number) => {
    if (glyph !== 0) {
      glyphs.set(codePoint, glyph);
    }
  };
  for (let record = 4; record < 4 + view.getUint16(2) * 8; record += 8) {
    const start = view.getUint32(record + 4);
    const format = view.getUint16(start);
    if (format === 4) {
      const doubledSegmentCount = view.getUint16(start + 6);
      const lastCodes = start + 14;
      const firstCodes = lastCodes + doubledSegmentCount + 2;
      const deltas = firstCodes + doubledSegmentCount;
      const rangeOffsets = deltas + doubledSegmentCount;
      for (let segment = 0; segment < doubledSegmentCount; segment += 2) {
        const firstCode = view.getUint16(firstCodes + segment);
        const lastCode = view.getUint16(lastCodes + segment);
        const delta = view.getUint16(deltas + segment);
        const rangeOffset = view.getUint16(rangeOffsets + segment);
        for (let code = firstCode; code <= lastCode && code !== 0xffff; code += 1) {
          if (rangeOffset === 0) {
            add(code, (code + delta) & 0xffff);
          } else {
            const glyph = view.getUint16(
              rangeOffsets + segment + rangeOffset + (code - firstCode) * 2,
            );
            add(code, glyph === 0 ? 0 : (glyph + delta) & 0xffff);
          }
        }
      }
    } else if (format === 12) {
      const groupCount = view.getUint32(start + 12);
      for (let group = start + 16; group < start + 16 + groupCount * 12; group += 12) {
        const firstCode = view.getUint32(group);
        const lastCode = view.getUint32(group + 4);
        for (let code = firstCode; code <= lastCode; code += 1) {
          add(code, view.getUint32(group + 8) + code - firstCode);
        }
      }
    }
  }
  return glyphs;
}

/** Where a glyph made of others names each of them. */
function componentPositions(glyph: Bytes): number[] {
  const view = viewOf(glyph);
  if (glyph.length === 0 || view.getInt16(0) >= 0) {
    return [];
  }
  const positions: number[] = [];
  let position = 10;
  let hasMore = true;
  while (hasMore) {
    const flags = view.getUint16(position);
    positions.push(position + 2);
    position += (flags & 0x0001) === 0 ? 6 : 8;
    if ((flags & 0x0008) !== 0) {
      position += 2;
    } else if ((flags & 0x0040) !== 0) {
      position += 4;
    } else if ((flags & 0x0080) !== 0) {
      position += 8;
    }
    hasMore = (flags & 0x0020) !== 0;
  }
  return positions;
}

function checksumOf(bytes: Bytes): number {
  const view = viewOf(bytes);
  let sum = 0;
  for (let position = 0; position < bytes.length; position += 4) {
    sum = (sum + view.getUint32(position)) >>> 0;
  }
  return sum;
}

/** Puts the tables into one TrueType file. */
function writeFont(tables: readonly (readonly [string, Bytes])[]): Bytes {
  const paddedLength = (length: number) => Math.ceil(length / 4) * 4;
  const headerLength = 12 + tables.length * 16;
  const font = new Uint8Array(
    tables.reduce((length, [, table]) => length + paddedLength(table.length), headerLength),
  );
  const view = viewOf(font);
  const entrySelector = Math.floor(Math.log2(tables.length));
  const searchRange = 2 ** entrySelector * 16;
  view.setUint32(0, 0x00010000);
  view.setUint16(4, tables.length);
  view.setUint16(6, searchRange);
  view.setUint16(8, entrySelector);
  view.setUint16(10, tables.length * 16 - searchRange);
  let start = headerLength;
  let headStart = 0;
  for (const [position, [tag, table]] of tables.entries()) {
    const entry = 12 + position * 16;
    const end = start + paddedLength(table.length);
    font.set(table, start);
    font.set(new TextEncoder().encode(tag), entry);
    view.setUint32(entry + 4, checksumOf(font.subarray(start, end)));
    view.setUint32(entry + 8, start);
    view.setUint32(entry + 12, table.length);
    if (tag === "head") {
      headStart = start;
    }
    start = end;
  }
  view.setUint32(headStart + 8, (0xb1b0afba - checksumOf(font)) >>> 0);
  return font;
}

export async function readFontFile(file: Bytes): Promise<FontFile> {
  const tables = await readWoffTables(file);
  const tableOf = (tag: string): Bytes => {
    const table = tables.get(tag);
    if (table === undefined) {
      throw new Error(`The font has no ${tag} table`);
    }
    return table;
  };
  const head = viewOf(tableOf("head"));
  const horizontalHeader = viewOf(tableOf("hhea"));
  const horizontalMetrics = viewOf(tableOf("hmtx"));
  const locations = viewOf(tableOf("loca"));
  const outlines = tableOf("glyf");
  const glyphs = readCharacterMap(tableOf("cmap"));
  const metricCount = horizontalHeader.getUint16(34);
  const hasLongLocations = head.getInt16(50) === 1;

  const widthOf = (glyph: number) =>
    horizontalMetrics.getUint16(Math.min(glyph, metricCount - 1) * 4);
  const sideBearingOf = (glyph: number) =>
    horizontalMetrics.getInt16(
      glyph < metricCount ? glyph * 4 + 2 : metricCount * 4 + (glyph - metricCount) * 2,
    );
  const locationOf = (glyph: number) =>
    hasLongLocations ? locations.getUint32(glyph * 4) : locations.getUint16(glyph * 2) * 2;
  const outlineOf = (glyph: number) => outlines.slice(locationOf(glyph), locationOf(glyph + 1));

  function subset(wantedGlyphs: readonly number[]): Bytes {
    // The glyphs that others are made of come along, after those asked for.
    const kept = [0, ...wantedGlyphs];
    const newGlyphs = new Map(kept.map((glyph, position) => [glyph, position]));
    const keptOutlines: Bytes[] = [];
    // The list grows while it is walked.
    for (const glyph of kept) {
      const outline = outlineOf(glyph);
      const view = viewOf(outline);
      for (const position of componentPositions(outline)) {
        const component = view.getUint16(position);
        if (!newGlyphs.has(component)) {
          newGlyphs.set(component, kept.length);
          kept.push(component);
        }
        view.setUint16(position, newGlyphs.get(component)!);
      }
      keptOutlines.push(outline);
    }

    const newLocations = new Uint8Array((kept.length + 1) * 4);
    const newMetrics = new Uint8Array(kept.length * 4);
    let outlinesLength = 0;
    for (const [position, glyph] of kept.entries()) {
      viewOf(newMetrics).setUint16(position * 4, widthOf(glyph));
      viewOf(newMetrics).setInt16(position * 4 + 2, sideBearingOf(glyph));
      outlinesLength += Math.ceil(keptOutlines[position]!.length / 4) * 4;
      viewOf(newLocations).setUint32((position + 1) * 4, outlinesLength);
    }
    const newOutlines = new Uint8Array(outlinesLength);
    for (const [position, outline] of keptOutlines.entries()) {
      newOutlines.set(outline, viewOf(newLocations).getUint32(position * 4));
    }
    const newHead = tableOf("head").slice();
    viewOf(newHead).setUint32(8, 0);
    viewOf(newHead).setInt16(50, 1);
    const newHorizontalHeader = tableOf("hhea").slice();
    viewOf(newHorizontalHeader).setUint16(34, kept.length);
    const newProfile = tableOf("maxp").slice();
    viewOf(newProfile).setUint16(4, kept.length);

    // In the order of their tags, as the specification asks.
    const hinting = (tag: string) => {
      const table = tables.get(tag);
      return table === undefined ? [] : [[tag, table] as const];
    };
    return writeFont([
      ...hinting("cvt "),
      ...hinting("fpgm"),
      ["glyf", newOutlines],
      ["head", newHead],
      ["hhea", newHorizontalHeader],
      ["hmtx", newMetrics],
      ["loca", newLocations],
      ["maxp", newProfile],
      ...hinting("prep"),
    ]);
  }

  return {
    metrics: {
      unitsPerEm: head.getUint16(18),
      ascent: horizontalHeader.getInt16(4),
      descent: horizontalHeader.getInt16(6),
      boundingBox: [head.getInt16(36), head.getInt16(38), head.getInt16(40), head.getInt16(42)],
    },
    glyphOf: (codePoint) => glyphs.get(codePoint),
    widthOf,
    subset,
  };
}
