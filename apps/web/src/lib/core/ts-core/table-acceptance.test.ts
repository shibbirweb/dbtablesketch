// Table criteria the core carries (01-canvas-editor.md, TB): what duplicating, deleting,
// renaming and locking do to the document and to SQL export, through messages only. The editor's side of
// the same criteria is in apps/web/tests/e2e/tables.spec.ts.
import { tableColorPalette, type Diagram, type Operation } from "@dbtablesketch/core-protocol";
import {
  blogDiagram,
  blogDiagramWithEverything,
  blogDiagramWithGroupAndNote,
  encodeDocument,
  inProcessTransport,
  sameJson,
  withoutMeta,
} from "@dbtablesketch/core-protocol/conformance";
import { describe, expect, test } from "vitest";

import { CoreClient, CoreRequestError } from "../core-client";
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

  /** Whether each table is locked, by id, in the saved layout, the index and the render data. */
  async function lockedStates(client: CoreClient) {
    const document = await documentOf(client);
    const { entries } = await client.request("index.get", {});
    const { render } = await client.request("render.get", { scope: "all", detail: "full" });
    const tableIds = document.schema.tables.map((table) => table.id);
    const byId = <Entry extends { id: string; locked?: boolean }>(list: Entry[]) =>
      Object.fromEntries(
        list
          .filter((entry) => tableIds.includes(entry.id))
          .map((entry) => [entry.id, entry.locked]),
      );
    return {
      saved: Object.fromEntries(tableIds.map((id) => [id, document.layout.tables[id]?.locked])),
      index: byId(entries),
      render: byId(render.filter((entry) => entry.kind === "table")),
    };
  }

  test("TB-14.1 locking tables is one undo step, saved in the layout and carried by the index and render data", async () => {
    const client = await openedCore(blogDiagram());
    const unlocked = { "t-users": false, "t-posts": false };
    expect(await lockedStates(client)).toEqual({
      saved: unlocked,
      index: unlocked,
      render: unlocked,
    });
    await apply(client, [{ op: "layout.lock", ids: ["t-users", "t-posts"], locked: true }]);
    const locked = { "t-users": true, "t-posts": true };
    expect(await lockedStates(client)).toEqual({ saved: locked, index: locked, render: locked });
    await client.request("undo", {});
    expect((await lockedStates(client)).saved).toEqual(unlocked);
    await client.request("redo", {});
    expect((await lockedStates(client)).saved).toEqual(locked);
    await apply(client, [{ op: "layout.lock", ids: ["t-users"], locked: false }]);
    const usersUnlocked = { "t-users": false, "t-posts": true };
    expect(await lockedStates(client)).toEqual({
      saved: usersUnlocked,
      index: usersUnlocked,
      render: usersUnlocked,
    });
  });

  test("TB-14.1 locking changes only the layout, never the schema", async () => {
    const client = await openedCore(blogDiagram());
    const before = await documentOf(client);
    const changes: boolean[] = [];
    const stopListening = client.on("changed", (changed) => changes.push(changed.schema_changed));
    await apply(client, [{ op: "layout.lock", ids: ["t-users"], locked: true }]);
    stopListening();
    expect(changes).toEqual([false]);
    expect((await documentOf(client)).schema).toEqual(before.schema);
  });

  test("TB-14.1 only tables can be locked: a group, a note or a relationship is refused", async () => {
    const client = await openedCore(blogDiagramWithGroupAndNote());
    for (const id of ["g-content", "n-todo", "r-user-posts"]) {
      const failure = await apply(client, [{ op: "layout.lock", ids: [id], locked: true }]).catch(
        (error: unknown) => error,
      );
      expect(failure, id).toBeInstanceOf(CoreRequestError);
      expect((failure as CoreRequestError).code, id).toBe("invalid_op");
    }
  });

  test("TB-14.1 a locked table is saved and opens again locked", async () => {
    const client = await openedCore(blogDiagram());
    await apply(client, [{ op: "layout.lock", ids: ["t-posts"], locked: true }]);
    const reopened = await openedCore(await documentOf(client));
    const locked = { "t-users": false, "t-posts": true };
    expect(await lockedStates(reopened)).toEqual({ saved: locked, index: locked, render: locked });
  });

  test("TB-14.1 copies of a locked table are not locked: duplicate and paste", async () => {
    const client = await openedCore();
    const postsId = (await documentOf(client)).schema.tables[1]!.id;
    await apply(client, [{ op: "layout.lock", ids: [postsId], locked: true }]);
    const { after } = await duplicatePosts(client);
    expect(after.layout.tables[postsId]!.locked).toBe(true);
    expect(after.layout.tables["posts-copy"]!.locked).toBe(false);

    const { json } = await client.request("clipboard.copy", { ids: [postsId] });
    await apply(client, [{ op: "objects.paste", json, position: { x: 1000, y: 500 } }]);
    const pasted = await documentOf(client);
    const pastedIds = Object.keys(pasted.layout.tables).filter(
      (tableId) => !(tableId in after.layout.tables),
    );
    expect(pastedIds).toHaveLength(1);
    expect(pasted.layout.tables[pastedIds[0]!]!.locked).toBe(false);
    expect((await lockedStates(client)).index[pastedIds[0]!]).toBe(false);
  });
});
