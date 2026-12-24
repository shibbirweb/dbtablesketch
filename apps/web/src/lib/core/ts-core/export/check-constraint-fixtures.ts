// The scripts with checks in every dialect and what the core reads from and writes for them
// (packages/core-protocol/fixtures/check-constraints/), for the tests of CO-20.4 and CO-20.5.
import { readFileSync } from "node:fs";

import type { Diagram } from "@dbtablesketch/core-protocol";

const fixturesFolder = new URL(
  "../../../../../../../packages/core-protocol/fixtures/check-constraints/",
  import.meta.url,
);

export function checkFixtureFile(fileName: string): URL {
  return new URL(fileName, fixturesFolder);
}

export const checkFixtureDialects: readonly Diagram["dialect"][] = [
  "mysql",
  "mariadb",
  "postgresql",
  "sqlite",
  "sqlserver",
];

/** The script of a dialect, as the bytes of a file to open. */
export function checkFixtureScript(dialect: Diagram["dialect"]): ArrayBuffer {
  return new TextEncoder().encode(readFileSync(checkFixtureFile(`${dialect}.sql`), "utf8"))
    .buffer as ArrayBuffer;
}

type CheckRows = {
  accepted_row: string;
  refused_rows: { check: string; row: string }[];
};

export const checkRows = JSON.parse(
  readFileSync(checkFixtureFile("rows.json"), "utf8"),
) as CheckRows;

/** The statement that adds a row of `rows.json` to the fixture's table. */
export function insertProduct(row: string): string {
  return `INSERT INTO products (id, price, discount, max_price, status) VALUES (${row});`;
}
