// Relationship and index criteria the core carries (01-canvas-editor.md, RL and IX): foreign keys
// read from SQL, on delete and on update saved and exported, the bend point stored in the
// layout, the one primary key rule and generated index names on export, through messages only.
// The editor's side of the same criteria is in apps/web/tests/e2e/relationships.spec.ts and
// indexes.spec.ts.
import type {
  Diagram,
  Operation,
  ReferentialAction,
  RelationshipRoute,
} from "@dbtablesketch/core-protocol";
import {
  blogDiagram,
  encodeDocument,
  inProcessTransport,
} from "@dbtablesketch/core-protocol/conformance";
import { describe, expect, test } from "vitest";

import { CoreClient } from "../core-client";
import { CoreRequestError } from "../core-client";
import { createTypescriptCore } from "./index";
import { shortenedName } from "./index-names";

type SqlDialect = "mysql" | "postgresql";

function startCore(): CoreClient {
  return new CoreClient(inProcessTransport(createTypescriptCore()));
}

async function openedCore(diagram: Diagram): Promise<CoreClient> {
  const client = startCore();
  await client.request("open", { bytes: encodeDocument(diagram) });
  return client;
}

async function openedSql(sql: string): Promise<CoreClient> {
  const client = startCore();
  await client.request("open", { bytes: new TextEncoder().encode(sql).buffer, format: "sql" });
  return client;
}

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

const referentialActions: ReferentialAction[] = [
  "cascade",
  "restrict",
  "set_null",
  "set_default",
  "no_action",
];

describe("foreign keys from SQL", () => {
  test("RL-06.1 imported foreign keys become many-to-one, or one-to-one on a unique or primary key", async () => {
    const client = await openedSql(`
      CREATE TABLE users (id bigint PRIMARY KEY);
      CREATE TABLE posts (id bigint PRIMARY KEY, user_id bigint REFERENCES users (id));
      CREATE TABLE profiles (id bigint PRIMARY KEY, user_id bigint UNIQUE REFERENCES users (id));
      CREATE TABLE user_settings (user_id bigint PRIMARY KEY REFERENCES users (id));
    `);
    const document = await documentOf(client);
    const kindFrom = (tableName: string) => {
      const table = document.schema.tables.find((candidate) => candidate.name === tableName)!;
      return document.schema.relationships.find(
        (relationship) => relationship.from.table_id === table.id,
      )?.kind;
    };
    expect(document.schema.relationships).toHaveLength(3);
    expect(kindFrom("posts")).toBe("many_to_one");
    expect(kindFrom("profiles")).toBe("one_to_one");
    expect(kindFrom("user_settings")).toBe("one_to_one");
  });
});

describe("on delete and on update", () => {
  test("RL-07.1 on delete and on update take every action and are saved", async () => {
    const client = await openedCore(blogDiagram());
    for (const action of referentialActions) {
      await apply(client, [
        {
          op: "relationship.update",
          id: "r-user-posts",
          set: { on_delete: action, on_update: action },
        },
      ]);
      const saved = (await documentOf(client)).schema.relationships[0]!;
      expect([saved.on_delete, saved.on_update]).toEqual([action, action]);
    }
    await apply(client, [
      { op: "relationship.update", id: "r-user-posts", set: { on_delete: null, on_update: null } },
    ]);
    const cleared = (await documentOf(client)).schema.relationships[0]!;
    expect([cleared.on_delete, cleared.on_update]).toEqual([null, null]);
  });

  for (const dialect of ["mysql", "postgresql"] as const) {
    test(`RL-07.2 SQL export writes ON DELETE and ON UPDATE and import reads them back (${dialect})`, async () => {
      const client = await openedCore(blogIn(dialect));
      await apply(client, [
        {
          op: "relationship.update",
          id: "r-user-posts",
          set: { on_delete: "set_null", on_update: "cascade" },
        },
      ]);
      const sql = await sqlOf(client);
      expect(sql).toMatch(/FOREIGN KEY .* ON DELETE SET NULL ON UPDATE CASCADE;/);
      const reread = (await documentOf(await openedSql(sql))).schema.relationships[0]!;
      expect([reread.on_delete, reread.on_update]).toEqual(["set_null", "cascade"]);
      const reversed = await openedSql(
        sql.replace(
          "ON DELETE SET NULL ON UPDATE CASCADE",
          "ON UPDATE NO ACTION ON DELETE RESTRICT",
        ),
      );
      const reversedRelationship = (await documentOf(reversed)).schema.relationships[0]!;
      expect([reversedRelationship.on_delete, reversedRelationship.on_update]).toEqual([
        "restrict",
        "no_action",
      ]);
    });
  }
});

describe("bend point", () => {
  test("RL-09.2 a bend is saved as layout.relationships[id].bend, one undo step, and null resets it", async () => {
    const client = await openedCore(blogDiagram());
    await apply(client, [{ op: "layout.bend", id: "r-user-posts", bend: { dx: 24, dy: -36 } }]);
    expect((await documentOf(client)).layout.relationships["r-user-posts"]).toEqual({
      bend: { dx: 24, dy: -36 },
    });
    await client.request("undo", {});
    expect((await documentOf(client)).layout.relationships["r-user-posts"]).toBeUndefined();
    await client.request("redo", {});
    await apply(client, [{ op: "layout.bend", id: "r-user-posts", bend: null }]);
    expect((await documentOf(client)).layout.relationships["r-user-posts"]).toBeUndefined();
    // Deleting the relationship takes its layout entry with it.
    await apply(client, [{ op: "layout.bend", id: "r-user-posts", bend: { dx: 1, dy: 2 } }]);
    await apply(client, [{ op: "relationship.delete", id: "r-user-posts" }]);
    expect((await documentOf(client)).layout.relationships).toEqual({});
  });
});

describe("flow direction", () => {
  test("RL-04.2 layout.flow reverses a line's flow as one undo step, kept with its bend and sent in its render data", async () => {
    const client = await openedCore(blogDiagram());
    await apply(client, [{ op: "layout.bend", id: "r-user-posts", bend: { dx: 24, dy: -36 } }]);
    await apply(client, [{ op: "layout.flow", id: "r-user-posts", reversed: true }]);
    expect((await documentOf(client)).layout.relationships["r-user-posts"]).toEqual({
      bend: { dx: 24, dy: -36 },
      flow_reversed: true,
    });
    const { render } = await client.request("render.get", { scope: "all", detail: "full" });
    const line = render.find((data) => data.id === "r-user-posts");
    expect(line?.kind === "relationship" && line.flow_reversed).toBe(true);
    // Resetting the line keeps the reversed flow; one undo step brings the flow back.
    await apply(client, [{ op: "layout.bend", id: "r-user-posts", bend: null }]);
    expect((await documentOf(client)).layout.relationships["r-user-posts"]).toEqual({
      flow_reversed: true,
    });
    await client.request("undo", {});
    await client.request("undo", {});
    expect((await documentOf(client)).layout.relationships["r-user-posts"]).toEqual({
      bend: { dx: 24, dy: -36 },
    });
    // Saved with the diagram, and an entry left with nothing goes.
    await apply(client, [{ op: "layout.flow", id: "r-user-posts", reversed: true }]);
    await apply(client, [{ op: "layout.bend", id: "r-user-posts", bend: null }]);
    await apply(client, [{ op: "layout.flow", id: "r-user-posts", reversed: false }]);
    expect((await documentOf(client)).layout.relationships["r-user-posts"]).toBeUndefined();
  });
});

describe("line shaped by hand", () => {
  const route: RelationshipRoute = {
    from_side: "right",
    to_side: "left",
    vertical_xs: [520, 700],
    horizontal_ys: [340],
  };

  test("RL-12.4 layout.route saves a hand-shaped line as one undo step and sends it in its render data", async () => {
    const client = await openedCore(blogDiagram());
    await apply(client, [{ op: "layout.flow", id: "r-user-posts", reversed: true }]);
    await apply(client, [{ op: "layout.route", id: "r-user-posts", route: { ...route } }]);
    expect((await documentOf(client)).layout.relationships["r-user-posts"]).toEqual({
      route,
      flow_reversed: true,
    });
    const { render } = await client.request("render.get", { scope: "all", detail: "full" });
    const line = render.find((data) => data.id === "r-user-posts");
    expect(line?.kind === "relationship" && line.route).toEqual(route);
    expect(line?.kind === "relationship" && line.bend).toBeNull();
    // One undo step takes the route away and keeps the flow; redo brings it back.
    await client.request("undo", {});
    expect((await documentOf(client)).layout.relationships["r-user-posts"]).toEqual({
      flow_reversed: true,
    });
    await client.request("redo", {});
    expect((await documentOf(client)).layout.relationships["r-user-posts"]?.route).toEqual(route);
  });

  test("RL-12.4 a hand-shaped line round-trips through save and open, in whole numbers", async () => {
    const client = await openedCore(blogDiagram());
    await apply(client, [
      {
        op: "layout.route",
        id: "r-user-posts",
        route: { ...route, vertical_xs: [519.6, 700.2], horizontal_ys: [340.4] },
      },
    ]);
    const saved = await documentOf(client);
    expect(saved.layout.relationships["r-user-posts"]).toEqual({ route });
    const reopened = await openedCore(saved);
    expect((await documentOf(reopened)).layout.relationships["r-user-posts"]).toEqual({ route });
  });

  test("RL-12.6 resetting a hand-shaped line puts it back on its automatic route, as one undo step", async () => {
    for (const reset of [
      { op: "layout.route", id: "r-user-posts", route: null },
      { op: "layout.bend", id: "r-user-posts", bend: null },
    ] satisfies Operation[]) {
      const client = await openedCore(blogDiagram());
      await apply(client, [{ op: "layout.route", id: "r-user-posts", route: { ...route } }]);
      await apply(client, [reset]);
      expect((await documentOf(client)).layout.relationships["r-user-posts"]).toBeUndefined();
      const { render } = await client.request("render.get", { scope: "all", detail: "full" });
      const line = render.find((data) => data.id === "r-user-posts");
      expect(line?.kind === "relationship" && line.route).toBeNull();
      await client.request("undo", {});
      expect((await documentOf(client)).layout.relationships["r-user-posts"]).toEqual({ route });
      // A reversed flow stays when the line is reset.
      await apply(client, [{ op: "layout.flow", id: "r-user-posts", reversed: true }]);
      await apply(client, [reset]);
      expect((await documentOf(client)).layout.relationships["r-user-posts"]).toEqual({
        flow_reversed: true,
      });
    }
  });

  test("RL-12.4 a line has a route or a bend, never both: setting one removes the other", async () => {
    const client = await openedCore(blogDiagram());
    await apply(client, [{ op: "layout.bend", id: "r-user-posts", bend: { dx: 24, dy: -36 } }]);
    await apply(client, [{ op: "layout.route", id: "r-user-posts", route: { ...route } }]);
    expect((await documentOf(client)).layout.relationships["r-user-posts"]).toEqual({ route });
    await client.request("undo", {});
    expect((await documentOf(client)).layout.relationships["r-user-posts"]).toEqual({
      bend: { dx: 24, dy: -36 },
    });
    await client.request("redo", {});
    await apply(client, [{ op: "layout.bend", id: "r-user-posts", bend: { dx: 8, dy: 16 } }]);
    expect((await documentOf(client)).layout.relationships["r-user-posts"]).toEqual({
      bend: { dx: 8, dy: 16 },
    });
  });

  test("RL-12.4 a route that is not one is refused and changes nothing", async () => {
    const client = await openedCore(blogDiagram());
    const brokenRoutes = [
      { ...route, from_side: "top" },
      { ...route, horizontal_ys: [] },
      { ...route, vertical_xs: [520, Number.NaN] },
      { from_side: "right", to_side: "left", vertical_xs: [520] },
    ];
    for (const brokenRoute of brokenRoutes) {
      const refusal = await apply(client, [
        { op: "layout.route", id: "r-user-posts", route: brokenRoute as never },
      ]).catch((error: unknown) => error);
      expect(refusal).toBeInstanceOf(CoreRequestError);
      expect((refusal as CoreRequestError).code).toBe("invalid_op");
    }
    // A route with no vertical run (a straight line between two rows) is one.
    await apply(client, [
      {
        op: "layout.route",
        id: "r-user-posts",
        route: { from_side: "right", to_side: "left", vertical_xs: [], horizontal_ys: [] },
      },
    ]);
    expect((await documentOf(client)).layout.relationships["r-user-posts"]?.route).toEqual({
      from_side: "right",
      to_side: "left",
      vertical_xs: [],
      horizontal_ys: [],
    });
  });
});

describe("one primary key per table", () => {
  test("IX-02.2 a second primary key definition is refused with a message naming the table", async () => {
    const client = await openedCore(blogDiagram());
    const refusal = await apply(client, [
      {
        op: "index.add",
        table_id: "t-users",
        index: {
          id: "i-users-pk",
          name: null,
          kind: "primary",
          method: null,
          parts: [
            { column_id: "c-users-id", order: "asc" },
            { column_id: "c-users-email", order: "asc" },
          ],
          comment: "",
        },
      },
    ]).catch((error: unknown) => error);
    expect(refusal).toBeInstanceOf(CoreRequestError);
    expect((refusal as CoreRequestError).code).toBe("conflict");
    expect((refusal as CoreRequestError).message).toBe(
      "Table users already has a primary key (its column id); a table can have only one",
    );
    expect((await documentOf(client)).schema.tables[0]!.indexes).toEqual([]);
  });
});

describe("generated index names", () => {
  const longColumnNames = [
    "customer_account_reference_number",
    "billing_postal_code_with_extension",
    "shipment_tracking_identifier",
  ];

  async function sqlWithLongIndex(dialect: SqlDialect): Promise<string> {
    const client = await openedCore(blogIn(dialect));
    await apply(client, [
      ...longColumnNames.map((columnName): Operation => ({
        op: "column.add",
        table_id: "t-posts",
        column: { id: `c-${columnName}`, name: columnName },
      })),
      {
        op: "index.add",
        table_id: "t-posts",
        index: {
          id: "i-long",
          name: null,
          kind: "index",
          method: null,
          parts: longColumnNames.map((columnName) => ({
            column_id: `c-${columnName}`,
            order: "asc" as const,
          })),
          comment: "",
        },
      },
    ]);
    return sqlOf(client);
  }

  for (const [dialect, limit] of [
    ["mysql", 64],
    ["postgresql", 63],
  ] as const) {
    test(`IX-05.1 a generated index name over the ${dialect} limit of ${limit} is shortened with a stable hash suffix`, async () => {
      const generated = `posts_${longColumnNames.join("_")}_index`;
      expect(generated.length).toBeGreaterThan(limit);
      const shortened = shortenedName(generated, limit);
      expect(shortened).toHaveLength(limit);
      expect(shortened).toMatch(/^posts_customer_account_.*_[0-9a-f]{8}$/);
      // Stable: the same name every export and every run; a different name hashes differently.
      expect(shortenedName(generated, limit)).toBe(shortened);
      expect(shortenedName(`${generated}2`, limit)).not.toBe(shortened);
      const sql = await sqlWithLongIndex(dialect);
      expect(sql).toContain(shortened);
      expect(sql).not.toContain(generated);
      expect(await sqlWithLongIndex(dialect)).toBe(sql);
    });
  }

  test("IX-05.1 short generated names and names the user gave are written as they are", async () => {
    const client = await openedCore(blogIn("postgresql"));
    await apply(client, [
      {
        op: "index.add",
        table_id: "t-posts",
        index: {
          id: "i-short",
          name: null,
          kind: "unique",
          method: null,
          parts: [
            { column_id: "c-posts-id", order: "asc" },
            { column_id: "c-posts-user", order: "asc" },
          ],
          comment: "",
        },
      },
    ]);
    expect(await sqlOf(client)).toContain(
      "CREATE UNIQUE INDEX posts_id_user_id_unique ON posts (id, user_id);",
    );
  });
});
