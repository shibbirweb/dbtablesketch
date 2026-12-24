// Checks in the Issues panel (CO-20.6, CO-20.7): the shared fixture `checks` (../../../../../../../
// packages/core-protocol/fixtures/issues/) has every case; here each issue goes with its fix, and
// no real script has a check listed.
import { readdirSync, readFileSync } from "node:fs";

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

const sqlFixturesFolder = new URL("../import/sql/fixtures/", import.meta.url);

async function openedCore(bytes: ArrayBuffer, name?: string) {
  const client = new CoreClient(inProcessTransport(createTypescriptCore()));
  await client.request("open", { bytes, name });
  const apply = (...ops: Operation[]) =>
    client.request("apply", { label: "Edit", merge_key: null, ops });
  const errors = async () => (await client.request("validate", {})).errors;
  return { client, apply, errors };
}

/** The blog with two checks: `k-email` on `users.email` and `k-users` on `users`. */
function blogWithChecks(emailCheckName: string | null): Diagram {
  const diagram = blogDiagram();
  const users = diagram.schema.tables[0]!;
  users.columns[1]!.checks.push({ id: "k-email", name: emailCheckName, expression: "email <> ''" });
  users.checks.push({ id: "k-users", name: "has_email", expression: "email <> ''" });
  return diagram;
}

describe("issues of checks", () => {
  test("CO-20.7 a check without an expression is an error until it has one", async () => {
    const { apply, errors } = await openedCore(encodeDocument(blogWithChecks(null)));
    expect(await errors()).toEqual([]);
    await apply({ op: "check.update", id: "k-email", set: { expression: "  " } });
    expect(await errors()).toEqual([
      {
        code: "empty_check",
        message: "A check of table users has no expression",
        object_ids: ["t-users", "c-users-email", "k-email"],
      },
    ]);
    // A file with an empty expression would not open again.
    await expect(
      apply({ op: "check.update", id: "k-email", set: { expression: "" } }),
    ).rejects.toMatchObject({ code: "invalid_op" });
    await apply({ op: "check.update", id: "k-email", set: { expression: "email <> 'x'" } });
    expect(await errors()).toEqual([]);
  });

  test("CO-20.7 two checks of one table with the same name are an error until one is renamed", async () => {
    const { apply, errors } = await openedCore(encodeDocument(blogWithChecks("Has_Email")));
    expect(await errors()).toEqual([
      {
        code: "duplicate_check_name",
        message: "Table users has 2 checks named Has_Email",
        object_ids: ["t-users", "k-email", "k-users"],
      },
    ]);
    await apply({ op: "check.update", id: "k-email", set: { name: "email_is_set" } });
    expect(await errors()).toEqual([]);
  });

  test("CO-20.5 a check without an expression in a script is left out", async () => {
    const script = "CREATE TABLE a (id int CHECK (), CHECK (( )), CHECK (id > 0));";
    const { client } = await openedCore(new TextEncoder().encode(script).buffer, "a.sql");
    const saved = await client.request("serialize", { format: "dbtablesketch" });
    const [table] = decodeDocument(saved.bytes).schema.tables;
    expect(table!.columns[0]!.checks).toEqual([]);
    expect(table!.checks.map((check) => check.expression)).toEqual(["id > 0"]);
  });

  // Pagila's only check is a domain's, which the import skips (IM-05.5).
  const scripts = readdirSync(sqlFixturesFolder, { recursive: true, encoding: "utf8" })
    .filter((path) => path.endsWith(".sql") && !path.includes("pagila"))
    .filter((path) => /\bcheck\s*\(/i.test(readFileSync(new URL(path, sqlFixturesFolder), "utf8")));

  test.each(scripts)("CO-20.6 no check of %s is listed", async (path) => {
    const bytes = new Uint8Array(readFileSync(new URL(path, sqlFixturesFolder))).buffer;
    const { client } = await openedCore(bytes, "script.sql");
    const saved = await client.request("serialize", { format: "dbtablesketch" });
    const { tables } = decodeDocument(saved.bytes).schema;
    const owners = tables.flatMap((table) => [table, ...table.columns]);
    expect(owners.some((owner) => owner.checks.length > 0)).toBe(true);
    const { errors, warnings } = await client.request("validate", {});
    const checkIssues = [...errors, ...warnings].filter((issue) => issue.code.includes("check"));
    expect(checkIssues).toEqual([]);
  });
});
