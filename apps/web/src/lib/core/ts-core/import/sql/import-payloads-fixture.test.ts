// The shared import payloads (packages/core-protocol/fixtures/sql-import/): what the SQL importer
// gives back for each of the 26 SQL fixtures (dialect, payload, warnings, skipped statements
// and foreign keys to tables outside the input).
// The Rust core's test (crates/dbtablesketch-core/tests/sql_import_payloads.rs) imports the same
// fixtures and compares its result with these files, so both cores read SQL the same way.
// `WRITE_SQL_IMPORT_FIXTURES=1` rewrites the files from this importer.
import { readFileSync, writeFileSync } from "node:fs";

import { describe, expect, test } from "vitest";

import { sqlImporter } from "./sql-importer";

const statementLinesFile = new URL(
  "../../../../../../../../packages/core-protocol/fixtures/sql-statements/statement-lines.json",
  import.meta.url,
);

const importPayloadsFolder = new URL(
  "../../../../../../../../packages/core-protocol/fixtures/sql-import/",
  import.meta.url,
);

const fixturesFolder = new URL("./fixtures/", import.meta.url);

const isWritingFixtures = process.env.WRITE_SQL_IMPORT_FIXTURES === "1";

/** A job that reports nothing: the import runs to its end at once. */
const quietJob = { reportWhenDue: async () => {} } as unknown as Parameters<
  typeof sqlImporter.parse
>[1];

/** The payload file of a fixture: its path with `/` as `-`, then `.json`. */
function importPayloadFileName(fixturePath: string): string {
  return `${fixturePath.replaceAll("/", "-")}.json`;
}

async function importFixture(fixturePath: string): Promise<string> {
  const text = readFileSync(new URL(fixturePath, fixturesFolder), "utf8").replace(/^\uFEFF/, "");
  const parsed = await sqlImporter.parse(
    { text, bytes: new ArrayBuffer(0), dialect: null, diagramDialect: null },
    quietJob,
  );
  const { dialect, payload, warnings, skipped, outside_foreign_keys } = parsed;
  return `${JSON.stringify({ dialect, payload, warnings, skipped, outside_foreign_keys }, null, 1)}\n`;
}

describe("shared import payloads", () => {
  const fixturePaths = Object.keys(
    JSON.parse(readFileSync(statementLinesFile, "utf8")) as Record<string, unknown>,
  );

  test("there is one payload file for each of the 26 SQL fixtures", () => {
    expect(fixturePaths).toHaveLength(26);
  });

  for (const fixturePath of fixturePaths) {
    test(`the payload file of ${fixturePath} matches the SQL importer`, async () => {
      const imported = await importFixture(fixturePath);
      const payloadFile = new URL(importPayloadFileName(fixturePath), importPayloadsFolder);
      if (isWritingFixtures) {
        writeFileSync(payloadFile, imported);
      }
      expect(readFileSync(payloadFile, "utf8")).toBe(imported);
    });
  }
});
