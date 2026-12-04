// Column criteria the core carries (01-canvas-editor.md, CO): custom types, what SQL export
// writes for defaults, counters, unsigned, enum and set values, arrays and comments, the column
// order, and deleting a column, through messages only. The editor's side of the same criteria is
// in apps/web/tests/e2e/columns.spec.ts.
import type { Column, ColumnType, Default, Diagram, Operation } from "@dbtablesketch/core-protocol";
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

type SqlDialect = "mysql" | "postgresql";

function startCore(): CoreClient {
  return new CoreClient(inProcessTransport(createTypescriptCore()));
}

async function openedCore(diagram: Diagram): Promise<CoreClient> {
  const client = startCore();
  await client.request("open", { bytes: encodeDocument(diagram) });
  return client;
}

/** The blog in a dialect; users is `t-users` with `c-users-id` and `c-users-email`. */
function blogIn(dialect: SqlDialect): Diagram {
  const diagram = blogDiagram();
  diagram.dialect = dialect;
  return diagram;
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

/** Adds a column to users and returns the SQL of the whole diagram. */
async function sqlWithColumn(dialect: SqlDialect, column: Partial<Column>): Promise<string> {
  const client = await openedCore(blogIn(dialect));
  await apply(client, [
    { op: "column.add", table_id: "t-users", column: { id: "c-new", name: "extra", ...column } },
  ]);
  return sqlOf(client);
}

const textType = (name: string, extra: Partial<ColumnType> = {}): ColumnType =>
  ({ name, params: [], array_dims: 0, ...extra }) as ColumnType;

/** The column's line inside CREATE TABLE, without its indent and trailing comma. */
function columnLine(sql: string, quotedName: string): string {
  const line = sql.split("\n").find((text) => text.trim().startsWith(`${quotedName} `)) ?? "";
  return line.trim().replace(/,$/, "");
}

describe("columns in the core", () => {
  test("CO-03.3 an unknown type name is kept as a custom type and flagged by an unknown_type warning", async () => {
    for (const dialect of ["mysql", "postgresql"] as const) {
      const client = await openedCore(blogIn(dialect));
      await apply(client, [
        { op: "column.update", id: "c-users-email", set: { type: textType("citext") } },
      ]);
      const issues = await client.request("validate", {});
      const warning = issues.warnings.find((issue) => issue.code === "unknown_type");
      expect(warning?.object_ids).toEqual(["t-users", "c-users-email"]);
      expect(warning?.message).toBe(
        `users.email uses citext, which is not a ${dialect === "mysql" ? "MySQL" : "PostgreSQL"} type; it is kept as a custom type`,
      );
      const email = (await documentOf(client)).schema.tables[0]!.columns[1]!;
      expect(email.type).toEqual(textType("citext"));
      expect(await sqlOf(client)).toMatch(/email`? citext NOT NULL/);
    }
  });

  test("CO-05.1 a function default exports unquoted", async () => {
    const now: Default = { kind: "expression", value: "now()" };
    const uuid: Default = { kind: "expression", value: "uuid_generate_v4()" };
    expect(
      columnLine(
        await sqlWithColumn("postgresql", { default: uuid, type: textType("uuid") }),
        "extra",
      ),
    ).toBe("extra uuid NOT NULL DEFAULT uuid_generate_v4()");
    expect(
      columnLine(
        await sqlWithColumn("mysql", {
          default: { kind: "expression", value: "CURRENT_TIMESTAMP" },
          type: textType("timestamp"),
        }),
        "`extra`",
      ),
    ).toBe("`extra` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP");
    expect(
      columnLine(
        await sqlWithColumn("postgresql", { default: now, type: textType("timestamptz") }),
        "extra",
      ),
    ).toBe("extra timestamptz NOT NULL DEFAULT now()");
  });

  test("CO-05.2 a number default exports unquoted and a text default as a quoted string", async () => {
    expect(
      columnLine(
        await sqlWithColumn("mysql", {
          default: { kind: "number", value: 0 },
          type: textType("int"),
        }),
        "`extra`",
      ),
    ).toBe("`extra` int NOT NULL DEFAULT 0");
    expect(
      columnLine(
        await sqlWithColumn("postgresql", {
          default: { kind: "string", value: "pending" },
          type: textType("text"),
        }),
        "extra",
      ),
    ).toBe("extra text NOT NULL DEFAULT 'pending'");
  });

  test("CO-05.3 a value kept as a string exports quoted even when it reads like a function", async () => {
    for (const dialect of ["mysql", "postgresql"] as const) {
      const sql = await sqlWithColumn(dialect, {
        default: { kind: "string", value: "now()" },
        type: textType("text"),
      });
      expect(sql).toContain("DEFAULT 'now()'");
    }
  });

  test("CO-06.1 auto increment exports AUTO_INCREMENT in MySQL", async () => {
    const sql = await sqlWithColumn("mysql", { type: textType("int"), auto_increment: true });
    expect(columnLine(sql, "`extra`")).toBe("`extra` int NOT NULL AUTO_INCREMENT");
  });

  test("CO-06.2 auto increment exports as an identity column in PostgreSQL; SERIAL, BIGSERIAL and identity columns import with the flag", async () => {
    const sql = await sqlWithColumn("postgresql", {
      type: textType("integer"),
      auto_increment: true,
    });
    expect(columnLine(sql, "extra")).toBe(
      "extra integer NOT NULL GENERATED BY DEFAULT AS IDENTITY",
    );

    const client = startCore();
    const dump = [
      "CREATE TABLE a (id serial PRIMARY KEY);",
      "CREATE TABLE b (id bigserial PRIMARY KEY);",
      "CREATE TABLE c (id integer GENERATED ALWAYS AS IDENTITY PRIMARY KEY);",
      "CREATE TABLE d (id integer PRIMARY KEY);",
    ].join("\n");
    await client.request("open", {
      bytes: new TextEncoder().encode(dump).buffer as ArrayBuffer,
      format: "sql",
      name: "Counters",
    });
    const imported = await documentOf(client);
    const idOf = (tableName: string) =>
      imported.schema.tables.find((table) => table.name === tableName)!.columns[0]!;
    expect(imported.dialect).toBe("postgresql");
    expect(["a", "b", "c", "d"].map((name) => idOf(name).auto_increment)).toEqual([
      true,
      true,
      true,
      false,
    ]);
    expect(idOf("a").type).toEqual(textType("integer"));
    expect(idOf("b").type).toEqual(textType("bigint"));
  });

  test("CO-08.1 unsigned exports UNSIGNED in MySQL", async () => {
    const sql = await sqlWithColumn("mysql", { type: textType("bigint"), unsigned: true });
    expect(columnLine(sql, "`extra`")).toBe("`extra` bigint UNSIGNED NOT NULL");
  });

  test("CO-09.2 enum values export as MySQL ENUM(...) inline and as a PostgreSQL CREATE TYPE ... AS ENUM the column uses", async () => {
    const status = { type: textType("enum", { values: ["draft", "published"] }) };
    const mysql = await sqlWithColumn("mysql", status);
    expect(columnLine(mysql, "`extra`")).toMatch(
      /^`extra` ENUM\('draft', 'published'\) NOT NULL$/i,
    );
    const postgresql = await sqlWithColumn("postgresql", status);
    expect(postgresql).toContain("CREATE TYPE users_extra AS ENUM ('draft', 'published');");
    expect(columnLine(postgresql, "extra")).toBe("extra users_extra NOT NULL");
    expect(postgresql.indexOf("CREATE TYPE users_extra")).toBeLessThan(
      postgresql.indexOf("CREATE TABLE users"),
    );
  });

  test("CO-10.1 MySQL SET values export SET(...)", async () => {
    const sql = await sqlWithColumn("mysql", {
      type: textType("set", { values: ["red", "green"] }),
      nullable: true,
    });
    expect(columnLine(sql, "`extra`")).toMatch(/^`extra` SET\('red', 'green'\)$/i);
  });

  test("CO-11.1 PostgreSQL array types are stored as array_dims and shown and exported with their brackets", async () => {
    const client = await openedCore(blogIn("postgresql"));
    await apply(client, [
      {
        op: "column.add",
        table_id: "t-users",
        column: { id: "c-tags", name: "tags", type: textType("text", { array_dims: 1 }) },
      },
      {
        op: "column.add",
        table_id: "t-users",
        column: { id: "c-grid", name: "grid", type: textType("integer", { array_dims: 2 }) },
      },
    ]);
    const users = (await documentOf(client)).schema.tables[0]!;
    expect(users.columns.map((column) => column.type.array_dims)).toEqual([0, 0, 1, 2]);
    const sql = await sqlOf(client);
    expect(columnLine(sql, "tags")).toBe("tags text[] NOT NULL");
    expect(columnLine(sql, "grid")).toBe("grid integer[][] NOT NULL");
    const { render } = await client.request("render.get", {
      scope: { ids: ["t-users"] },
      detail: "full",
    });
    const table = render.find((data) => data.kind === "table");
    expect(table?.kind === "table" && table.columns.map((column) => column.type)).toEqual([
      "bigint",
      "varchar(255)",
      "text[]",
      "integer[][]",
    ]);
  });

  test("CO-12.1 render data carries each column's comment text for its tooltip", async () => {
    const client = await openedCore(blogIn("postgresql"));
    await apply(client, [
      { op: "column.update", id: "c-users-email", set: { comment: "Where we write" } },
    ]);
    const { render } = await client.request("render.get", { scope: "all", detail: "full" });
    const users = render.find((data) => data.kind === "table" && data.id === "t-users");
    expect(users?.kind === "table" && users.columns.map((column) => column.comment)).toEqual([
      "",
      "Where we write",
    ]);
  });

  test("CO-12.2 SQL export writes column comments for MySQL and PostgreSQL", async () => {
    const mysql = await sqlWithColumn("mysql", { comment: "Kept for later", nullable: true });
    expect(columnLine(mysql, "`extra`")).toBe("`extra` bigint COMMENT 'Kept for later'");
    const postgresql = await sqlWithColumn("postgresql", { comment: "Kept for later" });
    expect(postgresql).toContain("COMMENT ON COLUMN users.extra IS 'Kept for later';");
  });

  test("CO-12.3 with comments shown, every comment adds one line to its table's height in the index", async () => {
    const client = await openedCore(blogIn("postgresql"));
    await apply(client, [
      { op: "column.update", id: "c-users-email", set: { comment: "Where we write" } },
      { op: "table.update", id: "t-users", set: { comment: "People" } },
    ]);
    const heightOfUsers = async () =>
      (await client.request("index.get", {})).entries.find((entry) => entry.id === "t-users")!.h;
    expect(await heightOfUsers()).toBe(34 + 2 * 26);
    await client.request("view.set", { show_comments: true });
    expect(await heightOfUsers()).toBe(34 + 2 * 26 + 2 * 18);
    // The choice lasts for the session, across opening another diagram.
    await client.request("open", { bytes: encodeDocument(blogIn("mysql")) });
    expect(await heightOfUsers()).toBe(34 + 2 * 26);
  });

  test("CO-13.1 a moved column keeps its new place in the saved document and in exports", async () => {
    const client = await openedCore(blogIn("postgresql"));
    await apply(client, [{ op: "column.move", id: "c-users-email", index: 0 }]);
    const users = (await documentOf(client)).schema.tables[0]!;
    expect(users.columns.map((column) => column.name)).toEqual(["email", "id"]);
    const sql = await sqlOf(client);
    expect(sql.indexOf("  email varchar(255)")).toBeLessThan(sql.indexOf("  id bigint"));
  });

  test("CO-14.1 deleting a column removes its relationships and its index parts, and an index left with no parts", async () => {
    const diagram = blogDiagramWithEverything();
    const client = await openedCore(diagram);
    // posts.user_id is the foreign key and the only part of posts_user_id_index.
    await apply(client, [{ op: "column.delete", id: "c-posts-user" }]);
    const after = await documentOf(client);
    const posts = after.schema.tables.find((table) => table.id === "t-posts")!;
    expect(posts.columns.map((column) => column.id)).not.toContain("c-posts-user");
    expect(after.schema.relationships).toHaveLength(0);
    expect(posts.indexes.map((index) => index.id)).toEqual(["i-posts-pair"]);
    // Deleting a column of a two-part index keeps the index with the other part.
    await apply(client, [{ op: "column.delete", id: "c-posts-status" }]);
    const pair = (await documentOf(client)).schema.tables
      .find((table) => table.id === "t-posts")!
      .indexes.find((index) => index.id === "i-posts-pair")!;
    expect(pair.parts).toEqual([{ column_id: "c-posts-id", order: "asc" }]);
  });

  test("CO-14.2 undo restores the deleted column, its relationships and its index parts exactly", async () => {
    const client = await openedCore(blogDiagramWithEverything());
    const before = await documentOf(client);
    await apply(client, [{ op: "column.delete", id: "c-posts-user" }]);
    await client.request("undo", {});
    expect(sameJson(withoutMeta(await documentOf(client)), withoutMeta(before))).toBe(true);
  });

  test("CO-18.2 a new column without a type takes the diagram's default column type with its params", async () => {
    const diagram = blogIn("mysql");
    diagram.settings.default_column_type = textType("char", { params: [36] });
    const client = await openedCore(diagram);
    await apply(client, [
      { op: "column.add", table_id: "t-users", column: { id: "c-new", name: "code" } },
    ]);
    const users = (await documentOf(client)).schema.tables[0]!;
    expect(users.columns.at(-1)!.type).toEqual(textType("char", { params: [36] }));
  });
});
