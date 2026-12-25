// Diagrams and helpers for the canvas specs: a generated diagram of any size (tables on a grid,
// each with an `id` key and a foreign key to the table before it), opened from a file, and
// readers for what the canvas shows.
import { expect, type Locator, type Page } from "@playwright/test";

import { basePath } from "../../playwright.config";
import { withoutFileSystemAccess } from "./diagram-files";

type GeneratedDiagram = { id: string; text: string };

const gridColumns = 25;
const cellWidth = 360;
const cellHeight = 220;

function generatedId(kind: number, number: number): string {
  return `00000000-0000-7000-8${kind.toString(16).padStart(3, "0")}-${number.toString(16).padStart(12, "0")}`;
}

function column(id: string, name: string, extra: Record<string, unknown> = {}) {
  return {
    id,
    name,
    type: { name: "bigint", params: [], array_dims: 0 },
    nullable: false,
    primary_key: false,
    unique: false,
    auto_increment: false,
    identity: null,
    unsigned: false,
    default: null,
    checks: [],
    comment: "",
    ...extra,
  };
}

/**
 * A diagram with `tableCount` tables named `table_0001` and up, laid out 25 to a row, each one
 * linked to the table before it. `farLinks` adds relationships from the first table to tables
 * far away (for lines to off-screen tables).
 */
export function generateDiagram(
  tableCount: number,
  options: {
    name?: string;
    /** PostgreSQL when left out; the columns' types exist in every dialect. */
    dialect?: string;
    farLinks?: number[];
    /** Puts every run of this many tables in a group (`group_001` and up), in order. */
    groupSize?: number;
    /** Adds a sticky note beside every this many tables. */
    noteEvery?: number;
    /**
     * Shapes the line from every this many tables to the table before it by hand (RL-12): it
     * leaves by the table's left side, runs down past both tables and back up into the right side
     * of the one before. Tables that start a row keep the automatic route.
     */
    handShapedLineEvery?: number;
    /**
     * Leaves the primary key flag off every this many tables' `id` column, so the core warns
     * `table_without_primary_key` for each (1: every table, for a long Issues panel, PF-01.3).
     */
    withoutPrimaryKeysEvery?: number;
    /**
     * Gives every this many tables a `status` column of a named enum of its own (`status_0001`
     * and up, three values), so the cards show enum types (PF-01.5).
     */
    enumEvery?: number;
    /**
     * Gives every this many tables the attribute badges (PF-01.5): an auto-increment `id` (AI), a
     * default on `name` (=) and a unique `code` column.
     */
    badgeEvery?: number;
  } = {},
): GeneratedDiagram {
  const tables = [];
  const relationships = [];
  const enums = [];
  const layout: Record<
    string,
    { x: number; y: number; width: number; collapsed: boolean; locked: boolean }
  > = {};
  const idColumn = (number: number) => generatedId(2, number);
  const parentColumn = (number: number) => generatedId(3, number);
  for (let number = 0; number < tableCount; number++) {
    const tableId = generatedId(1, number);
    const hasPrimaryKey =
      !options.withoutPrimaryKeysEvery || number % options.withoutPrimaryKeysEvery !== 0;
    const hasBadges = options.badgeEvery !== undefined && number % options.badgeEvery === 0;
    const columns = [
      column(idColumn(number), "id", { primary_key: hasPrimaryKey, auto_increment: hasBadges }),
    ];
    if (number > 0) {
      columns.push(column(parentColumn(number), "parent_id", { nullable: true }));
    }
    columns.push(
      column(generatedId(4, number), "name", {
        type: { name: "varchar", params: [120], array_dims: 0 },
        default: hasBadges ? { kind: "string", value: "untitled" } : null,
      }),
    );
    if (hasBadges) {
      columns.push(
        column(generatedId(9, number), "code", {
          type: { name: "varchar", params: [40], array_dims: 0 },
          unique: true,
        }),
      );
    }
    if (options.enumEvery !== undefined && number % options.enumEvery === 0) {
      const enumId = generatedId(10, number);
      enums.push({
        id: enumId,
        schema_id: null,
        name: `status_${String(number + 1).padStart(4, "0")}`,
        values: ["draft", "active", "archived"].map((name) => ({ name, comment: "" })),
        comment: "",
      });
      columns.push(
        column(generatedId(11, number), "status", { type: { enum_id: enumId, array_dims: 0 } }),
      );
    }
    const groupId = options.groupSize
      ? generatedId(7, Math.floor(number / options.groupSize))
      : null;
    tables.push({
      id: tableId,
      schema_id: null,
      name: `table_${String(number + 1).padStart(4, "0")}`,
      alias: null,
      comment: "",
      color: null,
      group_id: groupId,
      columns,
      indexes: [],
      checks: [],
      records: null,
    });
    layout[tableId] = {
      x: (number % gridColumns) * cellWidth,
      y: Math.floor(number / gridColumns) * cellHeight,
      width: 240,
      collapsed: false,
      locked: false,
    };
    if (number > 0) {
      relationships.push(relationship(generatedId(5, number), number, number - 1));
    }
  }
  const groups = [];
  const groupLayout: Record<string, object> = {};
  if (options.groupSize) {
    for (let groupNumber = 0; groupNumber * options.groupSize < tableCount; groupNumber++) {
      const groupId = generatedId(7, groupNumber);
      groups.push({
        id: groupId,
        name: `group_${String(groupNumber + 1).padStart(3, "0")}`,
        color: null,
        comment: "",
      });
      groupLayout[groupId] = { x: 0, y: 0, width: 400, height: 300, collapsed: false };
    }
  }
  const notes = [];
  const noteLayout: Record<string, object> = {};
  if (options.noteEvery) {
    for (let number = 0; number < tableCount; number += options.noteEvery) {
      const noteId = generatedId(8, number);
      notes.push({
        id: noteId,
        name: null,
        content: `Note beside table ${number + 1}`,
        color: "yellow",
        font_size: "s",
        group_id: null,
      });
      noteLayout[noteId] = {
        x: (number % gridColumns) * cellWidth + 250,
        y: Math.floor(number / gridColumns) * cellHeight + 120,
        width: 100,
        height: 72,
      };
    }
  }
  const relationshipLayout: Record<string, object> = {};
  if (options.handShapedLineEvery) {
    for (let number = 1; number < tableCount; number++) {
      const gridColumn = number % gridColumns;
      if (number % options.handShapedLineEvery !== 0 || gridColumn === 0) {
        continue;
      }
      const tableLeft = gridColumn * cellWidth;
      relationshipLayout[generatedId(5, number)] = {
        route: {
          from_side: "left",
          to_side: "right",
          vertical_xs: [tableLeft - 40, tableLeft - 80],
          horizontal_ys: [Math.floor(number / gridColumns) * cellHeight + 190],
        },
      };
    }
  }
  for (const [position, farNumber] of (options.farLinks ?? []).entries()) {
    relationships.push(relationship(generatedId(6, position), 0, farNumber, true));
  }

  function relationship(id: string, fromNumber: number, toNumber: number, isFromId = false) {
    return {
      id,
      name: null,
      kind: "many_to_one",
      from: {
        table_id: generatedId(1, fromNumber),
        column_ids: [isFromId ? idColumn(fromNumber) : parentColumn(fromNumber)],
      },
      to: { table_id: generatedId(1, toNumber), column_ids: [idColumn(toNumber)] },
      from_optional: true,
      to_optional: false,
      on_delete: null,
      on_update: null,
      color: null,
      comment: "",
    };
  }

  const id = generatedId(0, tableCount);
  const diagram = {
    format: "dbtablesketch",
    format_version: 8,
    id,
    name: options.name ?? `Generated ${tableCount}`,
    description: "",
    dialect: options.dialect ?? "postgresql",
    settings: {
      default_table_color: "auto",
      default_column_type: { name: "bigint", params: [], array_dims: 0 },
      comments_collapsed: false,
      autosave_seconds: null,
      relationship_style: "labels",
      code_relationships: "separate",
    },
    schema: { schemas: [], enums, tables, relationships, groups, notes },
    layout: {
      tables: layout,
      groups: groupLayout,
      notes: noteLayout,
      relationships: relationshipLayout,
    },
    dbml_text: null,
    meta: {
      created_at: "2026-11-30T10:00:00Z",
      updated_at: "2026-11-30T10:00:00Z",
      app_version: "0.1.0",
    },
  };
  return { id, text: JSON.stringify(diagram) };
}

/**
 * Switches Optimized view on (CV-25) before the page's scripts run, as Preferences stores it, for
 * the tests written for the levels of detail (PF-01.2) and the rectangles (PF-01.6), which only
 * Optimized view draws.
 */
export async function withOptimizedView(page: Page): Promise<void> {
  await page.addInitScript((key) => {
    localStorage.setItem(key, JSON.stringify({ isOptimizedViewOn: true }));
  }, "dbtablesketch.view-preferences");
}

/** Opens a diagram file from the start page's Open file button. */
export async function openDiagramFile(page: Page, diagram: GeneratedDiagram, name = "diagram") {
  await withoutFileSystemAccess(page);
  await page.goto(`${basePath}/`);
  const chooser = page.waitForEvent("filechooser");
  await page.getByRole("button", { name: "Open file" }).click();
  await (
    await chooser
  ).setFiles({
    name: `${name}.dbts.json`,
    mimeType: "application/json",
    buffer: Buffer.from(diagram.text),
  });
  await expect(page).toHaveURL(new RegExp(`${basePath}/d/${diagram.id}$`));
  await waitForCanvas(page);
}

/**
 * Waits until the canvas has drawn its tables (as nodes, or as rectangles on one canvas below
 * the cut-off with many tables in view, PF-01.6) and the view stopped gliding.
 */
export async function waitForCanvas(page: Page) {
  await expect(
    page.locator(".svelte-flow__node, [data-testid=table-rectangles]").first(),
  ).toBeVisible();
  await expect(page.getByTestId("drawing-progress")).toHaveCount(0);
  await page.waitForTimeout(300);
}

/** A table's node on the canvas, found by its name. */
export function tableNode(page: Page, tableName: string): Locator {
  return page.locator(".svelte-flow__node", {
    has: page.getByTestId("table-name").getByText(tableName, { exact: true }),
  });
}

/** A node's position in diagram coordinates, read from its transform. */
export async function nodePosition(node: Locator): Promise<{ x: number; y: number }> {
  const transform = await node.evaluate((element) => (element as HTMLElement).style.transform);
  const match = /translate\((-?[\d.]+)px, (-?[\d.]+)px\)/.exec(transform);
  return { x: Number(match?.[1]), y: Number(match?.[2]) };
}

/** A node's width in diagram pixels (its style, not its zoomed size on screen). */
export async function nodeWidth(node: Locator): Promise<number> {
  return node.evaluate((element) => Number.parseFloat((element as HTMLElement).style.width));
}

/** The canvas viewport: x, y and zoom, read from its transform. */
export async function canvasViewport(page: Page): Promise<{ x: number; y: number; zoom: number }> {
  const transform = await page
    .locator(".svelte-flow__viewport")
    .evaluate((element) => (element as HTMLElement).style.transform);
  const match = /translate\((-?[\d.]+)px, (-?[\d.]+)px\) scale\(([\d.]+)\)/.exec(transform);
  return { x: Number(match?.[1]), y: Number(match?.[2]), zoom: Number(match?.[3]) };
}

export async function chooseMenuItem(page: Page, menuName: string, itemName: string) {
  await page
    .getByRole("navigation", { name: "Menu" })
    .getByRole("button", { name: menuName })
    .click();
  await page.getByRole("menuitem", { name: itemName }).click();
}
