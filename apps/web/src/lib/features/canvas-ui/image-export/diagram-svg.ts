// Our own SVG renderer for image export (EX-07, EX-08, 11-ui-architecture.md, Image export): it
// draws the core's `render.get` data for the export scope at the `full` level, so objects
// outside the view and below the zoom cut-offs are drawn too (EX-07.5), with the canvas's own
// geometry, colors and notation. SVG export is this output; WebP, PNG and JPG are rasterized
// from it. Online docs draws the canvas look with its grid; Print draws the light theme on white
// with no grid and no shadows (EX-07.2, CV-02.2). Text stays text in the canvas's system fonts
// (EX-08.1, D17). Never a minimap (CV-04.3), a watermark (EX-07.4), selection outlines or handles.
import type {
  Dialect,
  GroupRender,
  Id,
  NoteRender,
  RelationshipRender,
  RenderData,
  TableRender,
} from "@dbtablesketch/core-protocol";

import { lineLabelText, type LineLabels } from "../line-label.ts";
import { printColors, type ImageColors } from "./image-colors.ts";
import { groupSvg, noteSvg } from "./svg-groups-notes.ts";
import { relationshipLabelSvg, relationshipSvg } from "./svg-lines.ts";
import { shadowFilterId, tableImageHeight, tableSvg } from "./svg-tables.ts";
import {
  formatNumber,
  monoFontStack,
  sansFontStack,
  withTextMeasurer,
  type TextMeasurer,
} from "./svg-text.ts";

export type DiagramSvgOptions = {
  style: "onlineDocs" | "print";
  /** `style` gives the style's own page: the canvas color for Online docs, white for Print. */
  background: "style" | "transparent" | "white";
  /** Pixels per diagram unit: 1.25 (Standard) or 2 (Large) for images (EX-07.1). */
  scale: number;
  notation: "labels" | "crows_foot";
  gridStyle: "lines" | "dots";
  /** The theme's colors for Online docs (`readImageColors`); Print always uses `printColors`. */
  colors: ImageColors;
  /** Line labels as the canvas shows them (RL-10.3); none by default. */
  lineLabels?: LineLabels;
  /** The diagram's dialect, for the default constraint names of line labels. */
  dialect?: Dialect | "";
  /** Measures text in the canvas's fonts (`canvasTextMeasurer`); widths are estimated without. */
  measureText?: TextMeasurer;
};

export type DiagramSvg = { svg: string; width: number; height: number };

/** The space around the drawn objects, in diagram units. */
export const imageMargin = 40;

/** The blueprint grid's fine and strong steps and the dot grid's gap and dot size (CV-02.3). */
const fineGridStep = 24;
const strongGridStep = 120;
const dotGap = 24;
const dotDiameter = 1.5;

type Bounds = { left: number; top: number; right: number; bottom: number };

function boundsOf(objects: { x: number; y: number; w: number; h: number }[]): Bounds | null {
  if (objects.length === 0) {
    return null;
  }
  return {
    left: Math.min(...objects.map((object) => object.x)),
    top: Math.min(...objects.map((object) => object.y)),
    right: Math.max(...objects.map((object) => object.x + object.w)),
    bottom: Math.max(...objects.map((object) => object.y + object.h)),
  };
}

function backgroundFill(options: DiagramSvgOptions, colors: ImageColors): string | null {
  if (options.background === "transparent") {
    return null;
  }
  return options.background === "white" ? "#ffffff" : colors.background;
}

/** The grid's patterns, laid on diagram units so a line or dot falls on the diagram's 0, 0. */
function gridDefinitions(gridStyle: "lines" | "dots", colors: ImageColors): string {
  if (gridStyle === "dots") {
    return `<pattern id="grid-dots" patternUnits="userSpaceOnUse" x="${-dotGap / 2}" y="${-dotGap / 2}" width="${dotGap}" height="${dotGap}"><circle cx="${dotGap / 2}" cy="${dotGap / 2}" r="${dotDiameter / 2}" fill="${colors.gridDot}"/></pattern>`;
  }
  const linesPattern = (id: string, step: number, color: string) =>
    `<pattern id="${id}" patternUnits="userSpaceOnUse" x="-1" y="-1" width="${step}" height="${step}"><rect width="${step}" height="1" fill="${color}"/><rect width="1" height="${step}" fill="${color}"/></pattern>`;
  return (
    linesPattern("grid-fine", fineGridStep, colors.grid) +
    linesPattern("grid-strong", strongGridStep, colors.gridStrong)
  );
}

function gridSvg(gridStyle: "lines" | "dots", area: string): string {
  if (gridStyle === "dots") {
    return `<rect ${area} fill="url(#grid-dots)" data-grid="dots"/>`;
  }
  return `<g data-grid="lines"><rect ${area} fill="url(#grid-strong)"/><rect ${area} fill="url(#grid-fine)"/></g>`;
}

function labelTextOf(
  relationship: RelationshipRender,
  tablesById: Map<Id, TableRender>,
  options: DiagramSvgOptions,
): string | null {
  const lineLabels = options.lineLabels ?? "none";
  if (lineLabels === "none") {
    return null;
  }
  const fromTable = tablesById.get(relationship.from.table_id);
  return lineLabelText(
    lineLabels,
    {
      kind: relationship.relationship_kind,
      constraintName: relationship.name,
      fromTableName: fromTable?.name ?? "",
      fromColumnName:
        fromTable?.columns.find((column) => column.id === relationship.from.column_id)?.name ?? "",
    },
    options.dialect ?? "",
  );
}

/**
 * Tailwind's `shadow-sm`, which cards and notes have: `0 1px 3px 0` and `0 1px 2px -1px`, both
 * black at 10%. A CSS blur radius is twice the Gaussian's deviation; the -1 px spread is the
 * shape eroded by 1 px.
 */
const shadowFilter = [
  `<filter id="${shadowFilterId}" x="-10%" y="-10%" width="120%" height="130%" color-interpolation-filters="sRGB">`,
  `<feGaussianBlur in="SourceAlpha" stdDeviation="1.5"/><feOffset dy="1" result="wideBlur"/>`,
  `<feMorphology in="SourceAlpha" operator="erode" radius="1"/><feGaussianBlur stdDeviation="1"/><feOffset dy="1" result="narrowBlur"/>`,
  `<feFlood flood-color="#000000" flood-opacity="0.1"/><feComposite in2="wideBlur" operator="in" result="wideShadow"/>`,
  `<feFlood flood-color="#000000" flood-opacity="0.1"/><feComposite in2="narrowBlur" operator="in" result="narrowShadow"/>`,
  `<feMerge><feMergeNode in="wideShadow"/><feMergeNode in="narrowShadow"/><feMergeNode in="SourceGraphic"/></feMerge>`,
  "</filter>",
].join("");

/** A drawing worked out but not yet written: its parts in the order they are painted. */
type PlannedDrawing = {
  width: number;
  height: number;
  /** The SVG with this text in it; every one has the same size and view box. */
  svgWith: (content: string) => string;
  parts: (() => string)[];
};

/** The scope drawn as one SVG, or null when it holds no table, group or note. */
export function diagramSvg(render: RenderData[], options: DiagramSvgOptions): DiagramSvg | null {
  return withTextMeasurer(options.measureText, () => {
    const drawing = planDrawing(render, options);
    if (!drawing) {
      return null;
    }
    const content = drawing.parts.map((writePart) => writePart()).join("");
    return { svg: drawing.svgWith(content), width: drawing.width, height: drawing.height };
  });
}

/**
 * The same drawing as SVGs to paint over each other in turn, each with about `layerTextLength`
 * characters, so a large diagram is drawn in short steps: nothing of a layer is written before it
 * is asked for. The first layer is the page alone, its color and grid. No layer at all when the scope holds no table, group or note.
 */
export function* diagramSvgLayers(
  render: RenderData[],
  options: DiagramSvgOptions,
  layerTextLength: number,
): Generator<DiagramSvg, void, undefined> {
  const drawing = planDrawing(render, options);
  if (!drawing) {
    return;
  }
  const { width, height, parts } = drawing;
  let nextPart = 0;
  const writeLayer = () => {
    let content = "";
    if (nextPart === 0) {
      content = parts[0]!();
      nextPart = 1;
      return drawing.svgWith(content);
    }
    while (nextPart < parts.length && content.length < layerTextLength) {
      content += parts[nextPart]!();
      nextPart += 1;
    }
    return drawing.svgWith(content);
  };
  while (nextPart < parts.length) {
    yield { svg: withTextMeasurer(options.measureText, writeLayer), width, height };
  }
}

function planDrawing(render: RenderData[], options: DiagramSvgOptions): PlannedDrawing | null {
  const isPrint = options.style === "print";
  const colors = isPrint ? printColors : options.colors;
  const tables = render.filter(
    (object): object is TableRender => object.kind === "table" && !object.stub,
  );
  const groups = render.filter((object): object is GroupRender => object.kind === "group");
  const notes = render.filter((object): object is NoteRender => object.kind === "note");
  const relationships = render.filter(
    (object): object is RelationshipRender => object.kind === "relationship",
  );
  const bounds = boundsOf([
    ...tables.map((table) => ({ ...table, h: tableImageHeight(table) })),
    ...groups,
    ...notes,
  ]);
  if (!bounds) {
    return null;
  }
  const left = bounds.left - imageMargin;
  const top = bounds.top - imageMargin;
  const width = bounds.right - bounds.left + imageMargin * 2;
  const height = bounds.bottom - bounds.top + imageMargin * 2;
  const area = `x="${formatNumber(left)}" y="${formatNumber(top)}" width="${formatNumber(width)}" height="${formatNumber(height)}"`;
  const tablesById = new Map(tables.map((table) => [table.id, table]));
  const tableCounts = new Map<Id, number>();
  for (const table of tables) {
    if (table.group_id) {
      tableCounts.set(table.group_id, (tableCounts.get(table.group_id) ?? 0) + 1);
    }
  }

  const definitions = [
    `<style>.sans{font-family:${sansFontStack}}.mono{font-family:${monoFontStack}}</style>`,
    isPrint ? "" : shadowFilter,
    isPrint ? "" : gridDefinitions(options.gridStyle, colors),
  ].join("");
  const fill = backgroundFill(options, colors);
  const parts = [
    () =>
      (fill ? `<rect ${area} fill="${fill}" data-background=""/>` : "") +
      (isPrint ? "" : gridSvg(options.gridStyle, area)),
    ...groups.map((group) => () => groupSvg(group, tableCounts.get(group.id) ?? 0, colors)),
    ...relationships.map(
      (relationship) => () => relationshipSvg(relationship, tablesById, options.notation, colors),
    ),
    ...tables.map((table) => () => tableSvg(table, colors, isPrint)),
    // Line labels above the tables, as the canvas draws them (RL-10.3).
    ...relationships.map((relationship) => () => {
      const labelText = labelTextOf(relationship, tablesById, options);
      return labelText ? relationshipLabelSvg(relationship, tablesById, labelText, colors) : "";
    }),
    ...notes.map((note) => () => noteSvg(note, colors, isPrint)),
  ];
  const pixelWidth = Math.ceil(width * options.scale);
  const pixelHeight = Math.ceil(height * options.scale);
  const svgWith = (content: string) =>
    `<svg xmlns="http://www.w3.org/2000/svg" width="${pixelWidth}" height="${pixelHeight}" viewBox="${formatNumber(left)} ${formatNumber(top)} ${formatNumber(width)} ${formatNumber(height)}"><defs>${definitions}</defs>${content}</svg>`;
  return { width: pixelWidth, height: pixelHeight, svgWith, parts };
}
