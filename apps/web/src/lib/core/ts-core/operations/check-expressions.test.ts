// The checks of a table follow a renamed column (CO-20.6). The Rust core reads the same cases
// (packages/core-protocol/fixtures/check-constraints/expressions.json) in
// crates/dbtablesketch-core/src/operations/check_expressions_tests.rs.
import { readFileSync } from "node:fs";

import type { Diagram, Operation } from "@dbtablesketch/core-protocol";
import {
  blogDiagram,
  decodeDocument,
  encodeDocument,
  inProcessTransport,
} from "@dbtablesketch/core-protocol/conformance";
import { describe, expect, test } from "vitest";

import { CoreClient } from "../../core-client";
import { createTypescriptCore } from "../index";
import { checkWithRenamedColumn, unknownColumnNames } from "./check-expressions";

type ExpressionCases = {
  renames: {
    dialect: Diagram["dialect"];
    table: string;
    expression: string;
    before: string;
    after: string;
    renamed: string;
  }[];
  unknown_names: {
    dialect: Diagram["dialect"];
    table: string;
    columns: string[];
    expression: string;
    unknown_names: string[];
  }[];
};

const cases = JSON.parse(
  readFileSync(
    new URL(
      "../../../../../../../packages/core-protocol/fixtures/check-constraints/expressions.json",
      import.meta.url,
    ),
    "utf8",
  ),
) as ExpressionCases;

/** The blog with a check on `users.email`, one on `users` and one on `posts`. */
function blogWithChecks(): Diagram {
  const diagram = blogDiagram();
  const [users, posts] = diagram.schema.tables;
  const email = users!.columns.find((column) => column.name === "email")!;
  email.checks.push({ id: "k-email", name: null, expression: "email <> 'email'" });
  users!.checks.push({ id: "k-users", name: "email_or_id", expression: "email <> '' OR id > 0" });
  posts!.checks.push({ id: "k-posts", name: null, expression: "email <> ''" });
  return diagram;
}

async function openedCore(diagram: Diagram) {
  const client = new CoreClient(inProcessTransport(createTypescriptCore()));
  await client.request("open", { bytes: encodeDocument(diagram) });
  const apply = (...ops: Operation[]) =>
    client.request("apply", { label: "Edit", merge_key: null, ops });
  const readTables = async () =>
    decodeDocument((await client.request("serialize", { format: "dbtablesketch" })).bytes).schema
      .tables;
  return { client, apply, readTables };
}

describe("checks and their columns", () => {
  test.each(cases.renames)(
    "CO-20.6 $dialect: $before to $after in $expression",
    ({ dialect, table, expression, before, after, renamed }) => {
      expect(checkWithRenamedColumn(dialect, table, expression, before, after)).toBe(renamed);
    },
  );

  test.each(cases.unknown_names)(
    "CO-20.6 $dialect: the unknown columns of $expression",
    ({ dialect, table, columns, expression, unknown_names }) => {
      const checkedTable = { name: table, columns: columns.map((name) => ({ name })) };
      expect(unknownColumnNames(dialect, checkedTable, expression)).toEqual(unknown_names);
    },
  );

  test("CO-20.6 a rename changes the checks of its table in one undo step", async () => {
    const { client, apply, readTables } = await openedCore(blogWithChecks());
    const before = await readTables();
    await apply({ op: "column.update", id: "c-users-email", set: { name: "address" } });
    const [users, posts] = await readTables();
    const address = users!.columns.find((column) => column.name === "address")!;
    expect(address.checks[0]!.expression).toBe("address <> 'email'");
    expect(users!.checks[0]!.expression).toBe("address <> '' OR id > 0");
    expect(posts!.checks[0]!.expression).toBe("email <> ''");
    await client.request("undo", {});
    expect(await readTables()).toEqual(before);
  });

  test("CO-20.6 a name another column has too is kept", async () => {
    const { apply, readTables } = await openedCore(blogWithChecks());
    await apply({ op: "column.update", id: "c-users-id", set: { name: "Email" } });
    await apply({ op: "column.update", id: "c-users-id", set: { name: "number" } });
    const [users] = await readTables();
    expect(users!.checks[0]!.expression).toBe(`email <> '' OR "Email" > 0`);
  });

  test("CO-20.6 deleting a column deletes its checks and lists the table's that names it", async () => {
    const { client, apply, readTables } = await openedCore(blogWithChecks());
    await apply({ op: "column.delete", id: "c-users-email" });
    const [users] = await readTables();
    expect(users!.columns.flatMap((column) => column.checks)).toEqual([]);
    expect(users!.checks.map((check) => check.expression)).toEqual(["email <> '' OR id > 0"]);
    const { warnings } = await client.request("validate", {});
    expect(warnings).toContainEqual({
      code: "check_unknown_column",
      message: "Check email_or_id of table users names email, which is no column of the table",
      object_ids: ["t-users", "k-users"],
    });
    await client.request("undo", {});
    expect((await client.request("validate", {})).warnings).not.toContainEqual(
      expect.objectContaining({ object_ids: ["t-users", "k-users"] }),
    );
  });
});
