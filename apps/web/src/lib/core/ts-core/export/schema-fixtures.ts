// The scripts with tables in several schemas and what the core reads from and writes for them
// (packages/core-protocol/fixtures/schemas/), for the tests of DB-09.4 to DB-09.7.
import { readFileSync } from "node:fs";

const fixturesFolder = new URL(
  "../../../../../../../packages/core-protocol/fixtures/schemas/",
  import.meta.url,
);

export const schemaFixtureDialects = ["postgresql", "sqlserver"] as const;

export type SchemaFixtureDialect = (typeof schemaFixtureDialects)[number];

export function schemaFixtureFile(fileName: string): URL {
  return new URL(fileName, fixturesFolder);
}

export function schemaFixtureScript(dialect: SchemaFixtureDialect): string {
  return readFileSync(schemaFixtureFile(`${dialect}.sql`), "utf8");
}
