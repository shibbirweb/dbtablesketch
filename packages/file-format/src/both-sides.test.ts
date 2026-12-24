// The document compare mode draws (VH-05.2), on the pairs the core's `diff` is proven on
// (packages/core-protocol/fixtures/document-diff/).
import { readdirSync, readFileSync } from "node:fs";

import type { Diagram, RequestResult } from "@dbtablesketch/core-protocol";
import { describe, expect, test } from "vitest";

import { documentOfBothSides } from "./both-sides";
import { currentFormatVersion } from "./format";
import { readDiagramFile } from "./read";
import { schemaProblems } from "./schema";

type DiffResult = RequestResult<"diff">;

const pairsFolder = new URL("../../core-protocol/fixtures/document-diff/", import.meta.url);
const pairNames = readdirSync(pairsFolder)
  .filter((fileName) => fileName.endsWith(".diff.json"))
  .map((fileName) => fileName.replace(".diff.json", ""));

function readSide(pairName: string, side: "base" | "other"): Diagram {
  const bytes = readFileSync(new URL(`${pairName}.${side}.dbts.json`, pairsFolder));
  const read = readDiagramFile(new Uint8Array(bytes).buffer);
  if (!read.ok) {
    throw new Error(`${pairName}.${side} cannot be read`);
  }
  return read.diagram;
}

function readDifference(pairName: string): DiffResult {
  return JSON.parse(readFileSync(new URL(`${pairName}.diff.json`, pairsFolder), "utf8"));
}

function bothSidesOf(pairName: string) {
  const base = readSide(pairName, "base");
  const other = readSide(pairName, "other");
  const { removed } = readDifference(pairName);
  return { base, other, removed, ...documentOfBothSides(base, other, removed) };
}

const tableOf = (diagram: Diagram, tableId: string) =>
  diagram.schema.tables.find((table) => table.id === tableId);
const columnIdsOf = (diagram: Diagram, tableId: string) =>
  tableOf(diagram, tableId)?.columns.map((column) => column.id);

/** Everything a pair of files has an id for, by the id it is drawn with. */
function drawableIds({ schema }: Diagram): string[] {
  return [
    ...schema.tables.flatMap((table) => [table.id, ...table.columns.map((column) => column.id)]),
    ...schema.relationships.map((relationship) => relationship.id),
    ...schema.groups.map((group) => group.id),
    ...schema.notes.map((note) => note.id),
  ];
}

test("CM-03.7 the drawn document has neither side's code mode text", () => {
  const base = readSide("renames", "base");
  const other = { ...readSide("renames", "other"), dbml_text: "Table users {}" };
  expect(documentOfBothSides(base, other, []).document.dbml_text).toBeNull();
  expect(other.dbml_text).toBe("Table users {}");
});

describe.each(pairNames)("both sides of %s", (pairName) => {
  test("VH-05.2 it is a valid document that has every removed object once", () => {
    const { document, removed, drawnIdOf, other } = bothSidesOf(pairName);
    expect(document.format_version).toBe(currentFormatVersion);
    expect(schemaProblems(document)).toEqual([]);
    const ids = drawableIds(document);
    expect(new Set(ids).size).toBe(ids.length);
    for (const object of removed) {
      if (["table", "column", "relationship", "group", "note"].includes(object.kind)) {
        expect(ids).toContain(drawnIdOf(object));
      }
    }
    expect(ids).toEqual(expect.arrayContaining(drawableIds(other)));
  });

  test("VH-05.2 neither side is changed", () => {
    const { base, other } = bothSidesOf(pairName);
    expect(base).toEqual(readSide(pairName, "base"));
    expect(other).toEqual(readSide(pairName, "other"));
  });
});

describe("what was removed is put back at its old place", () => {
  test("VH-05.2 tables, lines, groups and notes keep their layout, a column its row", () => {
    const { base, document } = bothSidesOf("online-shop");
    for (const tableId of ["user_profiles", "archived_orders"]) {
      expect(document.layout.tables[tableId]).toEqual(base.layout.tables[tableId]);
    }
    expect(document.layout.notes["note-ungrouped"]).toEqual(base.layout.notes["note-ungrouped"]);
    expect(document.layout.groups.supply).toEqual(base.layout.groups.supply);

    const columnsBefore = columnIdsOf(base, "users")!;
    const columnsDrawn = columnIdsOf(document, "users")!;
    const phonePosition = columnsBefore.indexOf("users.phone");
    expect(phonePosition).toBeGreaterThan(0);
    expect(columnsDrawn[columnsDrawn.indexOf("users.phone") - 1]).toBe(
      columnsBefore[phonePosition - 1],
    );
  });

  test("VH-05.2 a removed group is drawn around the tables it left without a group", () => {
    const { document } = bothSidesOf("online-shop");
    expect(tableOf(document, "suppliers")?.group_id).toBe("supply");
    expect(tableOf(document, "supplier_warehouses")?.group_id).toBe("supply");
  });

  test("VH-05.2 a removed first column is drawn first", () => {
    const base = readSide("online-shop", "base");
    const other = structuredClone(base);
    const firstColumn = tableOf(other, "users")!.columns.shift()!;
    const { document } = documentOfBothSides(base, other, [
      { kind: "column", id: firstColumn.id, table_id: "users", name: firstColumn.name },
    ]);
    expect(columnIdsOf(document, "users")).toEqual(columnIdsOf(base, "users"));
  });

  test("VH-05.2 a removed object whose id is taken again has an id of its own", () => {
    const base = readSide("online-shop", "base");
    const other = structuredClone(base);
    // The profiles table is gone, and a new group and a column of users have taken its ids.
    const profiles = tableOf(other, "user_profiles")!;
    other.schema.tables = other.schema.tables.filter((table) => table !== profiles);
    const line = other.schema.relationships.find(({ from }) => from.table_id === "user_profiles")!;
    other.schema.relationships = other.schema.relationships.filter(({ id }) => id !== line.id);
    other.schema.groups.push({ id: "user_profiles", name: "Profiles", color: null, comment: "" });
    const userColumns = tableOf(other, "users")!.columns;
    userColumns.push({ ...profiles.columns[0]!, primary_key: false });

    const removedTable = { kind: "table", id: "user_profiles", name: "user_profiles" } as const;
    const removedLine = { kind: "relationship", id: line.id, name: null } as const;
    const removedColumns = profiles.columns.map((column) => ({
      kind: "column" as const,
      id: column.id,
      name: column.name,
      table_id: "user_profiles",
    }));
    const { document, drawnIdOf } = documentOfBothSides(base, other, [
      removedTable,
      ...removedColumns,
      removedLine,
    ]);
    const tableId = drawnIdOf(removedTable);
    const columnId = drawnIdOf(removedColumns[0]!);
    expect(tableId).not.toBe("user_profiles");
    expect(columnId).not.toBe(profiles.columns[0]!.id);
    expect(columnIdsOf(document, tableId)?.[0]).toBe(columnId);
    expect(document.layout.tables[tableId]).toEqual(base.layout.tables.user_profiles);
    const drawnLine = document.schema.relationships.find(({ id }) => id === line.id);
    expect(drawnLine?.from).toEqual({ table_id: tableId, column_ids: [columnId] });
    expect(schemaProblems(document)).toEqual([]);
  });
});
