// Checks from a script to the diagram and back to SQL, in every dialect (CO-20.4, CO-20.5). The
// Rust core's test (crates/dbtablesketch-core/tests/check_constraint_fixtures.rs) reads the same
// files; ./sql-on-databases.test.ts runs the exported SQL.
import { readFileSync, writeFileSync } from "node:fs";

import type { Diagram } from "@dbtablesketch/core-protocol";
import { decodeDocument, inProcessTransport } from "@dbtablesketch/core-protocol/conformance";
import { describe, expect, test } from "vitest";

import { CoreClient } from "../../core-client";
import { createTypescriptCore } from "../index";
import {
  checkFixtureDialects,
  checkFixtureFile,
  checkFixtureScript,
} from "./check-constraint-fixtures";

const isWritingFixtures = process.env.WRITE_CHECK_FIXTURES === "1";

/** Every check of the diagram with the table and, when it is on one, the column it belongs to. */
function checksOf(diagram: Diagram) {
  return diagram.schema.tables.flatMap((table) =>
    [...table.columns, table].flatMap((owner) =>
      owner.checks.map(({ name, expression }) => ({
        table: table.name,
        column: owner === table ? null : owner.name,
        name,
        expression,
      })),
    ),
  );
}

async function importAndExport(dialect: Diagram["dialect"]) {
  const client = new CoreClient(inProcessTransport(createTypescriptCore()));
  await client.request("open", { bytes: checkFixtureScript(dialect), name: "products.sql" });
  const saved = await client.request("serialize", { format: "dbtablesketch" });
  const diagram = decodeDocument(saved.bytes);
  const exported = await client.request("export", { format: "sql", scope: "all", options: {} });
  client.close();
  expect(diagram.dialect).toBe(dialect);
  return { checks: checksOf(diagram), exported_sql: new TextDecoder().decode(exported.bytes) };
}

describe("checks in SQL", () => {
  test.each(checkFixtureDialects)(
    "CO-20.4 CO-20.5 the checks of a %s script are read where they stand and written back",
    async (dialect) => {
      const found = await importAndExport(dialect);
      const file = checkFixtureFile(`${dialect}.json`);
      if (isWritingFixtures) {
        writeFileSync(file, `${JSON.stringify(found, null, 2)}\n`);
      }
      expect(found).toEqual(JSON.parse(readFileSync(file, "utf8")));
      expect(found.checks.map(({ column, name }) => [column, name])).toEqual([
        ["price", null],
        ["discount", "positive_discount"],
        ["status", null],
        [null, "discount_below_price"],
        [null, null],
        [null, "max_price_limit"],
      ]);
    },
  );
});
