// DB-03.1: schema dumps from hosted databases (Supabase, Neon and RDS for PostgreSQL, PlanetScale
// and RDS for MySQL) import with the dialect they were written in. The fixtures in
// `sql/fixtures/hosted-dumps/` were written for this suite in the shape each provider's dump tool
// writes (see the README there); the expected counts were counted by hand from each fixture.
import type { Diagram } from "@dbtablesketch/core-protocol";
import { inProcessTransport } from "@dbtablesketch/core-protocol/conformance";
import { describe, expect, test } from "vitest";

import { CoreClient } from "../../core-client";
import { createTypescriptCore } from "../index";
import neonDump from "./sql/fixtures/hosted-dumps/neon.sql?raw";
import planetscaleDump from "./sql/fixtures/hosted-dumps/planetscale.sql?raw";
import rdsMysqlDump from "./sql/fixtures/hosted-dumps/rds-mysql.sql?raw";
import rdsPostgresqlDump from "./sql/fixtures/hosted-dumps/rds-postgresql.sql?raw";
import supabaseDump from "./sql/fixtures/hosted-dumps/supabase.sql?raw";

interface HostedDump {
  provider: string;
  dialect: "mysql" | "postgresql";
  dialectName: string;
  dump: string;
  /** Counts read by hand from the fixture. */
  expected: { tables: number; columns: number; relationships: number; indexes: number };
  /** Statements the importer lists as skipped, counted by kind (see `skippedKind`). */
  skippedKinds: Partial<Record<SkippedKind, number>>;
  /** Warnings the importer gives on purpose, each counted by its message pattern. */
  expectedWarnings: { pattern: RegExp; count: number }[];
}

/** What a skipped statement is; every skipped statement of a hosted dump must be one of these. */
const skippedKinds = {
  view: /^CREATE (OR REPLACE )?(ALGORITHM=\S+ )?(DEFINER=\S+ )?(SQL SECURITY \w+ )?VIEW /,
  trigger: /^CREATE (OR REPLACE )?(DEFINER=\S+ )?TRIGGER /,
  function: /^CREATE (OR REPLACE )?(DEFINER=\S+ )?FUNCTION /,
  procedure: /^CREATE (DEFINER=\S+ )?PROCEDURE /,
  policy: /^CREATE POLICY /,
} as const;

type SkippedKind = keyof typeof skippedKinds | "other";

function skippedKind(statement: string): SkippedKind {
  const found = Object.entries(skippedKinds).find(([, pattern]) => pattern.test(statement));
  return found ? (found[0] as SkippedKind) : "other";
}

// Indexes count as the model keeps them: every index except a one-column primary key, and except a
// one-column unique key, which becomes the column's unique flag. A composite primary key is an
// index of kind primary.
const hostedDumps: HostedDump[] = [
  {
    provider: "Supabase",
    dialect: "postgresql",
    dialectName: "PostgreSQL",
    dump: supabaseDump,
    expected: { tables: 4, columns: 19, relationships: 5, indexes: 3 },
    skippedKinds: { function: 1, trigger: 1, policy: 2 },
    // members.id refers to auth.users, a table in a schema the Supabase CLI leaves out.
    expectedWarnings: [
      {
        pattern: / refers to table auth\.users, which is not defined; it was not imported$/,
        count: 1,
      },
    ],
  },
  {
    provider: "Neon",
    dialect: "postgresql",
    dialectName: "PostgreSQL",
    dump: neonDump,
    expected: { tables: 3, columns: 14, relationships: 3, indexes: 3 },
    skippedKinds: {},
    expectedWarnings: [],
  },
  {
    provider: "RDS PostgreSQL",
    dialect: "postgresql",
    dialectName: "PostgreSQL",
    dump: rdsPostgresqlDump,
    expected: { tables: 3, columns: 14, relationships: 2, indexes: 3 },
    skippedKinds: { view: 1 },
    expectedWarnings: [],
  },
  {
    provider: "PlanetScale",
    dialect: "mysql",
    dialectName: "MySQL",
    dump: planetscaleDump,
    expected: { tables: 4, columns: 18, relationships: 3, indexes: 3 },
    skippedKinds: {},
    expectedWarnings: [],
  },
  {
    provider: "RDS MySQL",
    dialect: "mysql",
    dialectName: "MySQL",
    dump: rdsMysqlDump,
    expected: { tables: 3, columns: 15, relationships: 2, indexes: 2 },
    // The view twice: mysqldump's stand-in and the final view.
    skippedKinds: { view: 2, trigger: 1, procedure: 1 },
    expectedWarnings: [{ pattern: /: ON UPDATE CURRENT_TIMESTAMP is not kept$/, count: 2 }],
  },
];

function bytesOf(text: string): ArrayBuffer {
  return new TextEncoder().encode(text).buffer as ArrayBuffer;
}

async function documentOf(client: CoreClient): Promise<Diagram> {
  const { bytes } = await client.request("serialize", { format: "dbtablesketch" });
  return JSON.parse(new TextDecoder().decode(bytes)) as Diagram;
}

describe.each(hostedDumps)(
  "hosted database dump: $provider",
  ({
    provider,
    dialect,
    dialectName,
    dump,
    expected,
    skippedKinds: expectedSkippedKinds,
    expectedWarnings,
  }) => {
    test(`DB-03.1 a ${provider} schema dump imports as ${dialectName}`, async () => {
      expect(dump.length, provider).toBeGreaterThan(0);
      const client = new CoreClient(inProcessTransport(createTypescriptCore()));
      await client.request("new", { name: "Hosted dump", dialect });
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
    });
  },
);
