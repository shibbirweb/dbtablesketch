// Viewing: the light index, the viewport subscription with stubs, `changed.upserted`, one object's
// detail and render data without culling (09-core-interface.md, Viewing).
import type { Operation, RenderData, TableRender } from "../../src/index";
import { type ConformanceSession, expect } from "../conformance-session";
import {
  blogDiagram,
  blogDiagramWithEverything,
  blogDiagramWithGroupAndNote,
  encodeDocument,
} from "../documents";
import type { ConformanceCheck } from "./conformance-check";

const opening = ["open", "open:dbtablesketch"];

async function open(session: ConformanceSession, withExtras = false) {
  const diagram = withExtras ? blogDiagramWithGroupAndNote() : blogDiagram();
  await session.call("open", { bytes: encodeDocument(diagram) });
}

const tableIn = (render: RenderData[], tableId: string) =>
  render.find((data): data is TableRender => data.kind === "table" && data.id === tableId);

/** Covers users (at 0, 0) but not posts (at 360, 0). */
const usersOnly = { x: -50, y: -50, w: 300, h: 200 };

export const viewingChecks: ConformanceCheck[] = [
  {
    name: "render data carries the expressions of a column's own checks, in order, and none of the table's",
    requires: [...opening, "viewport.set", "apply", "op:check.add"],
    covers: { requests: ["viewport.set"], operations: ["check.add"] },
    async run(session) {
      await open(session);
      const checkOf = (id: string, expression: string) => ({ id, name: null, expression });
      await session.call("apply", {
        label: "Checks",
        merge_key: null,
        ops: [
          { op: "check.add", parent_id: "c-users-email", check: checkOf("k-1", "email <> ''") },
          { op: "check.add", parent_id: "c-users-email", check: checkOf("k-2", "id > 0") },
          { op: "check.add", parent_id: "t-users", check: checkOf("k-3", "id > 1") },
        ],
      });
      const { render } = await session.call("viewport.set", {
        rect: usersOnly,
        zoom: 1,
        detail: "full",
      });
      const checks = tableIn(render, "t-users")!.columns.map((column) => column.checks);
      expect(
        JSON.stringify(checks) === JSON.stringify([[], ["email <> ''", "id > 0"]]),
        `the columns' checks are ${JSON.stringify(checks)}`,
      );
    },
  },
  {
    name: "render data carries comment text; view.set with show_comments adds a comment line to the height of tables with comments",
    requires: [
      ...opening,
      "index.get",
      "viewport.set",
      "view.set",
      "apply",
      "op:column.update",
      "op:table.update",
    ],
    covers: { requests: ["view.set", "index.get", "viewport.set"], operations: ["column.update"] },
    async run(session) {
      await open(session);
      await session.call("apply", {
        label: "Comment",
        merge_key: null,
        ops: [
          { op: "column.update", id: "c-users-email", set: { comment: "Where we write" } },
          { op: "table.update", id: "t-users", set: { comment: "People who sign in" } },
        ],
      });
      const heightOf = async (tableId: string) =>
        (await session.call("index.get", {})).entries.find((entry) => entry.id === tableId)!.h;
      const plain = await session.call("viewport.set", {
        rect: usersOnly,
        zoom: 1,
        detail: "full",
      });
      const users = tableIn(plain.render, "t-users")!;
      expect(
        users.comment === "People who sign in" &&
          users.columns[1]?.comment === "Where we write" &&
          users.columns[1]?.has_comment === true &&
          users.columns[0]?.comment === "",
        `comment text is missing: ${JSON.stringify(users)}`,
      );
      // Header 34 and two rows of 26; each comment adds a line of 18 (09-core-interface.md).
      expect((await heightOf("t-users")) === 86 && users.h === 86, "users is not 86 high");

      await session.call("view.set", { show_comments: true });
      expect((await heightOf("t-users")) === 86 + 2 * 18, "comments do not add their lines");
      expect((await heightOf("t-posts")) === 86, "a table without comments grew");
      const shown = await session.call("viewport.set", {
        rect: usersOnly,
        zoom: 1,
        detail: "full",
      });
      expect(
        tableIn(shown.render, "t-users")?.h === 122,
        "render data height differs from the index",
      );
      session.clearMessages();
      await session.call("apply", {
        label: "Comment",
        merge_key: null,
        ops: [{ op: "column.update", id: "c-users-id", set: { comment: "Counts up" } }],
      });
      const change = session.events("changed")[0]!;
      expect(
        change.index.find((entry) => entry.id === "t-users")?.h === 140,
        "changed.index does not follow the shown comments",
      );

      await session.call("view.set", { show_comments: false });
      expect((await heightOf("t-users")) === 86, "hiding comments does not shrink the table");
    },
  },
  {
    name: "index.get lists every table, group and note with its name, position and size",
    requires: [...opening, "index.get"],
    covers: { requests: ["index.get"] },
    async run(session) {
      await open(session, true);
      const { entries } = await session.call("index.get", {});
      expect(entries.length === 4, `got ${entries.length} entries`);
      const users = entries.find((entry) => entry.id === "t-users");
      expect(
        users?.kind === "table" &&
          users.name === "users" &&
          users.x === 0 &&
          users.w === 240 &&
          users.h > 0,
        `users entry is ${JSON.stringify(users)}`,
      );
      expect(
        users?.keys_h === users!.h - 26,
        `users keys_h ${users?.keys_h} is not its height without the email row`,
      );
      const posts = entries.find((entry) => entry.id === "t-posts");
      expect(posts?.group_id === "g-content", "posts is not in its group");
      expect(posts?.keys_h === posts?.h, "every posts column is a key, so keys_h is h");
      const group = entries.find((entry) => entry.id === "g-content");
      expect(
        group?.kind === "group" && group.w === 300 && group.h === 260,
        `group is ${JSON.stringify(group)}`,
      );
      const note = entries.find((entry) => entry.id === "n-todo");
      expect(
        note?.kind === "note" &&
          note.name === "Remember to add tags to posts before the" &&
          note.h === 140,
        `note entry is ${JSON.stringify(note)}`,
      );
    },
  },
  {
    name: "viewport.set renders the rectangle at the asked detail, with relationships and stubs for far ends",
    requires: [...opening, "viewport.set"],
    covers: { requests: ["viewport.set"] },
    async run(session) {
      await open(session);
      const full = await session.call("viewport.set", { rect: usersOnly, zoom: 1, detail: "full" });
      const users = tableIn(full.render, "t-users");
      expect(users !== undefined && !users.stub, "users is not rendered");
      expect(
        users!.columns.length === 2 && users!.column_count === 2,
        "full detail does not list every column",
      );
      expect(
        users!.columns[0]?.primary_key === true && users!.columns[0]?.type === "bigint",
        "column flags or type",
      );
      expect(
        users!.columns[1]?.type === "varchar(255)",
        `email type is ${users!.columns[1]?.type}`,
      );
      expect(users!.relationship_count === 1, "relationship_count");
      const stub = tableIn(full.render, "t-posts");
      expect(stub?.stub === true && stub.columns.length === 0, "posts is not a compact stub");
      const line = full.render.find((data) => data.kind === "relationship");
      expect(
        line?.kind === "relationship" &&
          line.from.column_id === "c-posts-user" &&
          line.to.column_id === "c-users-id",
        "the relationship and its column ends are missing",
      );
      const keys = await session.call("viewport.set", {
        rect: { x: -50, y: -50, w: 900, h: 200 },
        zoom: 0.4,
        detail: "keys",
      });
      const postsKeys = tableIn(keys.render, "t-posts");
      expect(
        postsKeys?.columns.map((column) => column.id).join(",") === "c-posts-id,c-posts-user" &&
          postsKeys.columns[1]?.foreign_key === true,
        "keys detail must list primary and foreign key columns",
      );
      expect(tableIn(keys.render, "t-users")?.columns.length === 1, "users has one key column");
      const compact = await session.call("viewport.set", {
        rect: usersOnly,
        zoom: 0.1,
        detail: "compact",
      });
      expect(
        tableIn(compact.render, "t-users")?.columns.length === 0,
        "compact detail lists columns",
      );
    },
  },
  {
    name: "viewport.set sends a line crossing the rectangle with both its tables outside it, the two tables as stubs (CV-03.3)",
    requires: [...opening, "viewport.set"],
    covers: { requests: ["viewport.set"] },
    async run(session) {
      await open(session);
      // Between users (0 to 240) and posts (from 360), on the line from posts to users.
      const between = await session.call("viewport.set", {
        rect: { x: 280, y: 20, w: 40, h: 20 },
        zoom: 4,
        detail: "full",
      });
      const kinds = between.render.map((data) => `${data.kind}:${data.id}`).join(",");
      expect(
        kinds === "table:t-posts,table:t-users,relationship:r-user-posts",
        `expected both stubs and the line, got ${kinds}`,
      );
      expect(
        tableIn(between.render, "t-posts")?.stub === true &&
          tableIn(between.render, "t-users")?.stub === true,
        "the two tables are not stubs",
      );
      const below = await session.call("viewport.set", {
        rect: { x: 280, y: 400, w: 40, h: 20 },
        zoom: 4,
        detail: "full",
      });
      expect(
        below.render.length === 0,
        `a rectangle away from the line got ${below.render.length}`,
      );
    },
  },
  {
    name: "relationship render data carries the bend point, columns carry indexed, and diagram.summary the line notation",
    requires: [
      ...opening,
      "viewport.set",
      "diagram.summary",
      "apply",
      "op:layout.bend",
      "op:index.add",
      "op:settings.update",
    ],
    covers: {
      requests: ["viewport.set", "diagram.summary", "apply"],
      operations: ["layout.bend", "index.add", "settings.update"],
    },
    async run(session) {
      await open(session);
      const lineIn = (render: RenderData[]) =>
        render.find((data) => data.kind === "relationship" && data.id === "r-user-posts");
      const plain = await session.call("viewport.set", {
        rect: usersOnly,
        zoom: 1,
        detail: "full",
      });
      const plainLine = lineIn(plain.render);
      expect(
        plainLine?.kind === "relationship" && plainLine.bend === null && plainLine.route === null,
        "a new line has a bend or a route",
      );
      expect(
        tableIn(plain.render, "t-users")?.columns.every((column) => column.indexed === false) ===
          true,
        "users has no plain index yet",
      );
      expect(
        (await session.call("diagram.summary", {})).relationship_style === "labels",
        "the summary misses relationship_style",
      );
      session.clearMessages();
      await session.call("apply", {
        label: "Bend and index",
        merge_key: null,
        ops: [
          { op: "layout.bend", id: "r-user-posts", bend: { dx: 12, dy: 36 } },
          {
            op: "index.add",
            table_id: "t-users",
            index: {
              id: "i-users-email",
              name: null,
              kind: "index",
              method: null,
              parts: [{ column_id: "c-users-email", order: "asc" }],
              comment: "",
            },
          },
          { op: "settings.update", set: { relationship_style: "crows_foot" } },
        ],
      });
      const change = session.events("changed")[0]!;
      const upsertedLine = lineIn(change.upserted);
      expect(
        upsertedLine?.kind === "relationship" &&
          upsertedLine.bend?.dx === 12 &&
          upsertedLine.bend.dy === 36,
        "changed.upserted does not carry the new bend",
      );
      expect(
        tableIn(change.upserted, "t-users")?.columns.find((column) => column.id === "c-users-email")
          ?.indexed === true,
        "a one-column plain index does not mark its column indexed",
      );
      expect(
        (await session.call("diagram.summary", {})).relationship_style === "crows_foot",
        "the summary does not follow settings.update",
      );
    },
  },
  {
    name: "after viewport.set, changed carries render data for changed objects on screen only",
    requires: [...opening, "viewport.set", "apply", "op:table.update"],
    covers: { requests: ["viewport.set", "apply"] },
    async run(session) {
      await open(session);
      await session.call("viewport.set", { rect: usersOnly, zoom: 1, detail: "full" });
      const rename = (id: string, name: string) =>
        session.call("apply", {
          label: "Rename",
          merge_key: null,
          ops: [{ op: "table.update", id, set: { name } }],
        });
      session.clearMessages();
      await rename("t-users", "accounts");
      const onScreen = session.events("changed")[0]!;
      expect(
        tableIn(onScreen.upserted, "t-users")?.name === "accounts",
        "the visible table was not upserted",
      );
      session.clearMessages();
      await rename("t-posts", "articles");
      const offScreen = session.events("changed")[0]!;
      expect(offScreen.ids.includes("t-posts"), "changed.ids misses the off-screen table");
      expect(
        !offScreen.upserted.some(
          (data) => data.kind === "table" && data.id === "t-posts" && !data.stub,
        ),
        "an off-screen table was upserted",
      );
    },
  },
  {
    name: "viewport.set refuses an unknown detail or a bad rectangle with invalid_request",
    requires: [...opening, "viewport.set"],
    covers: { errors: ["invalid_request"] },
    async run(session) {
      await open(session);
      await session.refuse(
        "viewport.set",
        { rect: usersOnly, zoom: 1, detail: "huge" as "full" },
        "invalid_request",
      );
      await session.refuse(
        "viewport.set",
        { rect: { x: 0, y: 0, w: -1, h: 1 }, zoom: 1, detail: "full" },
        "invalid_request",
      );
    },
  },
  {
    name: "object.get returns a table, relationship, group or note in full and refuses other ids with not_found",
    requires: [...opening, "object.get"],
    covers: { requests: ["object.get"], errors: ["not_found"] },
    async run(session) {
      await open(session, true);
      const table = await session.call("object.get", { id: "t-users" });
      expect(
        table.object.kind === "table" && table.object.table.columns.length === 2,
        "table detail",
      );
      const relationship = await session.call("object.get", { id: "r-user-posts" });
      expect(
        relationship.object.kind === "relationship" &&
          relationship.object.relationship.on_delete === "cascade",
        "relationship detail",
      );
      const group = await session.call("object.get", { id: "g-content" });
      expect(
        group.object.kind === "group" && group.object.group.name === "Content",
        "group detail",
      );
      const note = await session.call("object.get", { id: "n-todo" });
      expect(note.object.kind === "note" && note.object.note.color === "yellow", "note detail");
      await session.refuse("object.get", { id: "t-missing" }, "not_found");
      await session.refuse("object.get", { id: "c-users-id" }, "not_found");
    },
  },
  {
    name: "enums.get lists every named enum in full with the number of columns using it",
    requires: [...opening, "enums.get", "apply", "op:enum.add", "op:column.update"],
    covers: { requests: ["enums.get", "apply"], operations: ["enum.add", "column.update"] },
    async run(session) {
      await session.call("open", { bytes: encodeDocument(blogDiagramWithEverything()) });
      const before = await session.call("enums.get", {});
      expect(
        JSON.stringify(
          before.enums.map((namedEnum) => [
            namedEnum.id,
            namedEnum.name,
            namedEnum.values.map((value) => value.name),
            namedEnum.column_count,
          ]),
        ) === '[["e-status","post_status",["draft","published"],1],["e-unused","unused",[],0]]',
        `enums before (got ${JSON.stringify(before.enums)})`,
      );
      await session.call("apply", {
        label: "Email kind",
        merge_key: null,
        ops: [
          {
            op: "enum.add",
            enum: {
              id: "e-email-kind",
              schema_id: null,
              name: "users_email",
              values: [{ name: "work", comment: "" }],
              comment: "",
            },
          },
          {
            op: "column.update",
            id: "c-users-email",
            set: { type: { enum_id: "e-email-kind", array_dims: 0 } },
          },
          {
            op: "column.update",
            id: "c-posts-id",
            set: { type: { enum_id: "e-unused", array_dims: 0 } },
          },
        ],
      });
      const after = await session.call("enums.get", {});
      expect(
        JSON.stringify(after.enums.map((namedEnum) => [namedEnum.name, namedEnum.column_count])) ===
          '[["post_status",1],["unused",1],["users_email",1]]',
        `enums after (got ${JSON.stringify(after.enums)})`,
      );
    },
  },
  {
    name: "a table's schema is in the index and the render data outside the default one only, follows a rename and a change of dialect, and schemas.get lists the schemas",
    requires: [
      ...opening,
      "index.get",
      "render.get",
      "schemas.get",
      "undo",
      "apply",
      "op:schema.add",
      "op:schema.update",
      "op:table.update",
      "op:dialect.change",
    ],
    covers: {
      requests: ["schemas.get", "index.get", "render.get"],
      operations: ["schema.update", "dialect.change"],
    },
    async run(session) {
      await open(session);
      const apply = (ops: Operation[]) =>
        session.call("apply", { label: "Schemas", merge_key: null, ops });
      const expectShown = async (step: string, expected: string | null) => {
        const change = session.events("changed").at(-1)!;
        const changed = change.index.find((entry) => entry.id === "t-users");
        const { entries } = await session.call("index.get", {});
        const { render } = await session.call("render.get", { scope: "all", detail: "compact" });
        const shown = [
          changed?.schema_name,
          entries.find((entry) => entry.id === "t-users")?.schema_name,
          tableIn(render, "t-users")?.schema_name,
        ];
        expect(
          shown.every((name) => name === expected),
          `${step}: the schema of users in the change, the index and the render data is ${JSON.stringify(shown)}`,
        );
        expect(
          tableIn(render, "t-posts")?.schema_name === null,
          `${step}: posts is in the default schema`,
        );
      };
      const expectSchemas = async (step: string, expected: unknown) => {
        const found = await session.call("schemas.get", {});
        const listed = found.schemas.map(({ id, name, table_count }) => [id, name, table_count]);
        expect(
          JSON.stringify([found.default_name, listed]) === JSON.stringify(expected),
          `${step}: schemas.get answered ${JSON.stringify(found)}`,
        );
      };
      await expectSchemas("no schema", ["public", []]);
      await apply([
        { op: "schema.add", schema: { id: "s-core", name: "core", comment: "" } },
        { op: "schema.add", schema: { id: "s-empty", name: "empty", comment: "" } },
        { op: "table.update", id: "t-users", set: { schema_id: "s-core" } },
      ]);
      await expectShown("in core", "core");
      await expectSchemas("in core", [
        "public",
        [
          ["s-core", "core", 1],
          ["s-empty", "empty", 0],
        ],
      ]);
      session.clearMessages();
      await apply([{ op: "schema.update", id: "s-core", set: { name: "accounts" } }]);
      await expectShown("renamed", "accounts");
      session.clearMessages();
      await session.call("undo", {});
      await expectShown("rename undone", "core");
      session.clearMessages();
      await apply([{ op: "dialect.change", dialect: "mysql" }]);
      await expectShown("on MySQL", null);
      const onMysql = await session.call("schemas.get", {});
      expect(onMysql.default_name === null, "MySQL has no default schema");
      session.clearMessages();
      await apply([{ op: "dialect.change", dialect: "postgresql" }]);
      await expectShown("back on PostgreSQL", "core");
      session.clearMessages();
      await apply([{ op: "schema.delete", id: "s-core" }]);
      await expectShown("deleted", null);
      await expectSchemas("deleted", ["public", [["s-empty", "empty", 0]]]);
    },
  },
  {
    name: "column render data carries enum values: a named enum's, an inline enum's own, null for other types",
    requires: [...opening, "render.get", "apply", "op:column.add"],
    covers: { requests: ["render.get", "apply"], operations: ["column.add"] },
    async run(session) {
      await session.call("open", { bytes: encodeDocument(blogDiagramWithEverything()) });
      await session.call("apply", {
        label: "Add a size",
        merge_key: null,
        ops: [
          {
            op: "column.add",
            table_id: "t-posts",
            index: 0,
            column: {
              id: "c-posts-size",
              name: "size",
              type: { name: "enum", params: [], array_dims: 0, values: ["small", "large"] },
            },
          },
        ],
      });
      const { render } = await session.call("render.get", {
        scope: { ids: ["t-posts"] },
        detail: "full",
      });
      const columns = tableIn(render, "t-posts")?.columns ?? [];
      const column = (columnId: string) => columns.find((candidate) => candidate.id === columnId);
      expect(
        JSON.stringify(column("c-posts-status")?.enum_values) === '["draft","published"]',
        `a named enum column has its enum's values (got ${JSON.stringify(column("c-posts-status")?.enum_values)})`,
      );
      expect(
        JSON.stringify(column("c-posts-size")?.enum_values) === '["small","large"]' &&
          column("c-posts-size")?.type === "enum('small','large')",
        `an inline enum has its own values and writes them without spaces (got ${column("c-posts-size")?.type})`,
      );
      expect(
        column("c-posts-id")?.enum_values === null,
        "a column of another type has no enum values",
      );
    },
  },
  {
    name: "render.get renders a scope at the asked detail without culling or stubs",
    requires: [...opening, "render.get"],
    covers: { requests: ["render.get"], errors: ["not_found"] },
    async run(session) {
      await open(session, true);
      const all = await session.call("render.get", { scope: "all", detail: "full" });
      const kinds = all.render
        .map((data) => data.kind)
        .sort()
        .join(",");
      expect(kinds === "group,note,relationship,table,table", `scope all rendered ${kinds}`);
      const usersAlone = await session.call("render.get", {
        scope: { ids: ["t-users"] },
        detail: "full",
      });
      expect(
        usersAlone.render.length === 1 &&
          tableIn(usersAlone.render, "t-users")?.columns.length === 2,
        "a one-table scope must render only that table, with no stubs",
      );
      await session.refuse(
        "render.get",
        { scope: { ids: ["t-missing"] }, detail: "full" },
        "not_found",
      );
    },
  },
  {
    name: "table render data names the table's group at every level of detail, stubs included",
    requires: [...opening, "viewport.set", "render.get"],
    covers: { requests: ["viewport.set", "render.get"] },
    async run(session) {
      await open(session, true);
      for (const detail of ["full", "keys", "compact"] as const) {
        const { render } = await session.call("render.get", { scope: "all", detail });
        expect(
          tableIn(render, "t-posts")?.group_id === "g-content",
          `posts has no group_id at ${detail}`,
        );
        expect(tableIn(render, "t-users")?.group_id === null, `users has a group_id at ${detail}`);
      }
      const { render } = await session.call("viewport.set", {
        rect: usersOnly,
        zoom: 1,
        detail: "full",
      });
      const stub = tableIn(render, "t-posts");
      expect(
        stub?.stub === true && stub.group_id === "g-content",
        "a stub must name its group too",
      );
    },
  },
  {
    name: "search finds tables and columns, best matches first, within the limit",
    requires: [...opening, "search"],
    covers: { requests: ["search"] },
    async run(session) {
      await open(session);
      const { matches } = await session.call("search", { query: "user", limit: 10 });
      expect(
        matches[0]?.kind === "table" && matches[0].id === "t-users",
        `first match is ${JSON.stringify(matches[0])}`,
      );
      const userId = matches.find((match) => match.id === "c-posts-user");
      expect(
        userId?.kind === "column" && userId.table_id === "t-posts",
        "the user_id column is not found",
      );
      expect(
        matches.every(
          (match, position) => position === 0 || matches[position - 1]!.score >= match.score,
        ),
        "matches are not ordered by score",
      );
      const dotted = await session.call("search", { query: "users.em", limit: 10 });
      expect(
        dotted.matches[0]?.id === "c-users-email",
        "table.column search does not find users.email",
      );
      const limited = await session.call("search", { query: "i", limit: 1 });
      expect(limited.matches.length === 1, "the limit is not kept");
      const fuzzy = await session.call("search", { query: "psts", limit: 5 });
      expect(fuzzy.matches[0]?.id === "t-posts", "a fuzzy query does not find posts");
      const nothing = await session.call("search", { query: "   ", limit: 5 });
      expect(nothing.matches.length === 0, "an empty query matched something");
      const lettersInOrder = await session.call("search", {
        query: "psts",
        limit: 5,
        match: "contains",
      });
      expect(
        lettersInOrder.matches.length === 0,
        "a contains search matched letters that are only in order",
      );
      const contained = await session.call("search", {
        query: "SER",
        limit: 10,
        match: "contains",
      });
      expect(
        contained.matches.some((match) => match.id === "t-users") &&
          contained.matches.some((match) => match.id === "c-posts-user") &&
          contained.matches.every((match) => match.name.toLowerCase().includes("ser")),
        `a contains search found ${JSON.stringify(contained.matches)}`,
      );
      const dottedContains = await session.call("search", {
        query: "users.em",
        limit: 10,
        match: "contains",
      });
      expect(
        dottedContains.matches.length === 0,
        "a contains search split a dotted query into table and column",
      );
    },
  },
  {
    name: "search with the qualified rule matches table.column text in diagram order, with column types",
    requires: [...opening, "search"],
    covers: { requests: ["search"] },
    async run(session) {
      await open(session);
      const { matches } = await session.call("search", {
        query: "users.em",
        limit: 10,
        match: "qualified",
      });
      expect(
        matches.length === 1 &&
          matches[0]?.kind === "column" &&
          matches[0].id === "c-users-email" &&
          matches[0].table_id === "t-users",
        `users.em found ${JSON.stringify(matches)}`,
      );
      expect(
        matches[0]?.column_type === "varchar(255)",
        `the column type is ${JSON.stringify(matches[0]?.column_type)}`,
      );
      const diagramOrder = blogDiagram().schema.tables.flatMap((table) => [
        table.id,
        ...table.columns.map((column) => column.id),
      ]);
      const everyId = await session.call("search", { query: "id", limit: 50, match: "qualified" });
      const foundIds = everyId.matches.map((match) => match.id);
      const expectedIds = diagramOrder.filter((id) =>
        ["c-users-id", "c-posts-id", "c-posts-user"].includes(id),
      );
      expect(
        JSON.stringify(foundIds) === JSON.stringify(expectedIds),
        `id found ${JSON.stringify(foundIds)}, not ${JSON.stringify(expectedIds)} in diagram order`,
      );
      const tables = await session.call("search", { query: "s", limit: 50, match: "qualified" });
      const usersTable = tables.matches.find((match) => match.id === "t-users");
      expect(
        usersTable?.kind === "table" && usersTable.column_type === undefined,
        "a table match carries a column type",
      );
      const limited = await session.call("search", { query: "id", limit: 2, match: "qualified" });
      expect(limited.matches.length === 2, "the limit is not kept");
      const nothing = await session.call("search", { query: "  ", limit: 5, match: "qualified" });
      expect(nothing.matches.length === 0, "an empty query matched something");
      const lettersInOrder = await session.call("search", {
        query: "usrs",
        limit: 5,
        match: "qualified",
      });
      expect(
        lettersInOrder.matches.length === 0,
        "a qualified search matched letters that are only in order",
      );
    },
  },
];
