// The names of schemas (DB-09.2) and the schema a pasted table lands in (DB-09.5). The Rust core has
// the same cases (crates/dbtablesketch-core/tests/schema_fixtures.rs).
import type { Diagram, Dialect, Operation } from "@dbtablesketch/core-protocol";
import {
  blogDiagram,
  decodeDocument,
  encodeDocument,
  inProcessTransport,
} from "@dbtablesketch/core-protocol/conformance";
import { describe, expect, test } from "vitest";

import { CoreClient } from "../../core-client";
import { createTypescriptCore } from "../index";

async function openedBlog(dialect: Dialect, schemaNames: string[]) {
  const document: Diagram = { ...blogDiagram(), dialect };
  document.schema.schemas = schemaNames.map((name) => ({ id: `s-${name}`, name, comment: "" }));
  const client = new CoreClient(inProcessTransport(createTypescriptCore()));
  await client.request("open", { bytes: encodeDocument(document) });
  const apply = (...ops: Operation[]) =>
    client.request("apply", { label: "Schemas", merge_key: null, ops });
  const schemas = async () =>
    decodeDocument((await client.request("serialize", { format: "dbtablesketch" })).bytes).schema;
  return { client, apply, schemas };
}

const addSchema = (name: string): Operation => ({
  op: "schema.add",
  schema: { id: "s-new", name, comment: "" },
});

describe("schema names", () => {
  test.each<[Dialect, string, string]>([
    ["postgresql", "core", "The diagram already has a schema named core"],
    ["postgresql", " core ", "The diagram already has a schema named core"],
    [
      "postgresql",
      "public",
      "public is the default schema of PostgreSQL, so no other schema can have its name",
    ],
    ["sqlserver", "CORE", "The diagram already has a schema named core"],
    [
      "sqlserver",
      "DBO",
      "DBO is the default schema of SQL Server, so no other schema can have its name",
    ],
  ])("DB-09.2 %s refuses a new or renamed schema named %j", async (dialect, name, message) => {
    const core = await openedBlog(dialect, ["core", "sales"]);
    const before = await core.schemas();
    const refusal = { code: "conflict", message };
    await expect(core.apply(addSchema(name))).rejects.toMatchObject(refusal);
    await expect(
      core.apply({ op: "schema.update", id: "s-sales", set: { name } }),
    ).rejects.toMatchObject(refusal);
    expect(await core.schemas()).toEqual(before);
    core.client.close();
  });

  test.each<[Dialect, string]>([
    ["postgresql", "Core"],
    ["postgresql", "dbo"],
    ["postgresql", "Public"],
    ["sqlserver", "public"],
  ])("DB-09.2 %s takes a schema named %s beside core", async (dialect, name) => {
    const core = await openedBlog(dialect, ["core"]);
    await core.apply(addSchema(name));
    expect((await core.schemas()).schemas.map((namespace) => namespace.name)).toEqual([
      "core",
      name,
    ]);
    core.client.close();
  });

  test("DB-09.2 a schema keeps its own name in another case, and its comment changes", async () => {
    const core = await openedBlog("sqlserver", ["core"]);
    await core.apply({ op: "schema.update", id: "s-core", set: { name: "Core" } });
    await core.apply({ op: "schema.update", id: "s-core", set: { comment: "Main" } });
    expect((await core.schemas()).schemas).toEqual([
      { id: "s-core", name: "Core", comment: "Main" },
    ]);
    core.client.close();
  });
});

describe("pasted schemas", () => {
  async function pastedInto(dialect: Dialect, copiedSchema: string, schemaNames: string[]) {
    const from = await openedBlog("postgresql", [copiedSchema]);
    await from.apply({
      op: "table.update",
      id: "t-users",
      set: { schema_id: `s-${copiedSchema}` },
    });
    const { json } = await from.client.request("clipboard.copy", { ids: ["t-users"] });
    from.client.close();
    const into = await openedBlog(dialect, schemaNames);
    await into.apply({ op: "objects.paste", json, position: { x: 0, y: 0 } });
    const { schemas, tables } = await into.schemas();
    into.client.close();
    const schemaId = tables.at(-1)!.schema_id;
    return {
      schemas: schemas.map(({ name }) => name),
      schemaOfTable: schemas.find(({ id }) => id === schemaId)?.name ?? null,
    };
  }

  test("DB-09.5 a pasted table joins its schema, a new one or the default one", async () => {
    expect(await pastedInto("postgresql", "Core", ["core"])).toEqual({
      schemas: ["core", "Core"],
      schemaOfTable: "Core",
    });
    expect(await pastedInto("sqlserver", "Core", ["core"])).toEqual({
      schemas: ["core"],
      schemaOfTable: "core",
    });
    expect(await pastedInto("sqlserver", "dbo", ["core"])).toEqual({
      schemas: ["core"],
      schemaOfTable: null,
    });
  });
});
