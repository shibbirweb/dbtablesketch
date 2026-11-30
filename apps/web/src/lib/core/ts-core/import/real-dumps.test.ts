// IM-05.5: real `mysqldump --no-data` and `pg_dump --schema-only` output of open source schemas
// imports without errors. Each fixture folder in `sql/fixtures/real-dumps/` holds the dump, its
// license and its source (see the README there). The expected counts were read from the catalog
// of the database each dump came from, not from the importer.
import type { Diagram } from "@dbtablesketch/core-protocol";
import { inProcessTransport } from "@dbtablesketch/core-protocol/conformance";
import { describe, expect, test } from "vitest";

import { CoreClient } from "../../core-client";
import { createTypescriptCore } from "../index";
import adventureworksPostgresqlDump from "./sql/fixtures/real-dumps/adventureworks/postgresql.sql?raw";
import chinookMysqlDump from "./sql/fixtures/real-dumps/chinook/mysql.sql?raw";
import chinookPostgresqlDump from "./sql/fixtures/real-dumps/chinook/postgresql.sql?raw";
import mediawikiMysqlDump from "./sql/fixtures/real-dumps/mediawiki/mysql.sql?raw";
import pagilaPostgresqlDump from "./sql/fixtures/real-dumps/pagila/postgresql.sql?raw";
import sakilaMysqlDump from "./sql/fixtures/real-dumps/sakila/mysql.sql?raw";

interface RealDump {
  schema: string;
  dialect: "mysql" | "postgresql";
  dump: string;
  /** Counts from the source database's catalog. */
  expected: { tables: number; columns: number; relationships: number; indexes: number };
  /** Statements the importer lists as skipped, counted by kind (see `skippedKind`). */
  skippedKinds: Partial<Record<SkippedKind, number>>;
  /** Warnings the importer gives on purpose, each counted by its message pattern. */
  expectedWarnings: { pattern: RegExp; count: number }[];
}

/** What a skipped statement is; every skipped statement of a real dump must be one of these. */
const skippedKinds = {
  view: /^CREATE (OR REPLACE )?(ALGORITHM=\S+ )?(DEFINER=\S+ )?(SQL SECURITY \w+ )?VIEW /,
  "materialized view": /^CREATE MATERIALIZED VIEW /,
  "index on a materialized view": /^CREATE (UNIQUE )?INDEX \S+ ON /,
  "clustering of a materialized view": /^ALTER TABLE \S+ CLUSTER ON /,
  trigger: /^CREATE (DEFINER=\S+ )?TRIGGER /,
  function: /^CREATE (OR REPLACE )?(DEFINER=\S+ )?FUNCTION /,
  procedure: /^CREATE (DEFINER=\S+ )?PROCEDURE /,
  aggregate: /^CREATE AGGREGATE /,
  domain: /^CREATE DOMAIN /,
} as const;

type SkippedKind = keyof typeof skippedKinds | "other";

function skippedKind(statement: string): SkippedKind {
  const found = Object.entries(skippedKinds).find(([, pattern]) => pattern.test(statement));
  return found ? (found[0] as SkippedKind) : "other";
}

// Indexes count as the model keeps them: every index except a one-column primary key, and except a
// one-column unique key, which becomes the column's unique flag. A composite primary key is an
// index of kind primary.
const realDumps: RealDump[] = [
  {
    schema: "Sakila",
    dialect: "mysql",
    dump: sakilaMysqlDump,
    expected: { tables: 16, columns: 90, relationships: 22, indexes: 27 },
    skippedKinds: { view: 14, trigger: 3, function: 3, procedure: 3 },
    expectedWarnings: [{ pattern: /: ON UPDATE CURRENT_TIMESTAMP is not kept$/, count: 15 }],
  },
  {
    schema: "Chinook",
    dialect: "mysql",
    dump: chinookMysqlDump,
    expected: { tables: 11, columns: 64, relationships: 11, indexes: 12 },
    skippedKinds: {},
    expectedWarnings: [],
  },
  {
    schema: "MediaWiki",
    dialect: "mysql",
    dump: mediawikiMysqlDump,
    expected: { tables: 66, columns: 400, relationships: 0, indexes: 146 },
    skippedKinds: {},
    expectedWarnings: [],
  },
  {
    schema: "Pagila",
    dialect: "postgresql",
    dump: pagilaPostgresqlDump,
    // 70 tables: 14 plain tables, the partitioned payment table and its 55 partitions, which
    // pg_dump writes as tables of their own.
    expected: { tables: 70, columns: 476, relationships: 36, indexes: 140 },
    skippedKinds: {
      view: 7,
      "materialized view": 1,
      "index on a materialized view": 1,
      trigger: 15,
      function: 9,
      aggregate: 1,
      domain: 2,
    },
    expectedWarnings: [{ pattern: /^Column length_hours is computed from /, count: 1 }],
  },
  {
    schema: "Chinook",
    dialect: "postgresql",
    dump: chinookPostgresqlDump,
    expected: { tables: 11, columns: 64, relationships: 11, indexes: 12 },
    skippedKinds: {},
    expectedWarnings: [],
  },
  {
    schema: "AdventureWorks",
    dialect: "postgresql",
    dump: adventureworksPostgresqlDump,
    expected: { tables: 68, columns: 456, relationships: 89, indexes: 23 },
    skippedKinds: {
      view: 87,
      "materialized view": 2,
      "index on a materialized view": 2,
      "clustering of a materialized view": 2,
      domain: 6,
    },
    expectedWarnings: [],
  },
];

function bytesOf(text: string): ArrayBuffer {
  return new TextEncoder().encode(text).buffer as ArrayBuffer;
}

async function documentOf(client: CoreClient): Promise<Diagram> {
  const { bytes } = await client.request("serialize", { format: "dbtablesketch" });
  return JSON.parse(new TextDecoder().decode(bytes)) as Diagram;
}

function dumpTool(dialect: RealDump["dialect"]): string {
  return dialect === "mysql" ? "mysqldump --no-data" : "pg_dump --schema-only";
}

describe("real database dumps", () => {
  test.each(realDumps)(
    `IM-05.5 $schema ($dialect) imports from a real dump without errors`,
    async ({ dialect, dump, expected, skippedKinds: expectedSkippedKinds, expectedWarnings }) => {
      expect(dump.length, dumpTool(dialect)).toBeGreaterThan(0);
      const client = new CoreClient(inProcessTransport(createTypescriptCore()));
      await client.request("new", { name: "Real dump", dialect });
      // The dialect is detected, not chosen.
      const parsed = await client.request("import.parse", { bytes: bytesOf(dump) });
      expect(parsed.dialect).toBe(dialect);
      expect(parsed.stats).toEqual({ ...expected, groups: 0, notes: 0 });
      const foundSkippedKinds: Partial<Record<SkippedKind, number>> = {};
      for (const skipped of parsed.skipped) {
        const kind = skippedKind(skipped.statement);
        foundSkippedKinds[kind] = (foundSkippedKinds[kind] ?? 0) + 1;
      }
      expect(foundSkippedKinds).toEqual(expectedSkippedKinds);
      const unexpectedWarnings = parsed.warnings.filter(
        (warning) => !expectedWarnings.some(({ pattern }) => pattern.test(warning.message)),
      );
      expect(unexpectedWarnings).toEqual([]);
      for (const { pattern, count } of expectedWarnings) {
        expect(parsed.warnings.filter((warning) => pattern.test(warning.message))).toHaveLength(
          count,
        );
      }
      await client.request("import.apply", {
        import_id: parsed.import_id,
        on_conflict: "keep_both",
      });
      const document = await documentOf(client);
      expect(document.schema.tables).toHaveLength(expected.tables);
      expect(document.schema.relationships).toHaveLength(expected.relationships);
      client.close();
    },
  );
});
