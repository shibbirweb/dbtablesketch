// The image renderer (EX-07, EX-08) on the design preview's two diagrams, read by the temporary
// TypeScript core in a real Web Worker. The SVG is read as text: unit tests run without a DOM.
import type { RenderData, TableRender } from "@dbtablesketch/core-protocol";
import { afterEach, describe, expect, test } from "vitest";

import blogFileText from "../../../../../tests/design-parity/fixtures/blog.dbts.json?raw";
import onlineShopFileText from "../../../../../tests/design-parity/fixtures/online-shop.dbts.json?raw";
import { startCoreWorker } from "#lib/core";
import { CoreSession } from "#lib/state/core-session.svelte.ts";

import { columnRowMiddles } from "../../canvas/canvas-geometry.ts";
import {
  diagramSvg,
  diagramSvgLayers,
  imageMargin,
  type DiagramSvgOptions,
} from "./diagram-svg.ts";
import { printColors, type ImageColors } from "./image-colors.ts";
import { escapeXml, monoFontStack, sansFontStack } from "./svg-text.ts";

const fixtures = [
  { name: "online shop", fileText: onlineShopFileText },
  { name: "blog", fileText: blogFileText },
];

/** A dark theme's colors, distinct from Print's, as `readImageColors` would read them. */
const darkColors: ImageColors = {
  ...printColors,
  background: "#16171a",
  card: "#242528",
  cardForeground: "#e8e8eb",
  border: "#3d3e44",
  mutedForeground: "#a2a3aa",
  lineMuted: "#a2a3aa",
  grid: "rgb(205 207 215 / 0.045)",
  gridStrong: "rgb(205 207 215 / 0.09)",
  gridDot: "rgb(205 207 215 / 0.22)",
};

const onlineDocs: DiagramSvgOptions = {
  style: "onlineDocs",
  background: "style",
  scale: 1,
  notation: "crows_foot",
  gridStyle: "lines",
  colors: darkColors,
};

const print: DiagramSvgOptions = { ...onlineDocs, style: "print" };

const sessions: CoreSession[] = [];

afterEach(() => {
  for (const session of sessions.splice(0)) {
    session.close();
  }
});

async function renderFixture(fileText: string): Promise<RenderData[]> {
  const session = new CoreSession(startCoreWorker());
  sessions.push(session);
  await session.start("test");
  await session.open(new TextEncoder().encode(fileText).buffer as ArrayBuffer);
  return session.renderScope("all");
}

function unescapeXml(text: string): string {
  return text
    .replaceAll("&lt;", "<")
    .replaceAll("&gt;", ">")
    .replaceAll("&quot;", '"')
    .replaceAll("&apos;", "'")
    .replaceAll("&amp;", "&");
}

/** Every `<text>` element's characters, joined across its `<tspan>` children. */
function textsOf(svg: string): string[] {
  return [...svg.matchAll(/<text\b[^>]*>([\s\S]*?)<\/text>/g)].map((match) =>
    [...`>${match[1]!}<`.matchAll(/>([^<]*)</g)].map((piece) => unescapeXml(piece[1]!)).join(""),
  );
}

/** Whether a drawn text is the name, or the name cut with an ellipsis as the card cuts it. */
function showsName(texts: Set<string>, name: string): boolean {
  return (
    texts.has(name) ||
    [...texts].some(
      (text) => text.endsWith("…") && text.length > 1 && name.startsWith(text.slice(0, -1)),
    )
  );
}

/** A relationship id as the SVG writes it, ready for a regular expression. */
function relationshipIdPattern(relationshipId: string): string {
  return escapeXml(relationshipId).replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function svgOf(render: RenderData[], options: DiagramSvgOptions): string {
  const drawn = diagramSvg(render, options);
  if (!drawn) {
    throw new Error("Nothing was drawn");
  }
  return drawn.svg;
}

function tablesOf(render: RenderData[]): TableRender[] {
  return render.filter((object): object is TableRender => object.kind === "table");
}

function viewBoxOf(svg: string) {
  const [left, top, width, height] = /viewBox="([^"]+)"/.exec(svg)![1]!.split(" ").map(Number);
  return { left: left!, top: top!, right: left! + width!, bottom: top! + height! };
}

describe.each(fixtures)("diagramSvg on the $name diagram", ({ fileText }) => {
  test("EX-08.1 every table and column name is SVG text", async () => {
    const render = await renderFixture(fileText);
    const svg = svgOf(render, onlineDocs);
    const texts = new Set(textsOf(svg));
    const tables = tablesOf(render);
    expect(tables.length).toBeGreaterThan(0);
    for (const table of tables) {
      expect(showsName(texts, table.name), table.name).toBe(true);
      for (const column of table.columns) {
        expect(showsName(texts, column.name), column.name).toBe(true);
      }
    }
    expect(svg).toContain(`.sans{font-family:${sansFontStack}}`);
    expect(svg).toContain(`.mono{font-family:${monoFontStack}}`);
    expect(svg).not.toMatch(/@font-face|<image\b|<path[^>]*data-text/);
  });

  test("EX-08.1 the background is transparent or white as asked", async () => {
    const render = await renderFixture(fileText);
    const transparent = svgOf(render, { ...onlineDocs, background: "transparent" });
    expect(transparent).not.toContain("data-background");
    const white = svgOf(render, { ...onlineDocs, background: "white" });
    expect(white).toMatch(/<rect [^>]*fill="#ffffff" data-background=""/);
    const printTransparent = svgOf(render, { ...print, background: "transparent" });
    expect(printTransparent).not.toContain("data-background");
  });

  test("EX-07.2 Print has a white background, no grid and no shadows", async () => {
    const render = await renderFixture(fileText);
    const svg = svgOf(render, print);
    expect(svg).toMatch(/<rect [^>]*fill="#ffffff" data-background=""/);
    expect(svg).not.toContain("data-grid");
    expect(svg).not.toContain("<pattern");
    expect(svg).not.toContain("<filter");
    expect(svg).not.toContain("filter=");
    // Print ignores the theme it is given.
    expect(svg).not.toContain(darkColors.card);
    expect(svg).toContain(`fill="${printColors.card}"`);
  });

  test("EX-07.2 Online docs draws the grid and the canvas colors", async () => {
    const render = await renderFixture(fileText);
    const lines = svgOf(render, onlineDocs);
    expect(lines).toMatch(
      new RegExp(`<rect [^>]*fill="${darkColors.background}" data-background=""`),
    );
    expect(lines).toContain('data-grid="lines"');
    expect(lines).toContain(`fill="${darkColors.grid}"`);
    expect(lines).toContain(`fill="${darkColors.card}"`);
    expect(lines).toContain('filter="url(#card-shadow)"');
    const dots = svgOf(render, { ...onlineDocs, gridStyle: "dots" });
    expect(dots).toContain('data-grid="dots"');
    expect(dots).toContain(`fill="${darkColors.gridDot}"`);
  });

  test("CV-02.2 Print has no grid", async () => {
    const render = await renderFixture(fileText);
    for (const gridStyle of ["lines", "dots"] as const) {
      expect(svgOf(render, { ...print, gridStyle })).not.toContain("data-grid");
    }
  });

  test("EX-07.4 the image has no watermark", async () => {
    const render = await renderFixture(fileText);
    const svg = svgOf(render, { ...onlineDocs, notation: "labels" });
    const diagramTexts = new Set<string>();
    const noteTexts: string[] = [];
    for (const object of render) {
      if (object.kind === "table") {
        diagramTexts.add(object.name);
        for (const column of object.columns) {
          diagramTexts.add(column.name);
          diagramTexts.add(column.type);
          diagramTexts.add(`${column.type}?`);
        }
      } else if (object.kind === "group") {
        diagramTexts.add(object.name);
      } else if (object.kind === "note") {
        noteTexts.push(object.content);
      }
    }
    const isFromDiagram = (drawnText: string) => {
      const text = drawnText.replace(/(.)\?$/, "$1");
      return (
        diagramTexts.has(drawnText) ||
        diagramTexts.has(text) ||
        /^\d+( cols?)?$/.test(text) ||
        ["1", "0..1", "1..*", "0..*", "AI", "=", "?"].includes(text) ||
        (text.endsWith("…") && text.length > 1) ||
        noteTexts.some((content) => content.includes(text))
      );
    };
    for (const text of textsOf(svg)) {
      expect(isFromDiagram(text), text).toBe(true);
    }
    expect(svg.toLowerCase()).not.toContain("dbtablesketch");
    expect(svg.toLowerCase()).not.toContain("watermark");
  });

  test("SN-05.1 the SVG draws every note of the diagram with its text", async () => {
    const render = await renderFixture(fileText);
    const notes = render.filter((object) => object.kind === "note");
    expect(notes.length).toBeGreaterThan(0);
    for (const options of [onlineDocs, print]) {
      const svg = svgOf(render, options);
      const texts = textsOf(svg);
      for (const note of notes) {
        expect(svg).toContain(`data-note="${escapeXml(note.id)}"`);
        const firstWord = note.content.split(/\s+/)[0]!;
        expect(
          texts.some((text) => text.startsWith(firstWord)),
          firstWord,
        ).toBe(true);
      }
    }
  });

  test("CV-04.3 the image has no minimap", async () => {
    const render = await renderFixture(fileText);
    const svg = svgOf(render, onlineDocs);
    expect(svg.toLowerCase()).not.toContain("minimap");
    // One drawing: no second, smaller copy of the diagram nested in it.
    expect(svg.match(/<svg\b/g)).toHaveLength(1);
    const tableCount = tablesOf(render).length;
    expect(svg.match(/<g data-table=/g)).toHaveLength(tableCount);
  });

  test("EX-07.5 the whole diagram is drawn, objects far apart included", async () => {
    const render = await renderFixture(fileText);
    const tables = tablesOf(render);
    const farTable: TableRender = {
      ...tables[0]!,
      id: "far_away_table",
      name: "far_away_table",
      x: 20000,
      y: 15000,
    };
    const drawn = diagramSvg([...render, farTable], { ...onlineDocs, scale: 1.25 })!;
    for (const object of [...render, farTable]) {
      if (object.kind !== "relationship") {
        expect(drawn.svg).toContain(`data-${object.kind}="${object.id}"`);
      }
    }
    const viewBox = viewBoxOf(drawn.svg);
    const objects = [...render, farTable].filter((object) => object.kind !== "relationship");
    for (const object of objects) {
      expect(object.x).toBeGreaterThanOrEqual(viewBox.left + imageMargin);
      expect(object.y).toBeGreaterThanOrEqual(viewBox.top + imageMargin);
      expect(object.x + object.w).toBeLessThanOrEqual(viewBox.right - imageMargin);
    }
    expect(drawn.width).toBe(Math.ceil((viewBox.right - viewBox.left) * 1.25));
    expect(drawn.height).toBe(Math.ceil((viewBox.bottom - viewBox.top) * 1.25));
    expect(drawn.svg).toContain(`width="${drawn.width}" height="${drawn.height}"`);
  });

  test("relationships end on their columns' rows", async () => {
    const render = await renderFixture(fileText);
    const tablesById = new Map(tablesOf(render).map((table) => [table.id, table]));
    const svg = svgOf(render, onlineDocs);
    const relationships = render.filter((object) => object.kind === "relationship");
    expect(relationships.length).toBeGreaterThan(0);
    const rowYOf = (end: { table_id: string; column_id: string }) => {
      const table = tablesById.get(end.table_id)!;
      const rowPosition = table.columns.findIndex((column) => column.id === end.column_id);
      return table.y + columnRowMiddles(table, false)[rowPosition]!;
    };
    for (const relationship of relationships) {
      const group = new RegExp(
        `<g data-relationship="${relationshipIdPattern(relationship.id)}"><path d="([^"]+)"`,
      ).exec(svg);
      expect(group, relationship.id).not.toBeNull();
      const numbers = group![1]!.match(/-?\d+(\.\d+)?/g)!.map(Number);
      const startY = numbers[1]!;
      const endY = numbers[numbers.length - 1]!;
      expect([startY, endY].sort()).toEqual(
        [rowYOf(relationship.from), rowYOf(relationship.to)].sort(),
      );
    }
  });
});

describe("diagramSvg scope", () => {
  test("draws only the objects of the scope", async () => {
    const render = await renderFixture(onlineShopFileText);
    const [first, second, outside] = tablesOf(render);
    const session = sessions[0]!;
    const scoped = await session.renderScope({ ids: [first!.id, second!.id] });
    const svg = svgOf(scoped, onlineDocs);
    expect(svg).toContain(`data-table="${first!.id}"`);
    expect(svg).toContain(`data-table="${second!.id}"`);
    expect(svg).not.toContain(`data-table="${outside!.id}"`);
    expect(svg).not.toContain("data-group=");
    expect(svg).not.toContain("data-note=");
    expect(textsOf(svg)).not.toContain(outside!.name);
  });

  test("returns null when the scope holds nothing to draw", () => {
    expect(diagramSvg([], onlineDocs)).toBeNull();
  });
});

describe("diagramSvgLayers", () => {
  /** What an SVG draws, without its own element and definitions. */
  const contentOf = (svg: string) => /<\/defs>(.*)<\/svg>$/s.exec(svg)![1]!;
  const frameOf = (svg: string) => svg.slice(0, svg.indexOf("</defs>"));

  test("SH-04.2 the layers together draw what the one image draws, in the same order", async () => {
    const render = await renderFixture(onlineShopFileText);
    const whole = diagramSvg(render, onlineDocs)!;
    const layerTextLength = 20_000;
    const layers = [...diagramSvgLayers(render, onlineDocs, layerTextLength)];
    expect(layers.length).toBeGreaterThan(3);
    expect(layers.map((layer) => contentOf(layer.svg)).join("")).toBe(contentOf(whole.svg));
    for (const layer of layers) {
      expect(layer).toMatchObject({ width: whole.width, height: whole.height });
      expect(frameOf(layer.svg)).toBe(frameOf(whole.svg));
    }
    // The page alone first, which is painted in bands.
    expect(contentOf(layers[0]!.svg)).toContain("data-grid");
    expect(contentOf(layers[0]!.svg)).not.toMatch(/data-(table|group|relationship)=/);
    for (const layer of layers.slice(1, -1)) {
      expect(contentOf(layer.svg).length).toBeGreaterThanOrEqual(layerTextLength);
    }
  });

  test("SH-04.2 nothing to draw gives no layer", () => {
    expect([...diagramSvgLayers([], onlineDocs, 1)]).toEqual([]);
  });
});
