// The explicit types DB-07.1 names, through the core's messages: PostgreSQL `geometry`,
// `geography` and arrays, MySQL `SET`, `YEAR` and `DATE`, imported from SQL, exported back and
// imported again unchanged, and none of them flagged by `unknown_type`.
import type { ColumnType, Diagram, Dialect } from "@dbtablesketch/core-protocol";
import { decodeDocument, inProcessTransport } from "@dbtablesketch/core-protocol/conformance";
import { describe, expect, test } from "vitest";

import { CoreClient } from "../../core-client";
import { createTypescriptCore } from "../index";

const postgresqlSql = `CREATE TABLE places (
  id integer PRIMARY KEY,
  outline geometry,
  location geography(Point, 4326),
  scores int[],
  grid text[][]
);`;

const mysqlSql = `CREATE TABLE events (
  id int PRIMARY KEY,
  \`tags\` set('music','sport','talk'),
  held_in year,
  held_on date
);`;

function bytesOf(text: string): ArrayBuffer {
  return new TextEncoder().encode(text).buffer as ArrayBuffer;
}

/** Imports SQL into a new diagram of the dialect and gives back the core and its column types. */
async function importIntoNewDiagram(dialect: Dialect, sql: string) {
  const client = new CoreClient(inProcessTransport(createTypescriptCore()));
  await client.request("new", { name: "Types", dialect });
  const parsed = await client.request("import.parse", { bytes: bytesOf(sql), dialect });
  await client.request("import.apply", { import_id: parsed.import_id, on_conflict: "keep_both" });
  const document: Diagram = decodeDocument(
    (await client.request("serialize", { format: "dbtablesketch" })).bytes,
  );
  const types: Record<string, ColumnType> = Object.fromEntries(
    document.schema.tables[0]!.columns.map((column) => [column.name, column.type]),
  );
  return { client, types, columnIds: document.schema.tables[0]!.columns.map(({ id }) => id) };
}

/** The column types after an import, an SQL export and a second import of that export. */
async function roundTrip(dialect: Dialect, sql: string) {
  const first = await importIntoNewDiagram(dialect, sql);
  const exported = await first.client.request("export", {
    format: "sql",
    scope: "all",
    options: {},
  });
  first.client.close();
  const exportedSql = new TextDecoder().decode(exported.bytes);
  const second = await importIntoNewDiagram(dialect, exportedSql);
  second.client.close();
  return { imported: first.types, exportedSql, reimported: second.types };
}

describe("explicit types", () => {
  test("DB-07.1 geometry, geography and arrays import and export in PostgreSQL", async () => {
    const { imported, exportedSql, reimported } = await roundTrip("postgresql", postgresqlSql);
    expect(imported).toMatchObject({
      outline: { name: "geometry", params: [], array_dims: 0 },
      location: { name: "geography", params: ["Point", 4326], array_dims: 0 },
      scores: { name: "int", params: [], array_dims: 1 },
      grid: { name: "text", params: [], array_dims: 2 },
    });
    for (const line of [
      "outline geometry,",
      "location geography(Point, 4326),",
      "scores int[],",
      "grid text[][],",
    ]) {
      expect(exportedSql).toContain(`  ${line}\n`);
    }
    expect(reimported).toEqual(imported);
  });

  test("DB-07.1 SET, YEAR and DATE import and export in MySQL", async () => {
    const { imported, exportedSql, reimported } = await roundTrip("mysql", mysqlSql);
    expect(imported).toMatchObject({
      tags: { name: "set", values: ["music", "sport", "talk"] },
      held_in: { name: "year", params: [], array_dims: 0 },
      held_on: { name: "date", params: [], array_dims: 0 },
    });
    expect(exportedSql).toMatch(/`?tags`? set\('music', ?'sport', ?'talk'\)/i);
    expect(exportedSql).toMatch(/`?held_in`? year\b/i);
    expect(exportedSql).toMatch(/`?held_on`? date\b/i);
    expect(reimported).toEqual(imported);
  });

  test("DB-07.1 none of them is reported as an unknown type", async () => {
    for (const [dialect, sql] of [
      ["postgresql", postgresqlSql],
      ["mysql", mysqlSql],
    ] as const) {
      const { client, columnIds } = await importIntoNewDiagram(dialect, sql);
      const { warnings } = await client.request("validate", {});
      const unknownTypes = warnings.filter(
        (issue) =>
          issue.code === "unknown_type" &&
          issue.object_ids.some((objectId) => columnIds.includes(objectId)),
      );
      expect(unknownTypes, dialect).toEqual([]);
      client.close();
    }
  });
});
