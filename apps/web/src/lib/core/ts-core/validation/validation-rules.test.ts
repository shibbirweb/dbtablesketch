// Schema issues (EX-12.1, 03-import-export.md): the core reports each issue code with the ids of
// the objects involved, the table first or right after the relationship, after the change that
// causes it, and clears it after the fix. Codes the operations refuse to create start from a file
// that is opened. The editor's side (the Issues panel, badges, export) is in
// apps/web/tests/e2e/issues-schema.spec.ts.
import type {
  Diagram,
  Issue,
  IssueList,
  Operation,
  Relationship,
} from "@dbtablesketch/core-protocol";
import {
  blogDiagram,
  encodeDocument,
  inProcessTransport,
} from "@dbtablesketch/core-protocol/conformance";
import { describe, expect, test } from "vitest";

import { CoreClient } from "../../core-client";
import { createTypescriptCore } from "../index";
import { validateDocument, validationRules } from "./index";

type Dialect = Diagram["dialect"];

/** The blog (PostgreSQL unless named): users `t-users` (`c-users-id`, `c-users-email`), posts
 * `t-posts` (`c-posts-id`, `c-posts-user` with index `i-posts-user`), `r-user-posts` from posts to
 * users. It has no issues. */
function blogIn(dialect: Dialect = "postgresql"): Diagram {
  const diagram = blogDiagram();
  diagram.dialect = dialect;
  return diagram;
}

/** A core with the diagram open, and every `issues` event it pushes from then on. */
async function openedCore(diagram: Diagram) {
  const client = new CoreClient(inProcessTransport(createTypescriptCore()));
  await client.request("open", { bytes: encodeDocument(diagram) });
  const pushedIssues: IssueList[] = [];
  client.on("issues", (issues) => {
    pushedIssues.push(issues);
  });
  return { client, pushedIssues };
}

function apply(client: CoreClient, ops: Operation[]) {
  return client.request("apply", { label: "Test", merge_key: null, ops });
}

function withCode(issues: IssueList, code: string): Issue[] {
  return [...issues.errors, ...issues.warnings].filter((issue) => issue.code === code);
}

async function validated(client: CoreClient, code: string): Promise<Issue[]> {
  return withCode(await client.request("validate", {}), code);
}

/**
 * Applies the change that causes the issue and checks the core reports it three ways: the `apply`
 * result's `issues_changed`, the pushed `issues` event and `validate`. Returns what `validate` has.
 */
async function issuesAfterChange(
  core: Awaited<ReturnType<typeof openedCore>>,
  code: string,
  ops: Operation[],
): Promise<Issue[]> {
  const result = await apply(core.client, ops);
  expect(result.issues_changed).toBe(true);
  const pushed = core.pushedIssues.at(-1);
  const found = await validated(core.client, code);
  expect(pushed && withCode(pushed, code)).toEqual(found);
  return found;
}

/** Applies the fix and checks the issue is gone from the result, the event and `validate`. */
async function expectClearedBy(
  core: Awaited<ReturnType<typeof openedCore>>,
  code: string,
  ops: Operation[],
) {
  const result = await apply(core.client, ops);
  expect(result.issues_changed).toBe(true);
  expect(withCode(core.pushedIssues.at(-1)!, code)).toEqual([]);
  expect(await validated(core.client, code)).toEqual([]);
}

const longIndexName = "x".repeat(64);

describe("missing_reference", () => {
  test("EX-12.1 missing_reference is reported with the owner's table and id and cleared by pointing it at an object that exists", async () => {
    const diagram = blogIn();
    const [users, posts] = diagram.schema.tables;
    users!.columns[1]!.type = { enum_id: "e-gone", array_dims: 0 };
    posts!.indexes[0]!.parts = [{ column_id: "c-gone", order: "asc" }];
    const core = await openedCore(diagram);
    expect(await validated(core.client, "missing_reference")).toEqual([
      {
        code: "missing_reference",
        message: "Column users.email's enum points to e-gone, which does not exist",
        object_ids: ["t-users", "c-users-email"],
      },
      {
        code: "missing_reference",
        message: "An index of table posts points to c-gone, which does not exist",
        object_ids: ["t-posts", "i-posts-user"],
      },
    ]);
    await expectClearedBy(core, "missing_reference", [
      {
        op: "column.update",
        id: "c-users-email",
        set: { type: { name: "varchar", params: [255], array_dims: 0 } },
      },
      {
        op: "index.update",
        id: "i-posts-user",
        set: { parts: [{ column_id: "c-posts-user", order: "asc" }] },
      },
    ]);
  });

  test("EX-12.1 missing_reference of a relationship names the relationship and its tables, from first, and is cleared by deleting it", async () => {
    const diagram = blogIn();
    diagram.schema.relationships[0]!.to.column_ids = ["c-gone"];
    const core = await openedCore(diagram);
    expect(await validated(core.client, "missing_reference")).toEqual([
      {
        code: "missing_reference",
        message: "A relationship points to c-gone, which does not exist",
        object_ids: ["r-user-posts", "t-posts", "t-users"],
      },
    ]);
    await expectClearedBy(core, "missing_reference", [
      { op: "relationship.delete", id: "r-user-posts" },
    ]);
  });

  test("EX-12.1 missing_reference covers an enum's schema and a table's records columns, and is cleared by fixing both", async () => {
    const diagram = blogIn();
    diagram.schema.enums.push({
      id: "e-status",
      schema_id: "s-gone",
      name: "status",
      values: [{ name: "draft", comment: "" }],
      comment: "",
    });
    diagram.schema.tables[0]!.records = { columns: ["c-users-id", "c-gone"], rows: [[1, "a"]] };
    const core = await openedCore(diagram);
    expect(await validated(core.client, "missing_reference")).toEqual([
      {
        code: "missing_reference",
        message: "Enum status's schema points to s-gone, which does not exist",
        object_ids: ["e-status"],
      },
      {
        code: "missing_reference",
        message: "Table users's records points to c-gone, which does not exist",
        object_ids: ["t-users"],
      },
    ]);
    await expectClearedBy(core, "missing_reference", [
      { op: "enum.update", id: "e-status", set: { schema_id: null } },
      { op: "records.set", table_id: "t-users", records: null },
    ]);
  });
});

describe("duplicate_table_name", () => {
  test("EX-12.1 duplicate_table_name is reported with both tables after a rename in another case and cleared by undo", async () => {
    const core = await openedCore(blogIn());
    const found = await issuesAfterChange(core, "duplicate_table_name", [
      { op: "table.update", id: "t-posts", set: { name: "Users" } },
    ]);
    expect(found).toEqual([
      {
        code: "duplicate_table_name",
        message: "2 tables are named users",
        object_ids: ["t-users", "t-posts"],
      },
    ]);
    await core.client.request("undo", {});
    expect(await validated(core.client, "duplicate_table_name")).toEqual([]);
  });

  test("EX-12.1 duplicate_table_name is not reported for the same name in two schemas", async () => {
    const core = await openedCore(blogIn());
    await apply(core.client, [
      { op: "schema.add", schema: { id: "s-archive", name: "archive", comment: "" } },
      { op: "table.update", id: "t-posts", set: { name: "users", schema_id: "s-archive" } },
    ]);
    expect(await validated(core.client, "duplicate_table_name")).toEqual([]);
  });
});

describe("duplicate_column_name", () => {
  test("EX-12.1 duplicate_column_name is reported with the table and both columns and cleared by renaming one", async () => {
    const core = await openedCore(blogIn());
    const found = await issuesAfterChange(core, "duplicate_column_name", [
      { op: "column.update", id: "c-users-email", set: { name: "ID" } },
    ]);
    expect(found).toEqual([
      {
        code: "duplicate_column_name",
        message: "Table users has 2 columns named id",
        object_ids: ["t-users", "c-users-id", "c-users-email"],
      },
    ]);
    await expectClearedBy(core, "duplicate_column_name", [
      { op: "column.update", id: "c-users-email", set: { name: "email" } },
    ]);
  });
});

describe("multiple_primary_keys", () => {
  test("EX-12.1 multiple_primary_keys is reported with the table, the flagged column and the primary index and cleared by deleting the index", async () => {
    const diagram = blogIn();
    diagram.schema.tables[0]!.indexes.push({
      id: "i-users-pk",
      name: null,
      kind: "primary",
      method: null,
      parts: [{ column_id: "c-users-email", order: "asc" }],
      comment: "",
    });
    const core = await openedCore(diagram);
    expect(await validated(core.client, "multiple_primary_keys")).toEqual([
      {
        code: "multiple_primary_keys",
        message: "Table users defines its primary key more than once",
        object_ids: ["t-users", "c-users-id", "i-users-pk"],
      },
    ]);
    await expectClearedBy(core, "multiple_primary_keys", [
      { op: "index.delete", id: "i-users-pk" },
    ]);
  });
});

describe("relationship_column_count", () => {
  test("EX-12.1 relationship_column_count is reported with the relationship and its from table and cleared by deleting it", async () => {
    const core = await openedCore(blogIn());
    const found = await issuesAfterChange(core, "relationship_column_count", [
      {
        op: "relationship.add",
        relationship: {
          id: "r-two",
          name: "two",
          kind: "many_to_one",
          from: { table_id: "t-posts", column_ids: ["c-posts-user", "c-posts-id"] },
          to: { table_id: "t-users", column_ids: ["c-users-id"] },
        },
      },
    ]);
    expect(found).toEqual([
      {
        code: "relationship_column_count",
        message: "Relationship two links 2 columns to 1",
        object_ids: ["r-two", "t-posts"],
      },
    ]);
    await expectClearedBy(core, "relationship_column_count", [
      { op: "relationship.delete", id: "r-two" },
    ]);
  });
});

describe("multiple_cascade_paths", () => {
  type CascadingKey = [
    from: string,
    to: string,
    onDelete: Relationship["on_delete"],
    onUpdate?: Relationship["on_update"],
  ];

  /** Tables named by the keys between them, each key named `<from>_<to>_<position>`. */
  function diagramWithKeys(keys: CascadingKey[], dialect: Dialect = "sqlserver"): Diagram {
    const diagram = blogIn(dialect);
    const template = diagram.schema.tables[0]!;
    const relationship = diagram.schema.relationships[0]!;
    const tableNames = [...new Set(keys.flatMap(([from, to]) => [to, from]))];
    diagram.schema.tables = tableNames.map((name) => ({
      ...structuredClone(template),
      id: `t-${name}`,
      name,
      indexes: [],
      columns: [{ ...structuredClone(template.columns[0]!), id: `c-${name}` }],
    }));
    diagram.schema.relationships = keys.map(([from, to, onDelete, onUpdate], position) => ({
      ...structuredClone(relationship),
      id: `r-${from}-${to}-${position}`,
      from: { table_id: `t-${from}`, column_ids: [`c-${from}`] },
      to: { table_id: `t-${to}`, column_ids: [`c-${to}`] },
      on_delete: onDelete,
      on_update: onUpdate ?? null,
    }));
    diagram.layout.tables = {};
    return diagram;
  }

  const cascadeIssues = (keys: CascadingKey[], dialect?: Dialect) =>
    withCode(validateDocument(diagramWithKeys(keys, dialect)), "multiple_cascade_paths").map(
      (issue) => [issue.message, issue.object_ids[0]],
    );

  const twoKeys = (reached: string, start: string) =>
    `${reached} is reached from ${start} by two cascading foreign keys, which SQL Server refuses`;

  test("DB-15.8 two cascading keys between the same tables are an error on SQL Server only, cleared by no action", async () => {
    const keys: CascadingKey[] = [
      ["orders", "users", "cascade"],
      ["orders", "users", "cascade"],
    ];
    const core = await openedCore(diagramWithKeys(keys));
    const { errors } = await core.client.request("validate", {});
    expect(errors).toEqual([
      {
        code: "multiple_cascade_paths",
        message: twoKeys("orders", "users"),
        object_ids: ["r-orders-users-1", "t-orders"],
      },
    ]);
    await expectClearedBy(core, "multiple_cascade_paths", [
      { op: "relationship.update", id: "r-orders-users-1", set: { on_delete: "no_action" } },
    ]);
    for (const dialect of ["postgresql", "mysql", "mariadb", "sqlite"] as const) {
      expect(cascadeIssues(keys, dialect), dialect).toEqual([]);
    }
  });

  test("DB-15.8 a diamond is one error, on the key that closes it, from the nearest table", () => {
    const diamond: CascadingKey[] = [
      ["companies", "countries", "cascade"],
      ["teams", "companies", "cascade"],
      ["offices", "companies", "cascade"],
      ["desks", "teams", "cascade"],
      ["desks", "offices", "cascade"],
      ["lamps", "desks", "cascade"],
    ];
    expect(cascadeIssues(diamond)).toEqual([[twoKeys("desks", "companies"), "r-desks-offices-4"]]);
    // Closed by a key at the top, the table below that comes twice is named.
    const closedAtTheTop = [...diamond.slice(3), ...diamond.slice(0, 3)];
    expect(cascadeIssues(closedAtTheTop)).toEqual([
      [twoKeys("desks", "companies"), "r-offices-companies-5"],
    ]);
  });

  test("DB-15.8 a circle and a table that cascades to itself are one error each", () => {
    expect(
      cascadeIssues([
        ["books", "authors", "cascade"],
        ["pages", "books", "cascade"],
        ["authors", "pages", "cascade"],
        ["categories", "categories", "set_null"],
      ]),
    ).toEqual([
      [
        "authors and pages reach each other by cascading foreign keys, which SQL Server refuses",
        "r-authors-pages-2",
      ],
      [
        "categories is reached from itself by a cascading foreign key, which SQL Server refuses",
        "r-categories-categories-3",
      ],
    ]);
  });

  test("DB-15.8 set null and set default count as cascade does, no action and restrict end a path", () => {
    for (const action of ["cascade", "set_null", "set_default"] as const) {
      expect(
        cascadeIssues([
          ["orders", "users", "cascade"],
          ["orders", "users", action],
        ]),
        action,
      ).toHaveLength(1);
    }
    for (const action of ["no_action", "restrict", null] as const) {
      expect(
        cascadeIssues([
          ["teams", "companies", "cascade"],
          ["desks", "companies", "cascade"],
          ["desks", "teams", action],
          ["teams", "teams", action],
        ]),
        String(action),
      ).toEqual([]);
    }
  });

  test("DB-15.8 set null and set default update the rows they reach, so only update keys go on from there", () => {
    for (const action of ["set_null", "set_default"] as const) {
      expect(
        cascadeIssues([
          ["teams", "companies", action],
          ["desks", "teams", "cascade"],
          ["desks", "companies", "cascade"],
          ["books", "authors", action],
          ["authors", "books", action],
        ]),
        action,
      ).toEqual([]);
      expect(
        cascadeIssues([
          ["teams", "companies", action],
          ["desks", "teams", null, "cascade"],
          ["desks", "companies", "cascade"],
          ["books", "authors", "cascade"],
          ["authors", "books", action],
        ]),
        action,
      ).toEqual([
        [twoKeys("desks", "companies"), "r-desks-companies-2"],
        [
          "authors and books reach each other by cascading foreign keys, which SQL Server refuses",
          "r-authors-books-4",
        ],
      ]);
    }
    // The last key closes a circle that goes through neither of its own tables first.
    expect(
      cascadeIssues([
        ["pages", "books", null, "cascade"],
        ["authors", "books", "cascade"],
        ["books", "pages", null, "set_null"],
      ]),
    ).toHaveLength(1);
    expect(
      cascadeIssues([
        ["authors", "pages", "cascade"],
        ["pages", "books", null, "cascade"],
        ["books", "authors", "set_null"],
      ]),
    ).toEqual([
      [
        "pages is reached from itself by a cascading foreign key, which SQL Server refuses",
        "r-books-authors-2",
      ],
    ]);
  });

  test("DB-15.8 deletes and updates are each followed on their own", () => {
    expect(
      cascadeIssues([
        ["orders", "users", "cascade", null],
        ["orders", "users", null, "cascade"],
      ]),
    ).toEqual([]);
    expect(
      cascadeIssues([
        ["orders", "users", "cascade", "cascade"],
        ["orders", "users", "no_action", "cascade"],
      ]),
    ).toEqual([[twoKeys("orders", "users"), "r-orders-users-1"]]);
  });

  test("DB-15.8 a chain of 2,000 tables is checked quickly, whatever the order of its keys", () => {
    const chain = Array.from({ length: 2000 }, (_, position): CascadingKey => [
      `table_${position + 1}`,
      `table_${position}`,
      "cascade",
    ]);
    for (const keys of [chain, [...chain].reverse()]) {
      const diagram = diagramWithKeys(keys);
      const rule = validationRules.find(
        (candidate) => candidate.code === "multiple_cascade_paths",
      )!;
      const startedAt = performance.now();
      expect(rule.check(diagram)).toEqual([]);
      expect(performance.now() - startedAt).toBeLessThan(200);
    }
  });
});

describe("table_without_primary_key", () => {
  test("EX-12.1 table_without_primary_key is reported with the table, worded as the preview, and cleared by setting a primary key", async () => {
    const core = await openedCore(blogIn());
    const found = await issuesAfterChange(core, "table_without_primary_key", [
      { op: "column.update", id: "c-users-id", set: { primary_key: false } },
    ]);
    expect(found).toEqual([
      {
        code: "table_without_primary_key",
        message: "users has no primary key",
        object_ids: ["t-users"],
      },
    ]);
    await expectClearedBy(core, "table_without_primary_key", [
      { op: "column.update", id: "c-users-id", set: { primary_key: true } },
    ]);
  });
});

describe("foreign_key_type_mismatch", () => {
  test("EX-12.1 foreign_key_type_mismatch is reported with the relationship, the from table and both columns and cleared by matching the type", async () => {
    const core = await openedCore(blogIn());
    const found = await issuesAfterChange(core, "foreign_key_type_mismatch", [
      {
        op: "column.update",
        id: "c-posts-user",
        set: { type: { name: "varchar", params: [36], array_dims: 0 } },
      },
    ]);
    expect(found).toEqual([
      {
        code: "foreign_key_type_mismatch",
        message: "posts.user_id and users.id have different types",
        object_ids: ["r-user-posts", "t-posts", "c-posts-user", "c-users-id"],
      },
    ]);
    await expectClearedBy(core, "foreign_key_type_mismatch", [
      {
        op: "column.update",
        id: "c-posts-user",
        set: { type: { name: "bigint", params: [], array_dims: 0 } },
      },
    ]);
  });

  test("EX-12.1 foreign_key_type_mismatch treats an alias as its type and counts array dimensions", async () => {
    const core = await openedCore(blogIn());
    await apply(core.client, [
      {
        op: "column.update",
        id: "c-posts-user",
        set: { type: { name: "INT8", params: [], array_dims: 0 } },
      },
    ]);
    expect(await validated(core.client, "foreign_key_type_mismatch")).toEqual([]);
    const found = await issuesAfterChange(core, "foreign_key_type_mismatch", [
      {
        op: "column.update",
        id: "c-posts-user",
        set: { type: { name: "bigint", params: [], array_dims: 1 } },
      },
    ]);
    expect(found.map((issue) => issue.object_ids)).toEqual([
      ["r-user-posts", "t-posts", "c-posts-user", "c-users-id"],
    ]);
  });

  test("DB-10.3 a foreign key of int matches an integer key in SQLite, and one of text does not", async () => {
    const core = await openedCore(blogIn("sqlite"));
    const typeUpdate = (id: string, name: string): Operation => ({
      op: "column.update",
      id,
      set: { type: { name, params: [], array_dims: 0 } },
    });
    await apply(core.client, [
      typeUpdate("c-users-id", "integer"),
      typeUpdate("c-posts-user", "int"),
    ]);
    expect(await validated(core.client, "foreign_key_type_mismatch")).toEqual([]);
    const found = await issuesAfterChange(core, "foreign_key_type_mismatch", [
      typeUpdate("c-posts-user", "text"),
    ]);
    expect(found).toEqual([
      {
        code: "foreign_key_type_mismatch",
        message: "posts.user_id and users.id have different types",
        object_ids: ["r-user-posts", "t-posts", "c-posts-user", "c-users-id"],
      },
    ]);
  });
});

describe("relationship_target_not_unique", () => {
  test("EX-12.1 relationship_target_not_unique is reported with the relationship, the to table and its columns and cleared by making the target unique", async () => {
    const core = await openedCore(blogIn());
    const found = await issuesAfterChange(core, "relationship_target_not_unique", [
      { op: "column.update", id: "c-users-id", set: { primary_key: false } },
    ]);
    expect(found).toEqual([
      {
        code: "relationship_target_not_unique",
        message:
          "Relationship user_posts points to columns of users that are not a primary key or unique",
        object_ids: ["r-user-posts", "t-users", "c-users-id"],
      },
    ]);
    await expectClearedBy(core, "relationship_target_not_unique", [
      { op: "column.update", id: "c-users-id", set: { unique: true } },
    ]);
  });
});

describe("optional_mismatch", () => {
  test("EX-12.1 optional_mismatch is reported with the relationship and its from columns and cleared by making the relationship required", async () => {
    const core = await openedCore(blogIn());
    const found = await issuesAfterChange(core, "optional_mismatch", [
      { op: "column.update", id: "c-posts-user", set: { nullable: false } },
    ]);
    expect(found).toEqual([
      {
        code: "optional_mismatch",
        message:
          "Relationship user_posts is optional, but its foreign key in posts is not nullable",
        object_ids: ["r-user-posts", "c-posts-user"],
      },
    ]);
    await expectClearedBy(core, "optional_mismatch", [
      { op: "relationship.update", id: "r-user-posts", set: { from_optional: false } },
    ]);
  });
});

describe("index_name_too_long", () => {
  test("EX-12.1 index_name_too_long is reported with the table and the index and cleared by a shorter name", async () => {
    const core = await openedCore(blogIn());
    const found = await issuesAfterChange(core, "index_name_too_long", [
      { op: "index.update", id: "i-posts-user", set: { name: longIndexName } },
    ]);
    expect(found).toEqual([
      {
        code: "index_name_too_long",
        message: `Index ${longIndexName} in table posts is longer than 63 characters`,
        object_ids: ["t-posts", "i-posts-user"],
      },
    ]);
    await expectClearedBy(core, "index_name_too_long", [
      { op: "index.update", id: "i-posts-user", set: { name: "posts_user_index" } },
    ]);
  });

  test("EX-12.1 index_name_too_long follows the dialect: a 64 character name is too long after MySQL to PostgreSQL and undo clears it", async () => {
    const diagram = blogIn("mysql");
    diagram.schema.tables[1]!.indexes[0]!.name = longIndexName;
    const core = await openedCore(diagram);
    expect(await validated(core.client, "index_name_too_long")).toEqual([]);
    const found = await issuesAfterChange(core, "index_name_too_long", [
      { op: "dialect.change", dialect: "postgresql" },
    ]);
    expect(found.map((issue) => issue.object_ids)).toEqual([["t-posts", "i-posts-user"]]);
    await core.client.request("undo", {});
    expect(await validated(core.client, "index_name_too_long")).toEqual([]);
  });
});

describe("unknown_type", () => {
  test("EX-12.1 unknown_type is reported with the table and the column and cleared by a catalog type", async () => {
    const core = await openedCore(blogIn());
    const found = await issuesAfterChange(core, "unknown_type", [
      {
        op: "column.update",
        id: "c-users-email",
        set: { type: { name: "citext", params: [], array_dims: 0 } },
      },
    ]);
    expect(found.map((issue) => issue.object_ids)).toEqual([["t-users", "c-users-email"]]);
    await expectClearedBy(core, "unknown_type", [
      {
        op: "column.update",
        id: "c-users-email",
        set: { type: { name: "varchar", params: [255], array_dims: 0 } },
      },
    ]);
  });

  test("DB-10.3 a type name SQLite does not list is not an unknown type", async () => {
    const core = await openedCore(blogIn("sqlite"));
    for (const typeName of ["citext", "UNSIGNED BIG INT", "point", "string"]) {
      await apply(core.client, [
        {
          op: "column.update",
          id: "c-users-email",
          set: { type: { name: typeName, params: [], array_dims: 0 } },
        },
      ]);
      expect(await validated(core.client, "unknown_type"), typeName).toEqual([]);
    }
  });

  test("DB-15.2 a type name SQL Server does not have is an unknown type", async () => {
    const core = await openedCore(blogIn("sqlserver"));
    const emailType = (name: string): Operation[] => [
      {
        op: "column.update",
        id: "c-users-email",
        set: { type: { name, params: [], array_dims: 0 } },
      },
    ];
    expect(await validated(core.client, "unknown_type")).toEqual([]);
    const found = await issuesAfterChange(core, "unknown_type", emailType("citext"));
    expect(found).toEqual([
      {
        code: "unknown_type",
        message:
          "users.email uses citext, which is not a SQL Server type; it is kept as a custom type",
        object_ids: ["t-users", "c-users-email"],
      },
    ]);
    await expectClearedBy(core, "unknown_type", emailType("NVARCHAR"));
  });

  test("DB-15.2 a SQL Server foreign key of varchar does not match an nvarchar key, and numeric matches decimal", async () => {
    const core = await openedCore(blogIn("sqlserver"));
    const mismatchesOf = async (keyType: string, targetType: string) => {
      const typeChange = (id: string, name: string): Operation => ({
        op: "column.update",
        id,
        set: { type: { name, params: [50], array_dims: 0 } },
      });
      await apply(core.client, [
        typeChange("c-posts-user", keyType),
        typeChange("c-users-id", targetType),
      ]);
      return (await validated(core.client, "foreign_key_type_mismatch")).length;
    };
    expect(await mismatchesOf("varchar", "nvarchar")).toBe(1);
    expect(await mismatchesOf("national char varying", "nvarchar")).toBe(0);
    expect(await mismatchesOf("numeric", "decimal")).toBe(0);
  });
});

describe("enum_without_values", () => {
  test("EX-12.1 enum_without_values is reported with the table and the column and cleared once a value is added", async () => {
    const core = await openedCore(blogIn("mysql"));
    const found = await issuesAfterChange(core, "enum_without_values", [
      {
        op: "column.update",
        id: "c-users-email",
        set: { type: { name: "enum", params: [], array_dims: 0, values: [] } },
      },
    ]);
    expect(found).toEqual([
      {
        code: "enum_without_values",
        message: "users.email is an enum with no values yet",
        object_ids: ["t-users", "c-users-email"],
      },
    ]);
    await expectClearedBy(core, "enum_without_values", [
      {
        op: "column.update",
        id: "c-users-email",
        set: { type: { name: "enum", params: [], array_dims: 0, values: ["active"] } },
      },
    ]);
  });
});

describe("issues never block", () => {
  test("EX-12.3 apply and an SQL export still succeed on a document with errors", async () => {
    const diagram = blogIn();
    diagram.schema.tables[1]!.name = "USERS";
    const { client } = await openedCore(diagram);
    const before = await client.request("validate", {});
    expect(before.errors.map((issue) => issue.code)).toEqual(["duplicate_table_name"]);
    const result = await apply(client, [
      { op: "column.add", table_id: "t-users", column: { id: "c-users-name", name: "name" } },
    ]);
    expect(result.revision).toBeGreaterThan(0);
    const { bytes } = await client.request("export", { format: "sql", scope: "all", options: {} });
    const sql = new TextDecoder().decode(bytes);
    expect(sql).toContain("CREATE TABLE users (");
    expect(sql).toContain('CREATE TABLE "USERS" (');
    expect(sql).toContain("  name bigint NOT NULL,");
  });
});
