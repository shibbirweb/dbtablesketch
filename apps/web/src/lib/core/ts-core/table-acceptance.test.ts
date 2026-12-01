// Table criteria the core carries (01-canvas-editor.md, TB): what duplicating, deleting and
// renaming do to the document and to SQL export, through messages only. The editor's side of
// the same criteria is in apps/web/tests/e2e/tables.spec.ts.
import { tableColorPalette, type Diagram, type Operation } from "@dbtablesketch/core-protocol";
import {
  blogDiagram,
  blogDiagramWithEverything,
  encodeDocument,
  inProcessTransport,
  sameJson,
  withoutMeta,
} from "@dbtablesketch/core-protocol/conformance";
import { describe, expect, test } from "vitest";

import { CoreClient } from "../core-client";
import { createTypescriptCore } from "./index";

async function openedCore(diagram: Diagram = blogDiagramWithEverything()): Promise<CoreClient> {
  const client = new CoreClient(inProcessTransport(createTypescriptCore()));
  await client.request("open", { bytes: encodeDocument(diagram) });
  return client;
}

async function documentOf(client: CoreClient): Promise<Diagram> {
  const { bytes } = await client.request("serialize", {
    format: "dbtablesketch",
    mark_saved: false,
  });
  return JSON.parse(new TextDecoder().decode(bytes)) as Diagram;
}

async function sqlOf(client: CoreClient): Promise<string> {
  const { bytes } = await client.request("export", { format: "sql", scope: "all", options: {} });
  return new TextDecoder().decode(bytes);
}

function apply(client: CoreClient, ops: Operation[]) {
  return client.request("apply", { label: "Test", merge_key: null, ops });
}

describe("tables in the core", () => {
  test("TB-04.3 a new table takes the next of the 12 colors with auto, and the chosen color otherwise", async () => {
    const client = await openedCore(blogDiagram());
    const added: string[] = [];
    for (let number = 1; number <= 13; number++) {
      const tableId = `t-new-${number}`;
      added.push(tableId);
      await apply(client, [{ op: "table.add", table: { id: tableId, name: `new_${number}` } }]);
    }
    const colors = (await documentOf(client)).schema.tables
      .filter((table) => added.includes(table.id))
      .map((table) => table.color);
    // Never grey: the 12 colors in turn, then round again.
    expect(colors).toEqual([...tableColorPalette.map((color) => color.hex), "#2563eb"]);
    await apply(client, [
      { op: "settings.update", set: { default_table_color: "#7c3aed" } },
      { op: "table.add", table: { id: "t-violet", name: "violet_one" } },
    ]);
    const violet = (await documentOf(client)).schema.tables.find(
      (table) => table.id === "t-violet",
    );
    expect(violet?.color).toBe("#7c3aed");
  });

  test("TB-05.2 SQL export writes the table comment for MySQL and PostgreSQL", async () => {
    for (const dialect of ["mysql", "postgresql"] as const) {
      const diagram = blogDiagram();
      diagram.dialect = dialect;
      const client = await openedCore(diagram);
      const usersId = diagram.schema.tables[0]!.id;
      await apply(client, [
        { op: "table.update", id: usersId, set: { comment: "People who sign in" } },
      ]);
      const sql = await sqlOf(client);
      expect(sql).toContain(
        dialect === "mysql"
          ? "COMMENT='People who sign in'"
          : "COMMENT ON TABLE users IS 'People who sign in';",
      );
    }
  });

  /** Duplicates posts with copy ids; returns the document before and after. */
  async function duplicatePosts(client: CoreClient) {
    const before = await documentOf(client);
    const posts = before.schema.tables[1]!;
    const idMap = Object.fromEntries(
      [
        ...posts.columns,
        ...posts.columns.flatMap((column) => column.checks),
        ...posts.indexes,
        ...posts.checks,
      ].map((object, position) => [object.id, `copy-${position}`]),
    );
    await apply(client, [
      { op: "table.duplicate", id: posts.id, new_id: "posts-copy", id_map: idMap },
    ]);
    return { before, posts, after: await documentOf(client) };
  }

  test("TB-06.1 a duplicate has every column, index, check and attribute with new ids and a unique name", async () => {
    const { before, posts, after } = await duplicatePosts(await openedCore());
    const copy = after.schema.tables.find((table) => table.id === "posts-copy")!;
    expect(copy.name).toBe("posts_copy");
    expect(copy.columns.map((column) => column.name)).toEqual(
      posts.columns.map((column) => column.name),
    );
    expect(copy.columns.map((column) => column.type)).toEqual(
      posts.columns.map((column) => column.type),
    );
    expect(copy.indexes).toHaveLength(posts.indexes.length);
    expect(copy.columns.every((column) => column.id.startsWith("copy-"))).toBe(true);
    expect(after.layout.tables["posts-copy"]!.x).toBeGreaterThan(before.layout.tables[posts.id]!.x);
  });

  test("TB-06.2 duplicating a single table copies none of its relationships", async () => {
    const { before, after } = await duplicatePosts(await openedCore());
    expect(after.schema.relationships).toEqual(before.schema.relationships);
    expect(
      after.schema.relationships.some(
        (relationship) =>
          relationship.from.table_id === "posts-copy" || relationship.to.table_id === "posts-copy",
      ),
    ).toBe(false);
  });

  test("TB-07.1 deleting a table takes its columns, indexes, checks, records and relationships in one undo step", async () => {
    const client = await openedCore();
    const before = await documentOf(client);
    const users = before.schema.tables[0]!;
    await apply(client, [{ op: "table.delete", id: users.id }]);
    const deleted = await documentOf(client);
    expect(deleted.schema.tables.some((table) => table.id === users.id)).toBe(false);
    expect(deleted.layout.tables[users.id]).toBeUndefined();
    expect(
      deleted.schema.relationships.some(
        (relationship) =>
          relationship.from.table_id === users.id || relationship.to.table_id === users.id,
      ),
    ).toBe(false);
    const history = await client.request("undo", {});
    expect(history.revision).toBeGreaterThan(0);
    expect((await documentOf(client)).schema.tables).toHaveLength(before.schema.tables.length);
  });

  test("TB-07.2 undo after deleting a table restores the table, its indexes, checks, records and relationships exactly", async () => {
    const client = await openedCore();
    const before = await documentOf(client);
    await apply(client, [{ op: "table.delete", id: before.schema.tables[0]!.id }]);
    await client.request("undo", {});
    expect(sameJson(withoutMeta(await documentOf(client)), withoutMeta(before))).toBe(true);
  });

  test("TB-09.1 renaming a table keeps its relationships, and SQL export references the new name", async () => {
    const diagram = blogDiagram();
    const client = await openedCore(diagram);
    const usersId = diagram.schema.tables[0]!.id;
    const relationshipCount = diagram.schema.relationships.length;
    await apply(client, [{ op: "table.update", id: usersId, set: { name: "accounts" } }]);
    const after = await documentOf(client);
    expect(after.schema.relationships).toHaveLength(relationshipCount);
    expect(after.schema.relationships[0]!.to.table_id).toBe(usersId);
    const sql = await sqlOf(client);
    expect(sql).toContain("REFERENCES accounts (id)");
    expect(sql).not.toContain("REFERENCES users");
  });
});
