// DB-10.5 and DB-10.4: SQLite's own SQL writer. The Rust core gives the same bytes
// (crates/dbtablesketch-core/src/export/sql/sqlite_tests.rs), and CI's `sql` job runs the export in
// `sqlite3` (./sql-on-databases.test.ts).
import type { ColumnType, Diagram } from "@dbtablesketch/core-protocol";
import { encodeDocument, inProcessTransport } from "@dbtablesketch/core-protocol/conformance";
import { describe, expect, test } from "vitest";

import { CoreClient } from "../../core-client";
import librarySchema from "../import/sql/fixtures/sqlite-schema/library.sql?raw";
import { detectSqlDialect } from "../import/sql/sql-importer";
import { createTypescriptCore } from "../index";
import { sqliteHardCases } from "./sqlite-hard-cases";

function bytesOf(text: string): ArrayBuffer {
  return new TextEncoder().encode(text).buffer as ArrayBuffer;
}

/** The diagram the bytes open as, and its SQL. */
async function openAndExport(
  bytes: ArrayBuffer,
  options: Record<string, unknown> = {},
): Promise<{ diagram: Diagram; sql: string }> {
  const client = new CoreClient(inProcessTransport(createTypescriptCore()));
  await client.request("open", { bytes, name: "Diagram" });
  const saved = await client.request("serialize", { format: "dbtablesketch" });
  const exported = await client.request("export", { format: "sql", scope: "all", options });
  client.close();
  return {
    diagram: JSON.parse(new TextDecoder().decode(saved.bytes)) as Diagram,
    sql: new TextDecoder().decode(exported.bytes),
  };
}

/** The schema with each id replaced by its place in the order the ids first appear. */
function schemaWithoutIds(diagram: Diagram): unknown {
  const places = new Map<string, string>();
  const text = JSON.stringify(diagram.schema).replace(
    /[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/g,
    (id) => {
      if (!places.has(id)) {
        places.set(id, `id-${places.size + 1}`);
      }
      return places.get(id)!;
    },
  );
  return JSON.parse(text);
}

/** The hard cases with this type and counter on the key of `loans`. */
function hardCasesWithKey(type: ColumnType, isCounting: boolean): Diagram {
  const diagram = sqliteHardCases();
  Object.assign(diagram.schema.tables[0]!.columns[0]!, { type, auto_increment: isCounting });
  return diagram;
}

const hardCasesSql = `-- Hard cases
-- SQL for sqlite, exported from DBTableSketch

PRAGMA foreign_keys = OFF;

BEGIN;

DROP TABLE IF EXISTS "rooms";
DROP TABLE IF EXISTS "shelves";
DROP TABLE IF EXISTS "members";
DROP TABLE IF EXISTS "loans";

-- Books on loan
-- and when they are due
CREATE TABLE "loans" (
  -- Counts up
  "id" INTEGER PRIMARY KEY AUTOINCREMENT CHECK (id > 0),
  "member_id" integer,
  "previous_loan_id" integer,
  "shelf_room" text NOT NULL,
  "shelf_number" int NOT NULL,
  "code" varchar(40) NOT NULL UNIQUE,
  -- Where the loan is
  -- in its life
  "status" text NOT NULL DEFAULT 'it''s late' CONSTRAINT "status_filled" CHECK (status <> '') CHECK ("status" IN ('out', 'it''s late')),
  "past" text,
  "genres" text,
  "fee" decimal(8, 2) NOT NULL DEFAULT 0.5 CHECK (fee >= 0) CHECK (fee < 100),
  "is_open" boolean NOT NULL DEFAULT TRUE,
  "returned_at" datetime DEFAULT NULL,
  "lent_at" datetime NOT NULL DEFAULT current_timestamp,
  "token" text NOT NULL DEFAULT (lower(hex(randomblob(16)))),
  CONSTRAINT "fee_when_open" CHECK (is_open OR fee > 0),
  CHECK (previous_loan_id <> id),
  -- One loan per place
  CONSTRAINT "one_per_shelf" UNIQUE ("shelf_room", "shelf_number" DESC),
  CONSTRAINT "loan_member" FOREIGN KEY ("member_id") REFERENCES "members" ("id") ON DELETE SET NULL,
  FOREIGN KEY ("previous_loan_id") REFERENCES "loans" ("id") ON DELETE SET DEFAULT ON UPDATE NO ACTION,
  FOREIGN KEY ("shelf_room", "shelf_number") REFERENCES "shelves" ("room", "number") ON DELETE RESTRICT ON UPDATE CASCADE
);
-- Newest first
-- then by code
CREATE INDEX "by_date" ON "loans" ("lent_at" DESC, "code");
CREATE UNIQUE INDEX "loans_expression_unique" ON "loans" ((lower(code)));
CREATE INDEX "Members_2" ON "loans" ("member_id");

CREATE TABLE "members" (
  "id" INTEGER PRIMARY KEY,
  "order" text NOT NULL,
  "tier" text NOT NULL DEFAULT 'basic' CHECK ("tier" IN ('basic', 'it''s gold')),
  "shape" "my-type"(3, 4),
  "choice" "set",
  "side" "left",
  "embedding" vector,
  "visits" unsigned big int,
  UNIQUE ("order", "tier")
);
CREATE INDEX "BY_DATE_2" ON "members" ("order");

CREATE TABLE "shelves" (
  "room" text NOT NULL,
  "number" int NOT NULL,
  CONSTRAINT "shelves_key" PRIMARY KEY ("room", "number"),
  FOREIGN KEY ("room") REFERENCES "rooms" ("code")
);

CREATE TABLE "rooms" (
  "code" text NOT NULL,
  PRIMARY KEY ("code")
);

INSERT INTO "loans" ("id", "member_id", "previous_loan_id", "shelf_room", "shelf_number", "code", "is_open", "lent_at") VALUES
  (1, 1, 2, 'north', 4, 'a-1', TRUE, datetime('now')),
  (2, NULL, NULL, 'north', 5, 'it''s 2', FALSE, '2026-12-23 10:00:00');

INSERT INTO "members" ("id", "order") VALUES
  (1, 'first');

INSERT INTO "shelves" ("room", "number") VALUES
  ('north', 4),
  ('north', 5);

INSERT INTO "rooms" ("code") VALUES
  ('north');

-- members and rooms are many-to-many: that needs a join table, so no foreign key is written

COMMIT;

PRAGMA foreign_keys = ON;
`;

describe("SQLite SQL export", () => {
  test("DB-10.5 every object is written the way SQLite takes it", async () => {
    const { sql } = await openAndExport(encodeDocument(sqliteHardCases()), {
      include_records: true,
      include_drop_statements: true,
      include_comments: true,
      wrap_in_transaction: true,
    });
    expect(sql).toBe(hardCasesSql);
    expect(sql).not.toContain("ALTER TABLE");
  });

  test("DB-10.5 without comments no object keeps one, and foreign keys stay on without rows or drops", async () => {
    const { sql } = await openAndExport(encodeDocument(sqliteHardCases()), {
      include_comments: false,
    });
    const commentLines = sql.split("\n").filter((line) => line.trimStart().startsWith("--"));
    expect(commentLines).toEqual([
      "-- Hard cases",
      "-- SQL for sqlite, exported from DBTableSketch",
      "-- members and rooms are many-to-many: that needs a join table, so no foreign key is written",
    ]);
    expect(sql).not.toContain("PRAGMA");
  });

  test("DB-10.4 the key exports as INTEGER PRIMARY KEY, with AUTOINCREMENT when it counts", async () => {
    const typeOf = (name: string, params: number[] = []) => ({ name, params, array_dims: 0 });
    for (const [type, isCounting, written] of [
      [typeOf("integer"), true, '"id" INTEGER PRIMARY KEY AUTOINCREMENT CHECK (id > 0),'],
      [typeOf("bigint"), true, '"id" INTEGER PRIMARY KEY AUTOINCREMENT CHECK (id > 0),'],
      [typeOf("integer"), false, '"id" INTEGER PRIMARY KEY CHECK (id > 0),'],
      [typeOf("bigint"), false, '"id" bigint NOT NULL CHECK (id > 0),'],
      [typeOf("integer", [11]), false, '"id" integer(11) NOT NULL CHECK (id > 0),'],
      [typeOf("text"), true, '"id" text NOT NULL CHECK (id > 0),'],
    ] as const) {
      const diagram = hardCasesWithKey({ ...type, params: [...type.params] }, isCounting);
      const { sql } = await openAndExport(encodeDocument(diagram));
      expect(sql).toContain(`\n  ${written}\n`);
      expect(sql.includes('PRIMARY KEY ("id")')).toBe(!written.includes("PRIMARY KEY"));
    }

    const exported = await openAndExport(encodeDocument(sqliteHardCases()));
    const { diagram } = await openAndExport(bytesOf(exported.sql));
    const keyFlags = diagram.schema.tables.slice(0, 2).map((table) => {
      const { type, primary_key, auto_increment } = table.columns[0]!;
      return [type, primary_key, auto_increment];
    });
    expect(keyFlags).toEqual([
      [typeOf("integer"), true, true],
      [typeOf("integer"), true, false],
    ]);
  });

  test("DB-10.5 the export imports back with the same schema", async () => {
    const first = await openAndExport(bytesOf(librarySchema));
    expect(detectSqlDialect(first.sql)).toBe("sqlite");
    const second = await openAndExport(bytesOf(first.sql));
    expect(second.diagram.dialect).toBe("sqlite");
    expect(schemaWithoutIds(second.diagram)).toEqual(schemaWithoutIds(first.diagram));
    expect(second.sql).toBe(first.sql);
  });
});
