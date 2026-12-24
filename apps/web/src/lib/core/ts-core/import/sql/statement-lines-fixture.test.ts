// The shared statement lines (packages/core-protocol/fixtures/sql-statements/): the line each
// statement of the 25 SQL fixtures starts on, as `splitStatements` cuts them. The Rust core's test
// (crates/dbtablesketch-core/tests/sql_statement_lines.rs) checks its splitter against the same
// file, so both cores read the same statements on the same lines.
import { readFileSync } from "node:fs";

import { describe, expect, test } from "vitest";

import { flavorOfDialect } from "./sql-importer";
import { splitStatements } from "./sql-statements";

type StatementLines = Record<
  string,
  { dialect: "mysql" | "mariadb" | "postgresql" | "sqlite" | "sqlserver"; lines: number[] }
>;

const statementLinesFile = new URL(
  "../../../../../../../../packages/core-protocol/fixtures/sql-statements/statement-lines.json",
  import.meta.url,
);

const fixturesFolder = new URL("./fixtures/", import.meta.url);

describe("shared statement lines", () => {
  test("the statement lines file matches splitStatements on every SQL fixture", () => {
    const statementLines = JSON.parse(readFileSync(statementLinesFile, "utf8")) as StatementLines;
    expect(Object.keys(statementLines)).toHaveLength(25);
    for (const [fixturePath, { dialect, lines }] of Object.entries(statementLines)) {
      const text = readFileSync(new URL(fixturePath, fixturesFolder), "utf8").replace(
        /^\uFEFF/,
        "",
      );
      const statements = splitStatements(text, flavorOfDialect[dialect]);
      expect(
        statements.map((statement) => statement.line),
        fixturePath,
      ).toEqual(lines);
    }
  });

  test("the sandbox line of mariadb-dump is a comment", () => {
    const statements = splitStatements(
      "/*M!999999\\- enable the sandbox mode */ \n/*M!100616 SET NAMES utf8mb4 */;\nSELECT 1;",
      "mysql",
    );
    expect(statements.map((statement) => statement.tokens[0]!.text)).toEqual(["SET", "SELECT"]);
    expect(statements.map((statement) => statement.line)).toEqual([2, 3]);
  });

  test("a PostgreSQL comment holds others, and a MySQL one ends at the first end", () => {
    const text = "/* a /* b */ ; */\nSELECT 1;";
    expect(splitStatements(text, "postgresql").map((statement) => statement.line)).toEqual([2]);
    expect(splitStatements(text, "mysql").map((statement) => statement.line)).toEqual([1]);
  });
});
