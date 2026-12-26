// The design preview clears attributes a column's new type cannot have, as the real editor does,
// its fitted width counts MySQL's `unsigned` as the real canvas does (CO-08.1, TB-11.4), and its
// column templates add the shared templates' columns (CO-21.1).
import { describe, expect, test } from "vitest";

import { tableContentWidth } from "./canvas/table-geometry.ts";
import { PreviewDiagram } from "./preview-diagram.svelte.ts";
import { diagramIssues } from "./preview-issues.ts";
import { previewSampleFor } from "./preview-samples.ts";
import { searchedNameOf } from "./searched-name.ts";

function blogDiagram(): PreviewDiagram {
  return new PreviewDiagram(previewSampleFor("blog"));
}

describe("preview Add an id primary key", () => {
  test("EX-12.5 Add an id primary key adds an int unsigned id that counts up on MySQL", () => {
    const diagram = blogDiagram();
    diagram.addPrimaryKey("users");
    expect(diagram.table("users")!.columns[0]).toMatchObject({
      name: "users_id",
      type: "int",
      keyType: "primary",
      isUnsigned: true,
      isAutoIncrement: true,
    });
  });
});

describe("preview attributes on a type change", () => {
  test("CO-08.1 a text type clears auto increment and unsigned, and undo brings them back", () => {
    const diagram = blogDiagram();
    diagram.setColumnType("users", "users.id", "text");
    const column = diagram.column("users", "users.id");
    expect(column?.isAutoIncrement).toBeFalsy();
    expect(column?.isUnsigned).toBeFalsy();
    diagram.undo();
    const restoredColumn = diagram.column("users", "users.id");
    expect(restoredColumn?.type).toBe("int");
    expect(restoredColumn?.isAutoIncrement).toBe(true);
    expect(restoredColumn?.isUnsigned).toBe(true);
  });

  test("CO-08.1 a decimal type keeps unsigned on MySQL but clears auto increment", () => {
    const diagram = blogDiagram();
    diagram.setColumnType("users", "users.id", "decimal(10,2)");
    const column = diagram.column("users", "users.id");
    expect(column?.isAutoIncrement).toBeFalsy();
    expect(column?.isUnsigned).toBe(true);
  });

  test("CO-08.1 another integer type keeps both", () => {
    const diagram = blogDiagram();
    diagram.setColumnType("users", "users.id", "bigint");
    const column = diagram.column("users", "users.id");
    expect(column?.isAutoIncrement).toBe(true);
    expect(column?.isUnsigned).toBe(true);
  });

  test("CO-08.1 an enum type clears both", () => {
    const diagram = blogDiagram();
    diagram.setColumnType("users", "users.id", "enum");
    const column = diagram.column("users", "users.id");
    expect(column?.isAutoIncrement).toBeFalsy();
    expect(column?.isUnsigned).toBeFalsy();
  });
});

describe("preview identity columns", () => {
  function sqlserverBlog(): PreviewDiagram {
    const diagram = blogDiagram();
    diagram.setDialect("sqlserver");
    return diagram;
  }

  test("CO-07.1 CO-07.2 an identity is turned off and on and gets its numbers, each in one undo step", () => {
    const diagram = sqlserverBlog();
    const identityNow = () => diagram.column("users", "users.id")?.identity;
    expect(identityNow()).toEqual({ seed: 1, increment: 1 });
    diagram.setColumnAttributes("users", "users.id", { identity: { seed: 100, increment: 5 } });
    expect(identityNow()).toEqual({ seed: 100, increment: 5 });
    diagram.setColumnAttributes("users", "users.id", { isAutoIncrement: false });
    expect(identityNow()).toBeUndefined();
    diagram.undo();
    expect(identityNow()).toEqual({ seed: 100, increment: 5 });
    diagram.undo();
    expect(identityNow()).toEqual({ seed: 1, increment: 1 });
  });

  test("CO-07.4 a second identity is refused, and a type that cannot count turns the first off", () => {
    const diagram = sqlserverBlog();
    diagram.setColumnType("users", "users.display_name", "int");
    const turnOn = () =>
      diagram.setColumnAttributes("users", "users.display_name", { isAutoIncrement: true });
    expect(turnOn()).toBe(false);
    expect(diagram.column("users", "users.display_name")?.isAutoIncrement).toBeFalsy();
    diagram.setColumnType("users", "users.id", "decimal(10,2)");
    expect(diagram.column("users", "users.id")?.identity).toBeUndefined();
    expect(turnOn()).toBe(true);
  });

  test("CO-07.4 the id template and the key fix keep the table's identity and add a key that does not count", () => {
    const diagram = sqlserverBlog();
    diagram.updateColumn("users", "users.id", { name: "number" });
    diagram.addColumnsFromTemplate("users", "id");
    const addedByTemplate = diagram.table("users")!.columns[0]!;
    expect(addedByTemplate).toMatchObject({ name: "id", type: "int", keyType: "primary" });
    expect(addedByTemplate.isAutoIncrement).toBeFalsy();
    diagram.addPrimaryKey("posts");
    const addedByFix = diagram.table("posts")!.columns[0]!;
    expect(addedByFix).toMatchObject({ name: "posts_id", type: "int", keyType: "primary" });
    expect(addedByFix.isAutoIncrement).toBeFalsy();
    expect(diagram.column("posts", "posts.id")?.identity).toEqual({ seed: 1, increment: 1 });
  });
});

describe("preview fitted width", () => {
  test("TB-11.4 fitting a MySQL table counts unsigned after a number type", () => {
    const diagram = blogDiagram();
    const table = diagram.table("posts")!;
    const signedTable = {
      ...table,
      columns: table.columns.map((column) => ({ ...column, isUnsigned: undefined })),
    };
    expect(tableContentWidth(table, true)).toBeGreaterThan(tableContentWidth(signedTable, true));
    expect(tableContentWidth(table, false)).toBe(tableContentWidth(signedTable, true));
  });
});

describe("preview column templates", () => {
  test("CO-21.1 the preview adds the shared templates' columns: the id key on top taking the primary key, the rest at the bottom", () => {
    const diagram = new PreviewDiagram(previewSampleFor("online-shop"));
    const table = diagram.tables[0]!;
    const oldKeyId = table.columns.find((column) => column.keyType === "primary")!.id;
    diagram.updateColumn(table.id, oldKeyId, { name: "old_key" });
    expect(diagram.addColumnsFromTemplate(table.id, "id")).toBe(1);
    expect(diagram.table(table.id)!.columns[0]).toEqual({
      id: expect.any(String),
      name: "id",
      type: "uuid",
      keyType: "primary",
      isNullable: false,
      defaultValue: "gen_random_uuid()",
    });
    expect(
      diagram.table(table.id)!.columns.find((column) => column.name === "old_key")?.keyType,
    ).toBe("none");
    // The renamed column keeps its id, so the template's id column gets a new one of its own.
    const columnIds = diagram.table(table.id)!.columns.map((column) => column.id);
    expect(new Set(columnIds).size).toBe(columnIds.length);
    expect(columnIds).toContain(oldKeyId);
    expect(diagram.addColumnsFromTemplate(table.id, "softDelete")).toBe(1);
    expect(diagram.table(table.id)!.columns.at(-1)).toEqual({
      id: expect.any(String),
      name: "deleted_at",
      type: "timestamptz",
      keyType: "none",
      isNullable: true,
    });
    expect(diagram.addColumnsFromTemplate(table.id, "softDelete")).toBe(0);
  });

  test("CO-21.1 on MySQL the preview's id key is an unsigned auto-increment int and timestamps default to CURRENT_TIMESTAMP", () => {
    const diagram = blogDiagram();
    const table = diagram.tables.find((candidate) =>
      candidate.columns.every((column) => column.name !== "updated_at"),
    )!;
    diagram.addColumnsFromTemplate(table.id, "timestamps");
    expect(diagram.table(table.id)!.columns.at(-1)).toEqual({
      id: expect.any(String),
      name: "updated_at",
      type: "datetime",
      keyType: "none",
      isNullable: false,
      defaultValue: "CURRENT_TIMESTAMP",
    });
    const oldKeyId = table.columns.find((column) => column.keyType === "primary")!.id;
    diagram.updateColumn(table.id, oldKeyId, { name: "old_key" });
    expect(diagram.addColumnsFromTemplate(table.id, "id")).toBe(1);
    expect(diagram.table(table.id)!.columns[0]).toEqual({
      id: expect.any(String),
      name: "id",
      type: "int",
      keyType: "primary",
      isNullable: false,
      isUnsigned: true,
      isAutoIncrement: true,
    });
    const columnIds = diagram.table(table.id)!.columns.map((column) => column.id);
    expect(new Set(columnIds).size).toBe(columnIds.length);
  });
});

describe("preview line colors", () => {
  test("RL-13.1 a line takes a color as one undo step, and Default clears it", () => {
    const diagram = new PreviewDiagram(previewSampleFor("online-shop"));
    const relationship = diagram.relationships[0];
    if (!relationship) {
      throw new Error("The online shop has relationships");
    }
    const relationshipId = relationship.id;
    const colorOf = () =>
      diagram.relationships.find((candidate) => candidate.id === relationshipId)?.color;
    const stepsBefore = diagram.changeCount;

    diagram.setRelationshipColor(relationshipId, "teal");
    expect(colorOf()).toBe("teal");
    expect(diagram.changeCount).toBe(stepsBefore + 1);

    diagram.setRelationshipColor(relationshipId, "teal");
    expect(diagram.changeCount).toBe(stepsBefore + 1);

    diagram.undo();
    expect(colorOf()).toBeUndefined();
    diagram.redo();
    expect(colorOf()).toBe("teal");

    diagram.setRelationshipColor(relationshipId, null);
    expect(colorOf()).toBeUndefined();
    expect(
      Object.hasOwn(
        diagram.relationships.find((candidate) => candidate.id === relationshipId) ?? {},
        "color",
      ),
    ).toBe(false);
  });
});

describe("preview checks", () => {
  test("CO-20.1 a column's checks are added, changed and removed, each in one undo step, and its fitted table counts the badge", () => {
    const diagram = blogDiagram();
    const checksOf = () => diagram.column("posts", "posts.view_count")?.checks;
    diagram.addCheck("posts", "posts.view_count", { name: null, expression: "view_count >= 0" });
    diagram.addCheck("posts", "posts.view_count", { name: "small", expression: "view_count < 9" });
    const [first, second] = checksOf()!;
    expect(first).toMatchObject({ name: null, expression: "view_count >= 0" });
    diagram.updateCheck("posts", "posts.view_count", first!.id, { name: "not_negative" });
    expect(checksOf()?.map((check) => check.name)).toEqual(["not_negative", "small"]);
    diagram.deleteCheck("posts", "posts.view_count", second!.id);
    expect(checksOf()).toHaveLength(1);
    diagram.undo();
    expect(checksOf()).toHaveLength(2);
    diagram.undo();
    expect(checksOf()?.[0]?.name).toBeNull();
    diagram.undo();
    diagram.undo();
    expect(checksOf()).toBeUndefined();
  });

  test("CO-20.2 a table's own checks are apart from its columns', and a copy has ids of its own", () => {
    const diagram = blogDiagram();
    diagram.addCheck("posts", undefined, { name: "titled", expression: "title <> ''" });
    const [check] = diagram.table("posts")!.checks!;
    expect(diagram.table("posts")!.columns.every((column) => !column.checks)).toBe(true);
    const { tableIds } = diagram.pasteCopies(
      { tables: [diagram.table("posts")!], relationships: [], notes: [] },
      40,
      "Table duplicated",
    );
    const [copiedCheck] = diagram.table(tableIds[0]!)!.checks!;
    expect(copiedCheck).toMatchObject({ name: "titled", expression: "title <> ''" });
    expect(copiedCheck!.id).not.toBe(check!.id);
  });

  test("CO-20.6 CO-20.7 the Issues panel lists a shared name and an unknown column in the core's words", () => {
    const diagram = blogDiagram();
    const checkMessages = () =>
      diagramIssues(diagram)
        .map((issue) => issue.message)
        .filter((message) => message.includes("heck"));
    const before = checkMessages();
    diagram.addCheck("posts", "posts.title", { name: "titled", expression: "title <> 'a = b'" });
    expect(checkMessages()).toEqual(before);
    diagram.addCheck("posts", undefined, { name: "Titled", expression: "headline <> ''" });
    expect(checkMessages()).toEqual([
      ...before,
      "Check Titled of table posts names headline, which is no column of the table",
      "Table posts has 2 checks named titled",
    ]);
  });
});

describe("preview schemas", () => {
  const shop = () => new PreviewDiagram(previewSampleFor("online-shop"));
  const schemaNameOf = (diagram: PreviewDiagram, tableId: string) =>
    diagram.schemaNameOf(diagram.table(tableId)!);

  test("DB-09.1 DB-09.2 tables are put in a new schema, which is renamed and deleted, each in one undo step", () => {
    const diagram = shop();
    expect(diagram.addSchema(["users", "orders"], "core")).toBeNull();
    const [schema] = diagram.schemas;
    expect(diagram.shownNameOf(diagram.table("users")!)).toBe("core.users");
    diagram.setTablesSchema(["orders"], null);
    expect(schemaNameOf(diagram, "orders")).toBeNull();
    expect(diagram.renameSchema(schema!.id, "accounts")).toBeNull();
    expect(schemaNameOf(diagram, "users")).toBe("accounts");
    diagram.deleteSchema(schema!.id);
    expect(diagram.schemas).toHaveLength(0);
    expect(diagram.table("users")!.schemaId).toBeUndefined();
    diagram.undo();
    expect(schemaNameOf(diagram, "users")).toBe("accounts");
    diagram.undo();
    diagram.undo();
    expect(schemaNameOf(diagram, "orders")).toBe("core");
    diagram.undo();
    expect(diagram.schemas).toHaveLength(0);
  });

  test("DB-09.2 a taken name and the default schema's are refused in the core's words", () => {
    const diagram = shop();
    diagram.addSchema([], "core");
    expect(diagram.addSchema([], "core")).toBe("The diagram already has a schema named core");
    expect(diagram.renameSchema(diagram.schemas[0]!.id, "public")).toBe(
      "public is the default schema of PostgreSQL, so no other schema can have its name",
    );
    // PostgreSQL compares schema names as written.
    expect(diagram.addSchema([], "Core")).toBeNull();
    expect(diagram.schemas.map((schema) => schema.name)).toEqual(["core", "Core"]);
  });

  test("DB-09.3 the fitted table counts its schema, and a search reads it only with a dot", () => {
    const diagram = shop();
    diagram.renameTable("users", "a_table_name_that_sets_the_width_of_the_table");
    const table = diagram.table("users")!;
    const plainWidth = tableContentWidth(table);
    diagram.addSchema(["users"], "accounts");
    const schemaName = diagram.schemaNameOf(diagram.table("users")!);
    expect(tableContentWidth(diagram.table("users")!, false, schemaName)).toBeGreaterThanOrEqual(
      plainWidth + 60,
    );
    expect(searchedNameOf(diagram, table, "accounts")).toBe(table.name);
    expect(searchedNameOf(diagram, table, "accounts.")).toBe(`accounts.${table.name}`);
  });

  test("DB-09.4 DB-09.7 a name taken in one schema is an error, and MySQL lists each table outside the default one", () => {
    const diagram = shop();
    const schemaIssues = () =>
      diagramIssues(diagram)
        .filter(({ id }) => /duplicate-table-name|schema-not-exported/.test(id))
        .map(({ severity, message }) => `${severity}: ${message}`);
    diagram.addSchema(["users"], "core");
    diagram.renameTable("orders", "users");
    expect(schemaIssues()).toEqual([]);
    diagram.setTablesSchema(["orders"], diagram.schemas[0]!.id);
    expect(schemaIssues()).toEqual(["error: 2 tables are named core.users"]);
    diagram.setTablesSchema(["orders"], null);
    diagram.setDialect("mysql");
    expect(schemaNameOf(diagram, "users")).toBeNull();
    expect(schemaIssues()).toEqual([
      "error: 2 tables are named users",
      "warning: users is in the schema core, which MySQL does not have; it is exported without it",
    ]);
    diagram.setDialect("postgresql");
    expect(schemaNameOf(diagram, "users")).toBe("core");
  });
});
