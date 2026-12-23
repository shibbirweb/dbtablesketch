// Where an import goes (CV-06). The cases are shared
// (packages/core-protocol/fixtures/import-placement/cases.json): each builds a canvas with
// operations, imports into it and names the side the block takes and every position. The Rust core
// runs the same file (crates/dbtablesketch-core/src/import/import_placement_tests.rs).
// `WRITE_IMPORT_PLACEMENT_FIXTURES=1` rewrites the positions from this core.
import { readFileSync, writeFileSync } from "node:fs";

import type { Diagram, Operation } from "@dbtablesketch/core-protocol";
import { inProcessTransport } from "@dbtablesketch/core-protocol/conformance";
import { afterAll, describe, expect, test } from "vitest";

import { CoreClient } from "../../core-client";
import { indexEntryFor } from "../geometry";
import { createTypescriptCore } from "../index";

type ImportSource =
  { sql: string[] } | { table_count: number; sql_of_each_table: string } | { file: string };

type PlacementCase = {
  title: string;
  snap_step: number | null;
  show_comments: boolean;
  canvas: Operation[];
  import: ImportSource;
  on_conflict: "keep_both" | "override";
  /** The tables on the canvas the import links to. */
  linked: string[];
  /** The side of the linked tables, or right of the whole diagram, or an empty diagram's start. */
  side: "right" | "below" | "left" | "above" | "diagram" | "empty";
  /** Every imported table, group and note with its place. */
  positions?: string[];
};

type Box = { left: number; top: number; right: number; bottom: number };

const repositoryRoot = new URL("../../../../../../../", import.meta.url);
const diagramFiles = new URL("packages/file-format/fixtures/", repositoryRoot);
const casesFile = new URL(
  "packages/core-protocol/fixtures/import-placement/cases.json",
  repositoryRoot,
);
const isWritingFixtures = process.env.WRITE_IMPORT_PLACEMENT_FIXTURES === "1";
const placementCases = JSON.parse(readFileSync(casesFile, "utf8")) as Record<
  string,
  PlacementCase[]
>;
const gap = 80;

afterAll(() => {
  if (isWritingFixtures) {
    writeFileSync(casesFile, `${JSON.stringify(placementCases, null, 2)}\n`);
  }
});

function bytesOf(text: string): ArrayBuffer {
  return new TextEncoder().encode(text).buffer as ArrayBuffer;
}

function importText(source: ImportSource): string {
  if ("file" in source) {
    return readFileSync(new URL(source.file, diagramFiles), "utf8");
  }
  if ("sql" in source) {
    return source.sql.join("\n");
  }
  return Array.from({ length: source.table_count }, (_, number) =>
    source.sql_of_each_table
      .replace("{number}", String(number))
      .replace("{number}", String(number))
      .replace("{parent}", String(Math.floor(number / 3))),
  ).join("\n");
}

async function documentOf(client: CoreClient): Promise<Diagram> {
  const { bytes } = await client.request("serialize", { format: "dbtablesketch" });
  return JSON.parse(new TextDecoder().decode(bytes)) as Diagram;
}

async function startCanvas(operations: Operation[], showComments = false): Promise<CoreClient> {
  const client = new CoreClient(inProcessTransport(createTypescriptCore()));
  await client.request("new", { name: "Shop", dialect: "postgresql" });
  if (operations.length > 0) {
    await client.request("apply", { label: "Edit", merge_key: null, ops: operations });
  }
  await client.request("view.set", { show_comments: showComments });
  return client;
}

/** Every table, group and note as the canvas draws it, by id. */
function drawnObjects(diagram: Diagram, showComments: boolean) {
  const { tables, groups, notes } = diagram.schema;
  return new Map(
    [...tables, ...groups, ...notes].map(({ id }) => {
      const { name, x, y, w, h } = indexEntryFor(diagram, id, { showComments })!;
      return [id, { name, box: { left: x, top: y, right: x + w, bottom: y + h } }] as const;
    }),
  );
}

function around(boxes: Box[]): Box {
  return {
    left: Math.min(...boxes.map((box) => box.left)),
    top: Math.min(...boxes.map((box) => box.top)),
    right: Math.max(...boxes.map((box) => box.right)),
    bottom: Math.max(...boxes.map((box) => box.bottom)),
  };
}

function overlaps(first: Box, second: Box): boolean {
  return (
    first.left < second.right &&
    second.left < first.right &&
    first.top < second.bottom &&
    second.top < first.bottom
  );
}

/** Checks the block's place against the side the case names, with the space of D13. */
function expectSide({ title, side, snap_step }: PlacementCase, block: Box, beside: Box) {
  const step = snap_step ?? 1;
  const space = {
    right: block.left - beside.right,
    diagram: block.left - beside.right,
    below: block.top - beside.bottom,
    left: beside.left - block.right,
    above: beside.top - block.bottom,
  }[side as Exclude<typeof side, "empty">];
  expect(space, title).toBeGreaterThanOrEqual(gap);
  expect(space, title).toBeLessThan(gap + step);
  const isBesideTop = side === "right" || side === "left" || side === "diagram";
  const levelDifference = isBesideTop ? block.top - beside.top : block.left - beside.left;
  expect(Math.abs(levelDifference), title).toBeLessThanOrEqual(step / 2);
}

/** Runs a case: the side, the positions, no overlap, the grid; then undo and redo. */
async function runCase(placementCase: PlacementCase) {
  const { title, snap_step, show_comments } = placementCase;
  const client = await startCanvas(placementCase.canvas, show_comments);
  const before = await documentOf(client);
  const { import_id } = await client.request("import.parse", {
    bytes: bytesOf(importText(placementCase.import)),
    format: "file" in placementCase.import ? "dbtablesketch" : "sql",
  });
  await client.request("import.apply", {
    import_id,
    on_conflict: placementCase.on_conflict,
    snap_step,
  });
  const after = await documentOf(client);
  const canvasIds = new Set(drawnObjects(before, false).keys());
  const objects = [...drawnObjects(after, show_comments)];
  const imported = objects.filter(([id]) => !canvasIds.has(id)).map(([, object]) => object);
  const staying = objects.filter(([id]) => canvasIds.has(id)).map(([, object]) => object);

  const positions = imported.map(({ name, box }) => `${name} at ${box.left},${box.top}`);
  if (isWritingFixtures) {
    placementCase.positions = positions;
  }
  expect(positions, title).toEqual(placementCase.positions);

  const block = around(imported.map(({ box }) => box));
  if (placementCase.side === "empty") {
    const start = snap_step ? Math.round(gap / snap_step) * snap_step : gap;
    expect([block.left, block.top], title).toEqual([start, start]);
  } else {
    const isBesideLinked = placementCase.side !== "diagram";
    const beside = staying.filter(
      ({ name }) => !isBesideLinked || placementCase.linked.includes(name),
    );
    expectSide(placementCase, block, around(beside.map(({ box }) => box)));
  }
  for (const { name, box } of staying) {
    expect(overlaps(block, box), `${title}: ${name}`).toBe(false);
  }
  if (!("file" in placementCase.import)) {
    for (const [index, { name, box }] of imported.entries()) {
      expect([box.left % (snap_step ?? 1), box.top % (snap_step ?? 1)].map(Math.abs), name).toEqual(
        [0, 0],
      );
      const overlapped = imported.slice(index + 1).filter((other) => overlaps(box, other.box));
      expect(overlapped, `${title}: ${name}`).toEqual([]);
    }
  }

  const contentOf = async () => {
    const { schema, layout } = await documentOf(client);
    return JSON.stringify([schema, layout]);
  };
  const content = await contentOf();
  await client.request("undo", {});
  expect(await contentOf(), `undo: ${title}`).toBe(JSON.stringify([before.schema, before.layout]));
  await client.request("redo", {});
  expect(await contentOf(), `redo: ${title}`).toBe(content);
  client.close();
}

async function runCases(criterion: string) {
  const cases = placementCases[criterion]!;
  expect(cases.length).toBeGreaterThan(0);
  for (const placementCase of cases) {
    await runCase(placementCase);
  }
}

const shopSql = [
  "CREATE TABLE users (id int PRIMARY KEY, name text);",
  "CREATE TABLE orders (id int PRIMARY KEY, user_id int REFERENCES users (id), total int);",
  "CREATE TABLE order_items (id int PRIMARY KEY, order_id int REFERENCES orders (id));",
  "CREATE TABLE sessions (id int PRIMARY KEY, user_id int REFERENCES users (id));",
].join("\n");

describe("where an import goes", () => {
  test("CV-06.1 an import that links to tables on the canvas goes beside them, on the first free side", async () => {
    await runCases("CV-06.1");
  });

  test("CV-06.2 an import without links goes right of the whole diagram, and into an empty one near the origin", async () => {
    await runCases("CV-06.2");
  });

  test("CV-06.2 Reset all positions right after an import into an empty diagram moves nothing", async () => {
    for (const snap_step of [12, null]) {
      const client = await startCanvas([]);
      const { import_id } = await client.request("import.parse", { bytes: bytesOf(shopSql) });
      await client.request("import.apply", { import_id, on_conflict: "keep_both", snap_step });
      const { layout } = await documentOf(client);
      expect(new Set(Object.values(layout.tables).map(({ x }) => x)).size).toBe(3);
      await client.request("layout.auto", { scope: "all", label: "Reset", snap_step });
      expect((await documentOf(client)).layout).toEqual(layout);
      client.close();
    }
  });

  test("CV-06.3 imported tables are laid out by relationships on the grid, over nothing, and our own files keep their positions", async () => {
    await runCases("CV-06.3");
  });

  test("CV-06.3 open of SQL lays the new diagram out by relationships", async () => {
    const client = new CoreClient(inProcessTransport(createTypescriptCore()));
    await client.request("open", { bytes: bytesOf(shopSql), format: "sql" });
    const { schema, layout } = await documentOf(client);
    const leftOf = (name: string) =>
      layout.tables[schema.tables.find((table) => table.name === name)!.id]!.x;
    expect(leftOf("users")).toBe(80);
    expect(leftOf("orders")).toBeGreaterThan(leftOf("users"));
    expect(leftOf("sessions")).toBe(leftOf("orders"));
    expect(leftOf("order_items")).toBeGreaterThan(leftOf("orders"));
    client.close();
  });

  test("CV-06.1 a position in the request wins, and a snap step of 0 is refused", async () => {
    const client = await startCanvas([]);
    const { import_id } = await client.request("import.parse", { bytes: bytesOf(shopSql) });
    await expect(
      client.request("import.apply", { import_id, on_conflict: "keep_both", snap_step: 0 }),
    ).rejects.toMatchObject({
      code: "invalid_request",
      message: "snap_step must be a number above 0 or null",
    });
    await client.request("import.apply", {
      import_id,
      on_conflict: "keep_both",
      position: { x: 1000, y: 505 },
      snap_step: 12,
    });
    const layouts = Object.values((await documentOf(client)).layout.tables);
    expect(Math.min(...layouts.map(({ x }) => x))).toBe(1000);
    expect(Math.min(...layouts.map(({ y }) => y))).toBe(505);
    client.close();
  });
});
