// Column actions on PostgreSQL named enums (CO-09.5), against the temporary TypeScript core in a
// real Web Worker: picking enum makes `<table>_<column>` with a unique name, an enum's name links a
// column to it, the values are shared and a name another enum has is refused.
import type { Column, Table } from "@dbtablesketch/core-protocol";
import { afterEach, describe, expect, test } from "vitest";

import blogFileText from "../../../../../packages/file-format/fixtures/valid/blog.dbts.json?raw";
import { startCoreWorker } from "#lib/core";
import { CoreSession } from "#lib/state/core-session.svelte.ts";
import { DiagramEnums } from "#lib/state/diagram-enums.svelte.ts";
import { DiagramIndex } from "#lib/state/diagram-index.svelte.ts";
import { SelectionState } from "#lib/state/selection-state.svelte.ts";
import { TypeCatalogState } from "#lib/state/type-catalog.svelte.ts";

import { ColumnActions } from "./column-actions.svelte.ts";

const sessions: CoreSession[] = [];

afterEach(() => {
  for (const session of sessions.splice(0)) {
    session.close();
  }
});

/** The blog (PostgreSQL) open in a core, with the column actions the Tables list uses. */
async function openBlog() {
  const session = new CoreSession(startCoreWorker());
  sessions.push(session);
  await session.start("test");
  await session.open(new TextEncoder().encode(blogFileText).buffer as ArrayBuffer);
  const namedEnums = new DiagramEnums(session);
  session.onChange((change) => namedEnums.applyChange(change));
  await namedEnums.load();
  const catalog = new TypeCatalogState();
  await catalog.load(session, "postgresql");
  const actions = new ColumnActions({
    session,
    index: new DiagramIndex(),
    selection: new SelectionState(),
    catalog,
    namedEnums,
    isEditable: () => true,
  });
  const table = async (tableName: string): Promise<Table> => {
    const entry = (await session.objectIndex()).find((candidate) => candidate.name === tableName)!;
    const detail = await session.objectDetail(entry.id);
    if (detail.kind !== "table") {
      throw new Error(`${tableName} is not a table`);
    }
    return detail.table;
  };
  const column = (fromTable: Table, columnName: string): Column =>
    fromTable.columns.find((candidate) => candidate.name === columnName)!;
  return { session, namedEnums, actions, table, column };
}

describe("named enums on PostgreSQL", () => {
  test("CO-09.5 picking enum makes a named enum <table>_<column>, a number added while the name is taken, as one undo step", async () => {
    const { session, namedEnums, actions, table, column } = await openBlog();
    const users = await table("users");
    expect(await actions.setColumnType(users, column(users, "email"), "enum")).toBe(true);
    const usersEmail = namedEnums.named("users_email")!;
    expect(usersEmail).toMatchObject({ name: "users_email", values: [], column_count: 1 });
    expect(column(await table("users"), "email").type).toEqual({
      enum_id: usersEmail.id,
      array_dims: 0,
    });
    expect(session.history.undoLabel).toBe("Enum users_email added for users.email");

    // A name another enum has (any case) gets the next free number.
    await session.apply("Rename", [
      { op: "enum.update", id: usersEmail.id, set: { name: "Posts_User_Id" } },
    ]);
    await namedEnums.whenLoaded();
    const posts = await table("posts");
    await actions.setColumnType(posts, column(posts, "user_id"), "enum");
    expect(namedEnums.enums.map((namedEnum) => namedEnum.name)).toEqual([
      "Posts_User_Id",
      "posts_user_id_2",
    ]);

    await session.undo();
    await namedEnums.whenLoaded();
    expect(namedEnums.named("posts_user_id_2")).toBeUndefined();
    expect("name" in column(await table("posts"), "user_id").type).toBe(true);
  });

  test("CO-09.5 an enum's name links a column to it, and its values are shared by every column using it", async () => {
    const { namedEnums, actions, table, column } = await openBlog();
    const users = await table("users");
    await actions.setColumnType(users, column(users, "email"), "enum");
    const usersEmail = namedEnums.named("users_email")!;
    await actions.setEnumValues(users, usersEmail.id, ["work", "home"]);

    const posts = await table("posts");
    const userId = column(posts, "user_id");
    expect(await actions.setColumnType(posts, userId, "USERS_EMAIL")).toBe(true);
    expect(column(await table("posts"), "user_id").type).toEqual({
      enum_id: usersEmail.id,
      array_dims: 0,
    });
    expect(namedEnums.get(usersEmail.id)).toMatchObject({
      values: [
        { name: "work", comment: "" },
        { name: "home", comment: "" },
      ],
      column_count: 2,
    });

    // A plain type unlinks the column again.
    const linkedPosts = await table("posts");
    await actions.setColumnType(linkedPosts, column(linkedPosts, "user_id"), "text");
    await namedEnums.whenLoaded();
    expect(namedEnums.get(usersEmail.id)?.column_count).toBe(1);
  });

  test("CO-09.5 renaming an enum is refused when another enum has the name, ignoring case", async () => {
    const { session, namedEnums, actions, table, column } = await openBlog();
    const users = await table("users");
    await actions.setColumnType(users, column(users, "email"), "enum");
    const posts = await table("posts");
    await actions.setColumnType(posts, column(posts, "user_id"), "enum");
    const usersEmail = namedEnums.named("users_email")!;

    expect(actions.renameEnum(users, usersEmail.id, "Posts_User_Id")).toBe(false);
    expect(actions.renameEnum(users, usersEmail.id, "contact_kind")).toBe(true);
    // Shown at once, and still there once the core's enums are back.
    expect(namedEnums.get(usersEmail.id)?.name).toBe("contact_kind");
    await session.whenEditsSettle();
    await namedEnums.whenLoaded();
    expect(namedEnums.get(usersEmail.id)?.name).toBe("contact_kind");
    expect(session.history.undoLabel).toBe("Enum users_email renamed to contact_kind");
  });
});
