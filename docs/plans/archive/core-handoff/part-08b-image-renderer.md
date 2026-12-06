# Part 8b: Image renderer

## Goal

Our own SVG renderer draws what the core's `render.get` returns for the export scope at the `full` detail level, with the same geometry, colors and notation as the canvas: tables with their columns, keys and types, lines with their notation and labels, groups and notes; style Online docs (the canvas look) or Print (white background, no grid, no shadows); a transparent or white background; text kept as text in the canvas's system fonts (D17); no watermark and no minimap (EX-08.1, EX-07.2, EX-07.4, CV-02.2, CV-04.3's image part). No UI yet: part 8c wires it into the export dialog.

## Read first

- `README.md` (D14, D17), and Handoff from part 8.
- `docs/plans/acceptance/03-import-export.md` lines 82 to 96 (EX-07, EX-08).
- `docs/plans/11-ui-architecture.md` section Image export.
- The files the Code section names.

## Known facts

- `render.get` takes `{ scope: "all" | { ids }, detail }` and returns `RenderData[]` for groups, tables, notes and the relationships between them, with no culling (`packages/core-protocol/src/requests.ts:117`, `apps/web/src/lib/core/ts-core/requests/viewing-requests.ts:139`), checked 2026-12-06. `CoreSession` has no method for it yet.
- The export formats registry already lists WebP, PNG, JPG and SVG with their option kinds (`features/import-export/export-formats.ts:66` to `:93`).
- The canvas draws tables, lines, groups and notes from the components in `apps/web/src/lib/features/canvas-ui/`; the renderer copies their geometry and tokens, it never draws the DOM.

## Code

- Approach: a pure function turns `render.get` data (the scope at `full`) into one SVG string. It draws in diagram units, then scales: the SVG's `viewBox` is the scope's bounds plus a 40 unit margin (as `preview-export.ts` `imageMargin`), its `width` and `height` are those times the scale. It reuses the canvas's own geometry so nothing is measured twice: header and row sizes from `canvas-ui/table-geometry.ts`, row middles from `canvas/canvas-geometry.ts` `columnRowMiddles` (`:42`), line routes from `canvas/relationship-route.ts` `relationshipRoute` (`:193`) and `manualRelationshipRoute` (`:273`) with `manualRouteOf` (`:250`), line ends from `canvas-ui/relationship-ends.ts` (`relationshipEnds`, `crowsFootPath`, `oneMarkPath`, `optionalMarkCenter`, `labelPosition`, `endLabel`), table colors from `canvas/table-colors.ts`, note colors and sizes from `canvas-ui/note-styles.ts`. Colors come from the page's design tokens (read once, before rendering), so Online docs matches the theme the canvas shows; Print uses fixed light colors. Fonts: the canvas's own system font stacks, no embedded font (D17).
- Files (all new, in `apps/web/src/lib/features/canvas-ui/image-export/`):
  - `image-colors.ts`: `type ImageColors = { background; card; cardForeground; border; muted; mutedForeground; grid; line; lineMuted }` (all strings); `readImageColors(element: Element = document.documentElement): ImageColors` from `getComputedStyle(element).getPropertyValue("--background")`, `--card`, `--card-foreground`, `--border`, `--muted`, `--muted-foreground` and the grid and line colors the canvas uses (`dot-grid.svelte`, `relationship-line.svelte`: copy the token each reads); `printColors: ImageColors`, the light theme's values from `packages/ui/src/theme.css:15` to `:30`, `background: "#ffffff"`.
  - `svg-text.ts`: `escapeXml(text: string): string` (`&`, `<`, `>`, `"`, `'`); `sansFontStack` and `monoFontStack`, the same stacks Tailwind's `font-sans` and `font-mono` resolve to (read them from the built CSS or Tailwind's defaults; they must be the canvas's).
  - `svg-tables.ts`: `tableSvg(table: TableRender, colors: ImageColors, isPrint: boolean): string`: a `<g>` with the card (rounded 8, border, a shadow filter only when not print), the header (the table color as `table-card.svelte` draws it, the name bold), one row per column (key icon or badge, name, type right-aligned, the same paddings and font sizes as `table-card.svelte:112` to `:330`), comments when the table has them shown, a `<clipPath>` per table so long text is cut at the card's edge instead of measured.
  - `svg-lines.ts`: `relationshipSvg(relationship: RelationshipRender, tablesById: Map<Id, TableRender>, notation: "labels" | "crows_foot", colors: ImageColors): string`: the route as `canvas/flow-elements.ts:390` to `:450` builds it (boxes from the tables' `x`, `y`, `w`, `h`; `rowY` from `columnRowMiddles`; obstacles the other tables' boxes when the line has a bend), the path, and the ends as `canvas-ui/relationship-line.svelte` draws them, unselected and not dimmed; the line label when the diagram shows one (as `line-label.svelte`).
  - `svg-groups-notes.ts`: `groupSvg(group: GroupRender, colors: ImageColors): string` (as `group-region-view.svelte`, region and header) and `noteSvg(note: NoteRender, colors: ImageColors): string` (as `note-view.svelte`, text wrapped in `<tspan>` lines at the note's font size).
  - `diagram-svg.ts`: `type DiagramSvgOptions = { style: "onlineDocs" | "print"; background: "style" | "transparent" | "white"; scale: number; notation: "labels" | "crows_foot"; gridStyle: "lines" | "dots"; colors: ImageColors }`; `type DiagramSvg = { svg: string; width: number; height: number }`; `diagramSvg(render: RenderData[], options: DiagramSvgOptions): DiagramSvg | null` (null when there is no table, group or note).
  - `diagram-svg.test.ts`, `svg-text.test.ts`.
  - `apps/web/src/lib/state/core-session.svelte.ts`: `async renderScope(scope: Scope): Promise<RenderData[]>` sending `render.get` with `detail: "full"`, after `exportFile`.
- Background: `style` gives the Online docs page background (`colors.background`) or white for Print; `transparent` draws none; `white` draws `#ffffff`. Print always uses `printColors` (whatever `options.colors` is), no grid, no shadow filter. Online docs draws the grid as an SVG `<pattern>` like `dot-grid.svelte` (dots) or the lines grid, in diagram units. Drawing order: background, grid, groups, lines, tables, notes (the canvas's stacking). Never a minimap, a watermark, selection outlines or handles.
- Root element: `<svg xmlns="http://www.w3.org/2000/svg" width=… height=… viewBox="…">`, a `<style>` setting `font-family` per class (`.sans`, `.mono`), every text in `<text>` (EX-08.1).
- Names: as above; tests `EX-08.1 every table and column name is SVG text`, `EX-08.1 the background is transparent or white as asked`, `EX-07.2 Print has a white background, no grid and no shadows`, `EX-07.2 Online docs draws the grid and the canvas colors`, `EX-07.4 the image has no watermark`, `CV-04.3 the image has no minimap`, `CV-02.2 Print has no grid`, `EX-07.5 the whole diagram is drawn, objects far apart included`, `relationships end on their columns' rows`, `escapeXml escapes markup characters`.
- Pattern to copy: tests open a fixture in a real ts-core session as `features/import-export/editor-export-source.test.ts` does, then `session.renderScope("all")`; parse the SVG string with `new DOMParser().parseFromString(svg, "image/svg+xml")` (vitest's DOM environment, as other component tests use) to count `<text>` elements and read attributes.

```ts
// diagram-svg.ts, the outline
export function diagramSvg(render: RenderData[], options: DiagramSvgOptions): DiagramSvg | null {
  const isPrint = options.style === "print";
  const colors = isPrint ? printColors : options.colors;
  const tables = render.filter(isTable); const groups = …; const notes = …; const relationships = …;
  const bounds = boundsOf([...tables, ...groups, ...notes]);  // null when empty -> return null
  const left = bounds.left - imageMargin; const top = bounds.top - imageMargin;
  const width = bounds.right - bounds.left + imageMargin * 2; const height = …;
  const tablesById = new Map(tables.map((table) => [table.id, table]));
  const parts = [
    backgroundSvg(options.background, isPrint, colors, left, top, width, height),
    isPrint ? "" : gridSvg(options.gridStyle, colors, left, top, width, height),
    ...groups.map((group) => groupSvg(group, colors)),
    ...relationships.map((relationship) => relationshipSvg(relationship, tablesById, options.notation, colors)),
    ...tables.map((table) => tableSvg(table, colors, isPrint)),
    ...notes.map((note) => noteSvg(note, colors)),
  ];
  const pixelWidth = Math.ceil(width * options.scale); const pixelHeight = Math.ceil(height * options.scale);
  return { svg: `<svg …>${defs}${parts.join("")}</svg>`, width: pixelWidth, height: pixelHeight };
}
```

The renderer does not need to match the canvas pixel for pixel yet; part 8d compares it with the canvas and fixes the differences. It must draw every element the canvas draws for a table, line, group and note at 100%, unselected, with comments hidden and every column shown.

## Steps

1. `git pull` on `feat/core-handoff`.
2. Add the `CoreSession` method for `render.get` and the renderer as the Code section says.
3. Unit tests naming EX-08.1, EX-07.2, EX-07.4, CV-02.2 and CV-04.3: the SVG has `<text>` for every table and column name, the canvas's font stacks, a transparent or white background as asked, no grid, shadow or watermark in Print, and no minimap.
4. `bun run check`.
5. Commit (`feat:[#142] ...`) with Status and Handoff, push, wait for CI.

## Done when

- The renderer's unit tests pass in CI for the online shop and blog fixtures; every other check passes.

## Review before ending

- Every table, column, line, group and note of the scope is in the SVG, and nothing outside it.
