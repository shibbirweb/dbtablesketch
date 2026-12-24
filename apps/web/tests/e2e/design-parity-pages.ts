// The two canvases of the pixel comparison (CV-19.3, CV-19.4; 11-ui-architecture.md, Design
// preview parity): the design preview on its own sample (`/d/online-shop`, `/d/blog`) and the
// real editor on the same sample's fixture (`tests/design-parity/fixtures/`). Both are set to the
// same zoom with the diagram at the same sub-pixel offset, so a diagram rectangle maps to the
// same pixels in both and can be screenshot from each and compared. Only anti-aliased edge
// pixels may differ (pixelmatch's anti-aliasing detection); no image is stored.
import { readFileSync, writeFileSync } from "node:fs";

import { expect, type Browser, type Page, type TestInfo } from "@playwright/test";
import pixelmatch from "pixelmatch";
import { PNG } from "pngjs";

import { basePath } from "../../playwright.config";
import { withOptimizedView } from "./canvas-diagrams";
import { withoutFileSystemAccess } from "./diagram-files";

export type SampleId = "online-shop" | "blog";
export type Point = { x: number; y: number };
export type DiagramRect = { x: number; y: number; width: number; height: number };

type FixtureTable = {
  id: string;
  group_id: string | null;
  columns: { id: string; unsigned: boolean; type: { name?: string; values?: string[] } }[];
};
type FixtureDiagram = {
  id: string;
  dialect: string;
  schema: {
    tables: FixtureTable[];
    groups: { id: string }[];
    notes: { id: string }[];
    relationships: { id: string; from: { table_id: string }; to: { table_id: string } }[];
  };
  layout: { tables: Record<string, { x: number; y: number; width: number; collapsed: boolean }> };
};

/** The fixture file's text and its diagram. */
export function readFixture(sampleId: SampleId): { text: string; diagram: FixtureDiagram } {
  const text = readFileSync(
    new URL(`../design-parity/fixtures/${sampleId}.dbts.json`, import.meta.url),
    "utf8",
  );
  return { text, diagram: JSON.parse(text) as FixtureDiagram };
}

/** A zoom the comparison runs at, and how the preview shows columns there. */
export type ComparisonLevel = {
  name: string;
  zoom: number;
  /** The preview's presses of `-` after Ctrl+0 (its zoom steps: 0.9, 0.75, 0.67, 0.5, 0.33, 0.25). */
  zoomOutPresses: number;
  /** The real keys level (below 50%) is compared with the preview's Keys only display (CV-22). */
  isKeysLevel: boolean;
  /**
   * The real name-only level (below 25%) is compared with the preview's Table names only display
   * (CV-22, PF-01.2, D3 of the large diagram plan).
   */
  isNameOnlyLevel?: boolean;
  /** Whether the accepted shared line end difference applies (see `acceptedLineEndPixels`). */
  acceptsSharedLineEndDifference?: boolean;
  /** Whether the accepted group difference applies (see `acceptedGroupPixels`). */
  acceptsGroupDifference: boolean;
};

export const comparisonLevels: ComparisonLevel[] = [
  { name: "100%", zoom: 1, zoomOutPresses: 0, isKeysLevel: false, acceptsGroupDifference: false },
  { name: "50%", zoom: 0.5, zoomOutPresses: 4, isKeysLevel: false, acceptsGroupDifference: true },
  { name: "25%", zoom: 0.25, zoomOutPresses: 6, isKeysLevel: true, acceptsGroupDifference: false },
];

/** A diagram rectangle where up to `pixelLimit` different pixels are accepted. */
export type AcceptedArea = DiagramRect & { pixelLimit: number };

/**
 * The accepted difference at the 50% level (owner approved, 2026-12-02; 11-ui-architecture.md,
 * Design preview parity): each corner of a group's dashed border, and the folder icon in its
 * header, may differ by this many pixels. The preview rasterizes its board in its scroller's
 * own layer, scaled when rasterized; Svelte Flow paints its viewport scaled into the page's
 * layer, and Chrome rounds those curves differently. Only pixels inside a corner's square or
 * the icon's box count as accepted; every other pixel must match.
 */
export const acceptedGroupPixels = 2;
/** The corner's square, in diagram units: the border's 12 px radius and its 2 px width. */
const groupCornerSize = 14;

/**
 * The accepted difference at the name-only level (D9 of the large diagram plan, assumed, for the
 * owner to confirm): where two or more lines end on the same table, they meet at its header's
 * side, and the overlapping 70% strokes may differ by this many pixels in a small square there.
 * The preview draws every line in one SVG, the real canvas each line in its own, and Chrome
 * rounds the blend of the overlapping strokes differently (a few units of each channel). Every
 * other pixel must match.
 */
export const acceptedLineEndPixels = 2;
/** The square at a header's side, in diagram units: 3 px each way at 10%. */
const lineEndReach = 30;

/**
 * A square on each side of the header of every table two or more lines end on, where the preview
 * draws it (the name-only level attaches every line to the header's sides).
 */
export async function acceptedSharedLineEndAreas(
  preview: CanvasSide,
  sampleId: SampleId,
): Promise<AcceptedArea[]> {
  const { diagram } = readFixture(sampleId);
  const lineEndCounts = new Map<string, number>();
  for (const relationship of diagram.schema.relationships) {
    for (const tableId of [relationship.from.table_id, relationship.to.table_id]) {
      lineEndCounts.set(tableId, (lineEndCounts.get(tableId) ?? 0) + 1);
    }
  }
  const areas: AcceptedArea[] = [];
  for (const [tableId, lineEndCount] of lineEndCounts) {
    if (lineEndCount < 2) {
      continue;
    }
    const table = await previewTableRect(preview, tableId);
    const headerMiddle = table.y + 17;
    for (const sideX of [table.x, table.x + table.width]) {
      areas.push({
        x: sideX - lineEndReach,
        y: headerMiddle - lineEndReach,
        width: lineEndReach * 2,
        height: lineEndReach * 2,
        pixelLimit: acceptedLineEndPixels,
      });
    }
  }
  return areas;
}

/** Every element the selector matches on a side, in diagram units. */
async function diagramRectsOf(side: CanvasSide, selector: string): Promise<DiagramRect[]> {
  const boxes = await side.page.locator(selector).evaluateAll((elements) =>
    elements.map((element) => {
      const rect = element.getBoundingClientRect();
      return { x: rect.left, y: rect.top, width: rect.width, height: rect.height };
    }),
  );
  return boxes.map((box) => ({
    x: (box.x - side.origin.x) / side.zoom,
    y: (box.y - side.origin.y) / side.zoom,
    width: box.width / side.zoom,
    height: box.height / side.zoom,
  }));
}

/**
 * The four corner squares of a rectangle, each reaching `inside` into it and `outside` past its
 * edges, with up to `pixelLimit` different pixels accepted in each.
 */
function cornerSquares(
  rect: DiagramRect,
  inside: number,
  outside: number,
  pixelLimit: number,
): AcceptedArea[] {
  const size = inside + outside;
  const left = rect.x - outside;
  const top = rect.y - outside;
  const right = rect.x + rect.width - inside;
  const bottom = rect.y + rect.height - inside;
  return [
    { x: left, y: top },
    { x: right, y: top },
    { x: left, y: bottom },
    { x: right, y: bottom },
  ].map((corner) => ({ ...corner, width: size, height: size, pixelLimit }));
}

/**
 * The four corner squares and the folder icon's box of every group region the preview draws,
 * in diagram units.
 */
export async function acceptedGroupAreas(preview: CanvasSide): Promise<AcceptedArea[]> {
  const regions = await diagramRectsOf(preview, "[data-group-region]");
  const icons = await diagramRectsOf(preview, "[data-group-region] svg.lucide-folder");
  return [
    ...regions.flatMap((region) => cornerSquares(region, groupCornerSize, 0, acceptedGroupPixels)),
    ...icons.map((icon) => ({ ...icon, pixelLimit: acceptedGroupPixels })),
  ];
}

/**
 * The accepted difference of the exported image (EX-07.2, D18 in
 * docs/plans/tasks/core-handoff/README.md, owner approved 2026-12-06): an SVG cannot copy how
 * the browser rasterizes a CSS border's rounded corners, a dashed ring and a diagonal stroke,
 * so each corner square of a table, group and note, each line-end mark's box (a crow's foot,
 * an optional end's circle) and each rounded bend of a line may differ by up to its count of
 * pixels, set just above the most part 8d measured in CI (7 per table corner, 10 per group
 * corner, 2 per note corner, 15 per crow's foot, 2 per circle, 7 where three or four lines
 * bend on top of each other). An area over its count still fails, and every other pixel must
 * match.
 */
const acceptedImagePixels = {
  tableCorner: 8,
  groupCorner: 12,
  noteCorner: 3,
  crowsFoot: 16,
  optionalCircle: 3,
  lineBend: 8,
};
/** How far each area reaches into its object (the radius and border) and past its edge. */
const tableCornerSize = 10;
const noteCornerSize = 8;
const areaOutside = 2;

/**
 * The box of every rounded bend of every line the preview draws, in diagram units: a route's
 * path rounds each corner with a quadratic curve (`L` to where the curve starts, then
 * `Q corner end`, route-geometry.ts), so a bend's box spans its start, corner and end.
 */
async function lineBendRects(preview: CanvasSide): Promise<DiagramRect[]> {
  const boxes = await preview.page.locator("path.relationship-line").evaluateAll((paths) =>
    paths.flatMap((path) => {
      const matrix = (path as SVGPathElement).getScreenCTM();
      if (!matrix) {
        return [];
      }
      const tokens = (path.getAttribute("d") ?? "").match(/[A-Za-z]|-?\d*\.?\d+(?:e-?\d+)?/g) ?? [];
      const bends: { x: number; y: number; width: number; height: number }[] = [];
      let current = { x: 0, y: 0 };
      let index = 0;
      const nextNumber = () => Number(tokens[index++]);
      while (index < tokens.length) {
        const command = tokens[index++];
        if (command === "M" || command === "L") {
          current = { x: nextNumber(), y: nextNumber() };
        } else if (command === "Q") {
          const corner = { x: nextNumber(), y: nextNumber() };
          const end = { x: nextNumber(), y: nextNumber() };
          const onScreen = [current, corner, end].map((point) =>
            new DOMPoint(point.x, point.y).matrixTransform(matrix),
          );
          const left = Math.min(...onScreen.map((point) => point.x));
          const top = Math.min(...onScreen.map((point) => point.y));
          bends.push({
            x: left,
            y: top,
            width: Math.max(...onScreen.map((point) => point.x)) - left,
            height: Math.max(...onScreen.map((point) => point.y)) - top,
          });
          current = end;
        }
      }
      return bends;
    }),
  );
  return boxes.map((box) => ({
    x: (box.x - preview.origin.x) / preview.zoom,
    y: (box.y - preview.origin.y) / preview.zoom,
    width: box.width / preview.zoom,
    height: box.height / preview.zoom,
  }));
}

/** A rectangle grown by `areaOutside` on every side, with up to `pixelLimit` pixels accepted. */
function grownArea(rect: DiagramRect, pixelLimit: number): AcceptedArea {
  return {
    x: rect.x - areaOutside,
    y: rect.y - areaOutside,
    width: rect.width + areaOutside * 2,
    height: rect.height + areaOutside * 2,
    pixelLimit,
  };
}

/**
 * Every table, group and note corner square, every line-end mark's box and every line bend box
 * the preview draws.
 */
export async function acceptedImageAreas(preview: CanvasSide): Promise<AcceptedArea[]> {
  const tables = await diagramRectsOf(preview, "[data-table-node]");
  const groups = await diagramRectsOf(preview, "[data-group-region]");
  const notes = await diagramRectsOf(preview, "[data-note-node]");
  const crowsFeet = await diagramRectsOf(preview, '[data-marker="many"]');
  const optionalCircles = await diagramRectsOf(preview, "[data-optional-mark]");
  const bends = await lineBendRects(preview);
  return [
    ...tables.flatMap((table) =>
      cornerSquares(table, tableCornerSize, areaOutside, acceptedImagePixels.tableCorner),
    ),
    ...groups.flatMap((group) =>
      cornerSquares(group, groupCornerSize, areaOutside, acceptedImagePixels.groupCorner),
    ),
    ...notes.flatMap((note) =>
      cornerSquares(note, noteCornerSize, areaOutside, acceptedImagePixels.noteCorner),
    ),
    ...crowsFeet.map((crowsFoot) => grownArea(crowsFoot, acceptedImagePixels.crowsFoot)),
    ...optionalCircles.map((circle) => grownArea(circle, acceptedImagePixels.optionalCircle)),
    ...bends.map((bend) => grownArea(bend, acceptedImagePixels.lineBend)),
  ];
}

/**
 * What the styles hide in both pages: the grid (compared by the whole-canvas audit, not per
 * object), the issue badge of a table only one page counts an issue on
 * (`badgesCountedByOnePageOnly`; every other badge is compared as each page draws it, EX-12.4),
 * the canvas toolbar and controls (compared in
 * design-parity-canvas-controls.spec.ts) and the real minimap (compared in its own test,
 * CV-04.1; the presentation bar, shown only while presenting, in its own, CV-20.1). Locked
 * tables (TB-14.1) and hand-shaped lines (RL-12) are drawn and compared on both.
 * Animations and transitions are off in both, and the text caret is hidden. Each table and note
 * (and at 100% each line's SVG) gets its own layer in both, so both rasterize it alike (a note
 * otherwise lands in a shared layer on one page and not the other, and on Linux its text then
 * gets LCD antialiasing on one side only): the same paths
 * and rounded corners otherwise round differently in Svelte Flow's transformed layer than in
 * the preview's scaled one. Zoomed out, a line's own layer rasterizes at the wrong scale, so
 * lines stay in their canvas's layer there. At the keys level the real canvas has no connection
 * dots (lines are drawn at the full level only), so the preview's, invisible until hovered, are
 * left out too: they widen a table's layer, and on Linux the shadow's last row then rounds
 * differently. Zoomed out, a dot that is fully transparent (its table not hovered or selected)
 * is left out on both pages: on Linux the preview's transparent dots change how the text of a
 * row with an attribute badge is rasterized (its type is drawn half a pixel softer), though
 * nothing of them shows. Shown dots, on a hovered or selected table, are always compared.
 * Zoomed out, a group's header gets a filter that changes no pixel on both pages: on Linux the
 * preview's zoomed layer draws text without LCD antialiasing while Svelte Flow's viewport draws
 * it with, and a filter draws the header's text without it on both (tables and notes get the
 * same by their own layers).
 * At 100% the preview's lines share one SVG layer, whose corner moves with its farthest line
 * (a hand-shaped line runs above the diagram's top), and that changed how far-off lines were
 * antialiased; a transparent outline keeps the layer's corner in the same place whatever the
 * lines are (the real canvas gives each line its own layer).
 */
/**
 * Tables whose issue badge only one page draws, so the comparisons hide it on both. The online
 * shop's products.category_id is not nullable while its line to categories is optional: the real
 * core warns about it (optional_mismatch, EX-12.1) and the design preview has no such rule.
 */
const badgesCountedByOnePageOnly: Record<SampleId, string[]> = {
  "online-shop": ["products"],
  blog: [],
};

function hiddenStyles(
  sampleId: SampleId,
  diagram: FixtureDiagram,
  side: "preview" | "real",
  zoom: number,
  isKeysLevel = false,
) {
  const hiddenBadges = badgesCountedByOnePageOnly[sampleId]
    .map((tableId) => `[data-issue-badge="${tableId}"] { display: none !important; }`)
    .join("\n");
  const common = `
    *, *::before, *::after { transition: none !important; animation: none !important; caret-color: transparent !important; }
    ${hiddenBadges}
    [data-table-node], [data-note-node] { will-change: transform; }
    ${zoom === 1 ? "svg:has(path) { will-change: transform; }" : ""}
    ${zoom < 1 ? "[data-group-header] { filter: opacity(1); }" : ""}
    ${zoom < 1 ? "[data-table-node]:not(:hover) :is([data-connection-handle], .svelte-flow__handle.column-dot).opacity-0 { display: none !important; }" : ""}
  `;
  if (side === "preview") {
    return `${common}
      .blueprint-grid { background-image: none !important; }
      section [role="toolbar"]:not([data-group-controls]):not([data-note-controls]):not([data-presentation-bar]), section .absolute.right-3.bottom-3 { visibility: hidden !important; }
      ${isKeysLevel ? "[data-connection-handle] { display: none !important; }" : ""}
      ${zoom === 1 ? "svg:has([data-relationship-hit]) { outline: 200px solid transparent; }" : ""}
    `;
  }
  return `${common}
    .blueprint-grid { background-image: none !important; }
    [data-testid="diagram-canvas"] ~ [role="toolbar"]:not([data-presentation-bar]), section [role="toolbar"]:not([data-group-controls]):not([data-note-controls]):not([data-presentation-bar]), [data-minimap] { visibility: hidden !important; }
  `;
}

/** One canvas, with where the diagram's origin is on screen and its zoom. */
export type CanvasSide = {
  page: Page;
  /** `image` is an exported SVG on a page of its own (EX-07.2, design-parity-image-export.spec.ts). */
  name: "preview" | "real" | "image";
  zoom: number;
  origin: Point;
  /** The canvas area on screen, to check a clip lies inside it. */
  canvasBox: DiagramRect;
};

/** The screen point of diagram point 0, 0, measured from a table's drawn position. */
async function measureOrigin(
  page: Page,
  tableSelector: string,
  tablePosition: Point,
  zoom: number,
): Promise<Point> {
  const box = await page
    .locator(tableSelector)
    .first()
    .evaluate((element) => {
      const rect = element.getBoundingClientRect();
      return { x: rect.left, y: rect.top };
    });
  return { x: box.x - tablePosition.x * zoom, y: box.y - tablePosition.y * zoom };
}

function fraction(value: number): number {
  return value - Math.floor(value);
}

/** The diagram's top left corner sits this far inside the canvas, in screen pixels. */
const diagramInset: Point = { x: 48, y: 72 };

function diagramTopLeft(diagram: FixtureDiagram): Point {
  const positions = Object.values(diagram.layout.tables);
  return {
    x: Math.min(...positions.map((position) => position.x)),
    y: Math.min(...positions.map((position) => position.y)),
  };
}

async function waitForFonts(page: Page): Promise<void> {
  await page.evaluate(async () => {
    await document.fonts.ready;
  });
}

/**
 * Closes the Issues panel, so the canvas reaches the window's right edge and no object of the
 * sample lies under a panel (each page lists its own issues there).
 */
export async function closeIssuesPanel(page: Page): Promise<void> {
  const toggle = page.getByRole("button", { name: "Toggle the right panel" });
  if ((await toggle.getAttribute("aria-pressed")) === "true") {
    await toggle.click();
    await expect(toggle).toHaveAttribute("aria-pressed", "false");
  }
}

/**
 * Repaints every diagram object without changing how it looks, so each is rasterized at the
 * zoom it is compared at. The preview reaches a level by zooming out from 100%, and the layer
 * the comparison gives each table keeps the scale it was drawn at, so on Linux its text stayed
 * hinted for 100% until something repainted it (the real canvas opens at the level). Done on
 * both pages alike.
 */
async function repaintDiagram(page: Page): Promise<void> {
  // Once the comparison's layers exist, then a repaint, then time for it to be rasterized.
  await page.waitForTimeout(300);
  await page.addStyleTag({
    content:
      "[data-table-node], [data-table-node] *, [data-group-region], [data-group-region] *, [data-note-node], [data-note-node] * { outline: 0 solid transparent; }",
  });
  await page.waitForTimeout(300);
}

/** Two animation frames, so styles and the canvas have caught up. */
async function nextFrames(page: Page): Promise<void> {
  await page.evaluate(
    () =>
      new Promise<void>((resolve) =>
        requestAnimationFrame(() => requestAnimationFrame(() => resolve())),
      ),
  );
}

/** Opens the design preview on its sample at a level, the diagram's top left at the inset. */
export async function openPreview(
  page: Page,
  sampleId: SampleId,
  level: ComparisonLevel,
): Promise<CanvasSide> {
  const { diagram } = readFixture(sampleId);
  await page.goto(`${basePath}/d/${sampleId}`);
  await expect(page.locator("[data-table-node]")).toHaveCount(diagram.schema.tables.length);
  await closeIssuesPanel(page);
  if (level.isKeysLevel || level.isNameOnlyLevel) {
    await page.getByRole("button", { name: "More canvas options" }).click();
    await page
      .getByRole("menuitemradio", { name: level.isKeysLevel ? "Keys only" : "Table names only" })
      .click();
    await page.keyboard.press("Escape");
  }
  await page.locator("body").click({ position: { x: 1, y: 1 } });
  await page.keyboard.press("ControlOrMeta+0");
  for (let press = 0; press < level.zoomOutPresses; press++) {
    await page.keyboard.press("-");
  }
  await page.waitForTimeout(600);
  const scroller = page.locator(".blueprint-grid");
  const canvasBox = (await scroller.boundingBox())!;
  const firstTable = diagram.schema.tables[0]!;
  const firstPosition = diagram.layout.tables[firstTable.id]!;
  const selector = `[data-table-node="${firstTable.id}"]`;
  const origin = await measureOrigin(page, selector, firstPosition, level.zoom);
  const topLeft = diagramTopLeft(diagram);
  const wanted = {
    x: canvasBox.x + diagramInset.x - topLeft.x * level.zoom,
    y: canvasBox.y + diagramInset.y - topLeft.y * level.zoom,
  };
  await scroller.evaluate(
    (element, shift) => {
      element.scrollLeft += shift.x;
      element.scrollTop += shift.y;
    },
    { x: Math.round(origin.x - wanted.x), y: Math.round(origin.y - wanted.y) },
  );
  await waitForFonts(page);
  await nextFrames(page);
  await page.addStyleTag({
    content: hiddenStyles(
      sampleId,
      diagram,
      "preview",
      level.zoom,
      level.isKeysLevel || level.isNameOnlyLevel,
    ),
  });
  await nextFrames(page);
  await repaintDiagram(page);
  await page.mouse.move(0, 0);
  await nextFrames(page);
  return {
    page,
    name: "preview",
    zoom: level.zoom,
    origin: await measureOrigin(page, selector, firstPosition, level.zoom),
    canvasBox: { x: canvasBox.x, y: canvasBox.y, width: canvasBox.width, height: canvasBox.height },
  };
}

export async function openFixtureFile(page: Page, sampleId: SampleId): Promise<void> {
  const { text, diagram } = readFixture(sampleId);
  await page.goto(`${basePath}/`);
  const chooser = page.waitForEvent("filechooser");
  await page.getByRole("button", { name: "Open file" }).click();
  await (
    await chooser
  ).setFiles({
    name: `${sampleId}.dbts.json`,
    mimeType: "application/json",
    buffer: Buffer.from(text),
  });
  await expect(page).toHaveURL(new RegExp(`${basePath}/d/${diagram.id}$`));
  await expect(page.locator(".svelte-flow__node[data-id]").first()).toBeVisible();
  await expect(page.getByTestId("drawing-progress")).toHaveCount(0);
}

/**
 * Opens the real editor on the sample's fixture with the view the preview has: the same zoom,
 * and the diagram's origin at the same fraction of a pixel, so every rectangle maps to the
 * same pixels. The view is the one saved for the diagram, so the file is opened twice: once to
 * measure where the canvas is, once with the view set.
 */
export async function openRealEditor(
  page: Page,
  sampleId: SampleId,
  level: ComparisonLevel,
  preview: CanvasSide,
): Promise<CanvasSide> {
  const { diagram } = readFixture(sampleId);
  // The real keys and name-only levels are Optimized view's (CV-25.3); without it every zoom
  // draws every row.
  if (level.isKeysLevel || level.isNameOnlyLevel) {
    await withOptimizedView(page);
  }
  await withoutFileSystemAccess(page);
  await openFixtureFile(page, sampleId);
  await closeIssuesPanel(page);
  await page.waitForTimeout(300);
  const canvasBox = (await page.getByTestId("diagram-canvas").boundingBox())!;
  // The diagram at the same place on screen as in the preview, so both rasterize alike.
  const wantedOrigin = preview.origin;
  const savedView = {
    x: wantedOrigin.x - canvasBox.x,
    y: wantedOrigin.y - canvasBox.y,
    zoom: level.zoom,
  };
  await page.waitForTimeout(400);
  await page.evaluate(
    ({ diagramId, view }) =>
      localStorage.setItem(`dbtablesketch.viewport.${diagramId}`, JSON.stringify(view)),
    { diagramId: diagram.id, view: savedView },
  );
  await openFixtureFile(page, sampleId);
  await page.waitForTimeout(400);
  await waitForFonts(page);
  await page.addStyleTag({ content: hiddenStyles(sampleId, diagram, "real", level.zoom) });
  await nextFrames(page);
  await repaintDiagram(page);
  await page.mouse.move(0, 0);
  await nextFrames(page);
  const firstTable = diagram.schema.tables[0]!;
  const origin = await measureOrigin(
    page,
    `.svelte-flow__node[data-id="${firstTable.id}"] [data-table-node]`,
    diagram.layout.tables[firstTable.id]!,
    level.zoom,
  );
  return { page, name: "real", zoom: level.zoom, origin, canvasBox };
}

/**
 * The side measured again after its view changed by itself (presenting fits the diagram to the
 * view, CV-20.1): where the diagram's origin is now, the zoom, read from the scale of the first
 * table's ancestors (the preview's board, the real canvas's viewport), and the canvas area.
 */
export async function remeasureSide(side: CanvasSide, sampleId: SampleId): Promise<CanvasSide> {
  const { diagram } = readFixture(sampleId);
  const firstTable = diagram.schema.tables[0]!;
  const tableSelector =
    side.name === "preview"
      ? `[data-table-node="${firstTable.id}"]`
      : `.svelte-flow__node[data-id="${firstTable.id}"] [data-table-node]`;
  const zoom = await side.page
    .locator(tableSelector)
    .first()
    .evaluate((element) => {
      let scale = 1;
      for (let ancestor = element.parentElement; ancestor; ancestor = ancestor.parentElement) {
        const transform = getComputedStyle(ancestor).transform;
        if (transform && transform !== "none") {
          scale *= new DOMMatrixReadOnly(transform).a;
        }
      }
      return scale;
    });
  const canvasSelector =
    side.name === "preview" ? ".blueprint-grid" : '[data-testid="diagram-canvas"]';
  const canvasBox = (await side.page.locator(canvasSelector).boundingBox())!;
  const origin = await measureOrigin(
    side.page,
    tableSelector,
    diagram.layout.tables[firstTable.id]!,
    zoom,
  );
  return {
    ...side,
    zoom,
    origin,
    canvasBox: { x: canvasBox.x, y: canvasBox.y, width: canvasBox.width, height: canvasBox.height },
  };
}

/**
 * Screenshots an element on each side (the relationship popup, which each canvas places by its
 * own rules) and counts the pixels that differ, as `compareRect` does; elements of different
 * sizes differ in every pixel.
 */
export async function compareElements(
  testInfo: TestInfo,
  preview: Pick<CanvasSide, "page">,
  real: Pick<CanvasSide, "page">,
  label: string,
  previewSelector: string,
  realSelector: string,
): Promise<Comparison> {
  const [previewBox, realBox] = await Promise.all([
    preview.page.locator(previewSelector).boundingBox(),
    real.page.locator(realSelector).boundingBox(),
  ]);
  expect(previewBox, `${label} is on the preview`).not.toBeNull();
  expect(realBox, `${label} is on the real canvas`).not.toBeNull();
  if (
    Math.round(previewBox!.width) !== Math.round(realBox!.width) ||
    Math.round(previewBox!.height) !== Math.round(realBox!.height)
  ) {
    return {
      label: `${label} (preview ${previewBox!.width} by ${previewBox!.height}, real ${realBox!.width} by ${realBox!.height})`,
      differentPixels: Math.round(previewBox!.width * previewBox!.height),
      width: Math.round(previewBox!.width),
      height: Math.round(previewBox!.height),
    };
  }
  const toClip = (box: { x: number; y: number }) => ({
    x: box.x,
    y: box.y,
    width: Math.round(previewBox!.width),
    height: Math.round(previewBox!.height),
  });
  const [previewImage, realImage] = await Promise.all([
    preview.page.screenshot({ clip: toClip(previewBox!), animations: "disabled", caret: "hide" }),
    real.page.screenshot({ clip: toClip(realBox!), animations: "disabled", caret: "hide" }),
  ]);
  return compareImages(testInfo, label, previewImage, realImage);
}

/** The clip on one side for a diagram rectangle, grown by `margin` screen pixels. */
function clipFor(side: CanvasSide, rect: DiagramRect, margin: number, size?: DiagramRect) {
  const left = Math.floor(side.origin.x + rect.x * side.zoom - margin);
  const top = Math.floor(side.origin.y + rect.y * side.zoom - margin);
  return {
    x: left,
    y: top,
    width: size?.width ?? Math.ceil(rect.width * side.zoom + margin * 2) + 1,
    height: size?.height ?? Math.ceil(rect.height * side.zoom + margin * 2) + 1,
  };
}

/** The table's rectangle in diagram units, as the preview draws it. */
export async function previewTableRect(preview: CanvasSide, tableId: string): Promise<DiagramRect> {
  return diagramRectOf(preview, `[data-table-node="${tableId}"]`);
}

/** The rectangle of an element on a side, in diagram units. */
export async function diagramRectOf(side: CanvasSide, selector: string): Promise<DiagramRect> {
  // The element's own rectangle, also for a straight line, which has no height.
  const box = await side.page
    .locator(selector)
    .first()
    .evaluate((element) => {
      const rect = element.getBoundingClientRect();
      return { x: rect.left, y: rect.top, width: rect.width, height: rect.height };
    });
  return {
    x: (box.x - side.origin.x) / side.zoom,
    y: (box.y - side.origin.y) / side.zoom,
    width: box.width / side.zoom,
    height: box.height / side.zoom,
  };
}

/** A diagram point on a side's screen. */
export function screenPoint(side: CanvasSide, point: Point): Point {
  return { x: side.origin.x + point.x * side.zoom, y: side.origin.y + point.y * side.zoom };
}

/**
 * pixelmatch's color threshold: two pixels within about 5 of 255 levels of brightness count as
 * the same. Shadows and blends round differently by 1 to 3 levels inside Svelte Flow's
 * transformed layer than in the preview's scaled layer; nothing a person can see. Every other
 * pixel that differs must be an anti-aliased edge (`includeAA: false`).
 */
const colorTolerance = 0.02;

/** The colors pixelmatch paints anti-aliased and different pixels with in the difference. */
const antiAliasedMark: [number, number, number] = [255, 255, 0];
const differentMark: [number, number, number] = [255, 0, 0];
/** Different pixels taken out as an accepted difference are repainted with this color. */
const acceptedMark: [number, number, number] = [0, 0, 255];
/** At most this many different pixels per object may be curve edges the detector missed. */
const missedCurveEdgeLimit = 4;

function isMarked(image: PNG, x: number, y: number, mark: [number, number, number]): boolean {
  if (x < 0 || y < 0 || x >= image.width || y >= image.height) {
    return false;
  }
  const index = (y * image.width + x) * 4;
  return mark.every((channel, offset) => image.data[index + offset] === channel);
}

/**
 * pixelmatch's detector misses a few anti-aliased pixels on curves (a rounded corner of a line
 * or a header). A handful of different pixels, each right next to a detected anti-aliased one,
 * is such an edge; a shifted line or a wrong color differs in hundreds of pixels.
 */
function isOnlyCurveEdges(difference: PNG, differentPixels: number): boolean {
  if (differentPixels === 0 || differentPixels > missedCurveEdgeLimit) {
    return differentPixels === 0;
  }
  for (let y = 0; y < difference.height; y++) {
    for (let x = 0; x < difference.width; x++) {
      if (!isMarked(difference, x, y, differentMark)) {
        continue;
      }
      let isNextToEdge = false;
      for (let offsetY = -1; offsetY <= 1; offsetY++) {
        for (let offsetX = -1; offsetX <= 1; offsetX++) {
          isNextToEdge ||= isMarked(difference, x + offsetX, y + offsetY, antiAliasedMark);
        }
      }
      if (!isNextToEdge) {
        return false;
      }
    }
  }
  return true;
}

export type Comparison = { label: string; differentPixels: number; width: number; height: number };

/**
 * Screenshots the same diagram rectangle on both sides and counts the pixels that differ and are
 * not anti-aliased edges. Both images and the difference are attached to the test when any do.
 */
export async function compareRect(
  testInfo: TestInfo,
  preview: CanvasSide,
  real: CanvasSide,
  label: string,
  rect: DiagramRect,
  margin = 12,
  acceptedAreas: AcceptedArea[] = [],
): Promise<Comparison> {
  expect(
    Math.abs(fraction(preview.origin.x) - fraction(real.origin.x)) < 0.02 &&
      Math.abs(fraction(preview.origin.y) - fraction(real.origin.y)) < 0.02,
    `both canvases put the diagram at the same fraction of a pixel (preview ${JSON.stringify(preview.origin)}, real ${JSON.stringify(real.origin)})`,
  ).toBe(true);
  const previewClip = clipFor(preview, rect, margin);
  const realClip = clipFor(real, rect, margin, previewClip);
  const [previewImage, realImage] = await Promise.all([
    preview.page.screenshot({ clip: previewClip, animations: "disabled", caret: "hide" }),
    real.page.screenshot({ clip: realClip, animations: "disabled", caret: "hide" }),
  ]);
  // The accepted areas in the clip's pixels.
  const acceptedPixelAreas = acceptedAreas.map((area) => ({
    left: Math.floor(preview.origin.x + area.x * preview.zoom) - previewClip.x,
    top: Math.floor(preview.origin.y + area.y * preview.zoom) - previewClip.y,
    right: Math.ceil(preview.origin.x + (area.x + area.width) * preview.zoom) - previewClip.x,
    bottom: Math.ceil(preview.origin.y + (area.y + area.height) * preview.zoom) - previewClip.y,
    pixelLimit: area.pixelLimit,
  }));
  return compareImages(testInfo, label, previewImage, realImage, acceptedPixelAreas);
}

type PixelArea = { left: number; top: number; right: number; bottom: number; pixelLimit: number };

/**
 * Takes the different pixels inside the accepted areas out of the difference, at most each
 * area's `pixelLimit` (more there still fails), and returns how many it took.
 */
function acceptPixels(difference: PNG, areas: PixelArea[]): number {
  let accepted = 0;
  for (const area of areas) {
    const inArea: number[] = [];
    for (let y = Math.max(0, area.top); y < Math.min(difference.height, area.bottom); y++) {
      for (let x = Math.max(0, area.left); x < Math.min(difference.width, area.right); x++) {
        if (isMarked(difference, x, y, differentMark)) {
          inArea.push((y * difference.width + x) * 4);
        }
      }
    }
    if (inArea.length === 0 || inArea.length > area.pixelLimit) {
      continue;
    }
    for (const index of inArea) {
      difference.data.set(acceptedMark, index);
    }
    accepted += inArea.length;
  }
  return accepted;
}

/** Counts the pixels of two same-size images that differ and are not anti-aliased edges. */
async function compareImages(
  testInfo: TestInfo,
  label: string,
  previewImage: Buffer,
  realImage: Buffer,
  acceptedAreas: PixelArea[] = [],
): Promise<Comparison> {
  const previewPng = PNG.sync.read(previewImage);
  const realPng = PNG.sync.read(realImage);
  const { width, height } = previewPng;
  const difference = new PNG({ width, height });
  const differentPixels =
    pixelmatch(previewPng.data, realPng.data, difference.data, width, height, {
      threshold: colorTolerance,
      includeAA: false,
      aaColor: antiAliasedMark,
      diffColor: differentMark,
    }) - acceptPixels(difference, acceptedAreas);
  if (
    process.env.DESIGN_PARITY_SAVE_ALL === "1" ||
    (differentPixels > 0 && !isOnlyCurveEdges(difference, differentPixels))
  ) {
    const name = label.replaceAll(/[^a-z0-9]+/gi, "-");
    const images = {
      preview: previewImage,
      real: realImage,
      difference: PNG.sync.write(difference),
    };
    for (const [kind, image] of Object.entries(images)) {
      const path = testInfo.outputPath(`${name}-${kind}.png`);
      writeFileSync(path, image);
      await testInfo.attach(`${name}-${kind}.png`, { path, contentType: "image/png" });
    }
  }
  return {
    label,
    differentPixels: isOnlyCurveEdges(difference, differentPixels) ? 0 : differentPixels,
    width,
    height,
  };
}

export const themes = ["light", "dark"] as const;
export type Theme = (typeof themes)[number];

// Both pages of the pixel comparison, set in every parity spec with
// `test.use(parityPageOptions)`: a window large enough for either sample at 100%, at one device
// pixel per CSS pixel, so both canvases rasterize the same way on every machine. Text is drawn in
// grayscale, as on macOS: Chromium on Linux picks LCD (colored) antialiasing per compositing
// layer, and keeps it on a table card the preview resizes in place (Table names only) while the
// real canvas mounts a new node for it, drawn in grayscale; the same text then differs in every
// glyph pixel. Without LCD text Chromium also prefers to give boxes their own layer, and the
// preview's scrolling board got one (it overlaps the table cards' layers) while the real canvas
// still draws its groups on the page's layer. Chromium's software rasterizer on x86 then drew one
// point of a group's dashed corner a few levels apart on the two layers (dark theme), so the
// second flag keeps the layers Chromium makes when LCD text is on: both canvases draw their
// groups on the page's layer, as before the first flag.
export const parityPageOptions = {
  viewport: { width: 3000, height: 1800 },
  deviceScaleFactor: 1,
  launchOptions: { args: ["--disable-lcd-text", "--disable-prefer-compositing-to-lcd-text"] },
};

/** Opens the preview and the real editor on the same sample, in a theme, at a level. */
export async function openBoth(
  browser: Browser,
  sampleId: SampleId,
  theme: Theme,
  level: ComparisonLevel,
): Promise<{ preview: CanvasSide; real: CanvasSide; close: () => Promise<void> }> {
  const contextOptions = {
    viewport: { width: 3000, height: 1800 },
    deviceScaleFactor: 1,
    colorScheme: theme,
    reducedMotion: "reduce" as const,
  };
  const previewContext = await browser.newContext(contextOptions);
  const realContext = await browser.newContext(contextOptions);
  const preview = await openPreview(await previewContext.newPage(), sampleId, level);
  const real = await openRealEditor(await realContext.newPage(), sampleId, level, preview);
  return {
    preview,
    real,
    close: async () => {
      await previewContext.close();
      await realContext.close();
    },
  };
}

export function expectNoDifferences(comparisons: Comparison[]): void {
  const different = comparisons.filter((comparison) => comparison.differentPixels > 0);
  expect(
    different.map(
      (comparison) =>
        `${comparison.label}: ${comparison.differentPixels} of ${comparison.width * comparison.height} pixels`,
    ),
    "objects that differ from the design preview (images attached to the test)",
  ).toEqual([]);
}

/**
 * The rectangle cut so that, grown by `margin` screen pixels, it stays on the preview's canvas.
 * The exported image's page has no toolbar or panels, so a line that runs above the canvas
 * (a hand-shaped one) is compared only where the preview shows the canvas.
 */
function rectOnCanvas(preview: CanvasSide, rect: DiagramRect, margin: number): DiagramRect {
  const box = preview.canvasBox;
  const toDiagramX = (screenX: number) => (screenX - preview.origin.x) / preview.zoom;
  const toDiagramY = (screenY: number) => (screenY - preview.origin.y) / preview.zoom;
  const inset = (margin + 1) / preview.zoom;
  const left = Math.max(rect.x, toDiagramX(box.x) + inset);
  const top = Math.max(rect.y, toDiagramY(box.y) + inset);
  const right = Math.min(rect.x + rect.width, toDiagramX(box.x + box.width) - inset);
  const bottom = Math.min(rect.y + rect.height, toDiagramY(box.y + box.height) - inset);
  return { x: left, y: top, width: Math.max(0, right - left), height: Math.max(0, bottom - top) };
}

/** The two preview samples every pixel comparison runs on. */
export const paritySamples: { id: SampleId; name: string }[] = [
  { id: "online-shop", name: "online shop" },
  { id: "blog", name: "Blog" },
];

/**
 * Each group, note, table and line at a level. At the 50% level the groups' accepted
 * difference (border corners and folder icon) applies (`acceptedGroupPixels`), in every object
 * whose picture takes in a corner; against the exported image, the image's (corner squares and
 * crow's feet and line bends, `acceptedImageAreas`).
 */
export async function compareEveryObject(
  testInfo: TestInfo,
  preview: CanvasSide,
  compared: CanvasSide,
  sampleId: SampleId,
  level: ComparisonLevel,
): Promise<Comparison[]> {
  const { diagram } = readFixture(sampleId);
  const comparisons: Comparison[] = [];
  const acceptedAreas =
    compared.name === "image"
      ? await acceptedImageAreas(preview)
      : level.acceptsGroupDifference
        ? await acceptedGroupAreas(preview)
        : level.acceptsSharedLineEndDifference
          ? await acceptedSharedLineEndAreas(preview, sampleId)
          : [];
  // The image's page shows nothing but the diagram, so only the preview's canvas is compared.
  const compare = (label: string, rect: DiagramRect, margin: number) =>
    compareRect(
      testInfo,
      preview,
      compared,
      label,
      compared.name === "image" ? rectOnCanvas(preview, rect, margin) : rect,
      margin,
      acceptedAreas,
    );
  // Every group region and note (CV-19.3), as the shared components draw them.
  for (const group of diagram.schema.groups) {
    // The preview's own id: the fixture renames a group that shares a table's id.
    const previewGroupId = group.id.replace(/-group$/, "");
    const rect = await diagramRectOf(preview, `[data-group-region="${previewGroupId}"]`);
    comparisons.push(await compare(`group ${group.id}`, rect, 12));
  }
  for (const note of diagram.schema.notes) {
    const rect = await diagramRectOf(preview, `[data-note-node="${note.id}"]`);
    comparisons.push(await compare(`note ${note.id}`, rect, 12));
  }
  for (const table of diagram.schema.tables) {
    const rect = await previewTableRect(preview, table.id);
    comparisons.push(await compare(`table ${table.id}`, rect, 12));
  }
  for (const relationship of diagram.schema.relationships) {
    const hitPath = `[data-relationship-hit="${relationship.id}"]`;
    const rect = await diagramRectOf(preview, hitPath);
    comparisons.push(await compare(`line ${relationship.id}`, rect, 4));
  }
  return comparisons;
}

/**
 * Turns the comparison's style off or back on: it hides the canvas controls, so it is off while
 * the canvas `...` menu is used.
 */
export function setComparisonStyleOff(side: CanvasSide, isOff: boolean) {
  return side.page.evaluate((turnOff) => {
    for (const style of document.querySelectorAll("style")) {
      if (style.textContent?.includes("visibility: hidden !important")) {
        style.disabled = turnOff;
      }
    }
  }, isOff);
}

/** A point on a line, as a share of its length, in diagram units (from the preview's path). */
export async function pointOnLine(preview: CanvasSide, relationshipId: string, share: number) {
  return preview.page
    .locator(`[data-relationship-hit="${relationshipId}"]`)
    .evaluate((element, wantedShare) => {
      const path = element as SVGPathElement;
      const point = path.getPointAtLength(path.getTotalLength() * wantedShare);
      return { x: point.x, y: point.y };
    }, share);
}

/** A point on a table's header, on either canvas, in screen pixels. */
export async function headerPoint(side: CanvasSide, tableId: string) {
  const rect = await diagramRectOf(
    side,
    side.name === "preview"
      ? `[data-table-node="${tableId}"]`
      : `.svelte-flow__node[data-id="${tableId}"] [data-table-node]`,
  );
  return screenPoint(side, { x: rect.x + rect.width / 2, y: rect.y + 17 });
}
