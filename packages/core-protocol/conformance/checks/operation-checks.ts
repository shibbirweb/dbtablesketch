// Every operation, one check each: it changes the diagram as specified, undo restores the diagram
// exactly and redo applies it again (CR-05.1). They start from the blog diagram.
import type { Diagram, Operation, OperationType } from "../../src/index";
import { expect } from "../conformance-session";
import {
  blogDiagram,
  blogDiagramWithEverything,
  blogDiagramWithGroupAndNote,
  encodeDocument,
  sameJson,
  withoutMeta,
} from "../documents";
import type { ConformanceCheck } from "./conformance-check";

type OperationCase = {
  operation: OperationType;
  /** The diagram the check opens; the blog diagram when left out. */
  start?: () => Diagram;
  /** What the change does, in the check's name. */
  does: string;
  ops: Operation[];
  verify: (before: Diagram, after: Diagram) => void;
};

const bigint = { name: "bigint", params: [], array_dims: 0 };

const table = (document: Diagram, tableId: string) =>
  document.schema.tables.find((candidate) => candidate.id === tableId);
const column = (document: Diagram, columnId: string) =>
  document.schema.tables
    .flatMap((candidate) => candidate.columns)
    .find((candidate) => candidate.id === columnId);
const relationship = (document: Diagram, relationshipId: string) =>
  document.schema.relationships.find((candidate) => candidate.id === relationshipId);

const operationCases: OperationCase[] = [
  {
    operation: "diagram.update",
    does: "renames the diagram",
    ops: [{ op: "diagram.update", set: { name: "Shop", description: "Orders" } }],
    verify: (_before, after) =>
      expect(after.name === "Shop" && after.description === "Orders", "name or description"),
  },
  {
    operation: "settings.update",
    does: "changes the line notation",
    ops: [{ op: "settings.update", set: { relationship_style: "crows_foot" } }],
    verify: (_before, after) =>
      expect(after.settings.relationship_style === "crows_foot", "relationship_style"),
  },
  {
    operation: "table.add",
    does: "adds a table with its columns at a position, filling defaults",
    ops: [
      {
        op: "table.add",
        table: {
          id: "t-tags",
          name: "tags",
          columns: [{ id: "c-tags-id", name: "id", type: bigint }],
        },
        position: { x: 40, y: 400 },
      },
    ],
    verify: (_before, after) => {
      const added = table(after, "t-tags");
      // Blog's tables have no color, so `auto` starts the palette with blue (TB-04.3).
      expect(added?.name === "tags" && added.comment === "" && added.color === "#2563eb", "table");
      expect(
        added?.columns[0]?.nullable === false && added.columns[0].primary_key === false,
        "column defaults",
      );
      const layout = after.layout.tables["t-tags"];
      expect(layout?.x === 40 && layout.y === 400 && layout.width > 0, "layout entry");
    },
  },
  {
    operation: "table.update",
    does: "renames and recolors a table",
    ops: [{ op: "table.update", id: "t-users", set: { name: "accounts", color: "#3b82f6" } }],
    verify: (_before, after) =>
      expect(
        table(after, "t-users")?.name === "accounts" &&
          table(after, "t-users")?.color === "#3b82f6",
        "table",
      ),
  },
  {
    operation: "table.delete",
    does: "deletes a table with its relationships and layout",
    ops: [{ op: "table.delete", id: "t-users" }],
    verify: (_before, after) => {
      expect(!table(after, "t-users"), "the table is still there");
      expect(!relationship(after, "r-user-posts"), "its relationship is still there");
      expect(!after.layout.tables["t-users"], "its layout entry is still there");
    },
  },
  {
    operation: "column.add",
    does: "inserts a column at an index, filling defaults",
    ops: [
      {
        op: "column.add",
        table_id: "t-posts",
        index: 1,
        column: {
          id: "c-posts-title",
          name: "title",
          type: { name: "varchar", params: [200], array_dims: 0 },
        },
      },
    ],
    verify: (_before, after) => {
      const posts = table(after, "t-posts");
      expect(posts?.columns[1]?.id === "c-posts-title", "the column is not at index 1");
      expect(posts.columns[1].nullable === false && posts.columns[1].default === null, "defaults");
    },
  },
  {
    operation: "column.add",
    start: () => {
      const diagram = blogDiagram();
      diagram.settings.default_column_type = { name: "varchar", params: [36], array_dims: 0 };
      return diagram;
    },
    does: "gives a column without a type the diagram's default column type (CO-18.2)",
    ops: [{ op: "column.add", table_id: "t-posts", column: { id: "c-posts-slug", name: "slug" } }],
    verify: (_before, after) => {
      const slug = column(after, "c-posts-slug");
      expect(
        sameJson(slug?.type, { name: "varchar", params: [36], array_dims: 0 }),
        `the new column's type is ${JSON.stringify(slug?.type)}`,
      );
    },
  },
  {
    operation: "column.update",
    does: "changes a column's fields",
    ops: [{ op: "column.update", id: "c-users-email", set: { nullable: true, comment: "login" } }],
    verify: (_before, after) => {
      const email = column(after, "c-users-email");
      expect(email?.nullable === true && email.comment === "login", "column");
    },
  },
  {
    operation: "column.delete",
    does: "deletes a column with its index parts and relationships",
    ops: [{ op: "column.delete", id: "c-posts-user" }],
    verify: (_before, after) => {
      expect(!column(after, "c-posts-user"), "the column is still there");
      expect(!relationship(after, "r-user-posts"), "its relationship is still there");
      expect(table(after, "t-posts")?.indexes.length === 0, "its index is still there");
    },
  },
  {
    operation: "column.move",
    does: "moves a column to another index",
    ops: [{ op: "column.move", id: "c-users-email", index: 0 }],
    verify: (_before, after) =>
      expect(table(after, "t-users")?.columns[0]?.id === "c-users-email", "column order"),
  },
  {
    operation: "relationship.add",
    does: "adds a relationship, filling defaults",
    ops: [
      {
        op: "relationship.add",
        relationship: {
          id: "r-post-author",
          kind: "one_to_one",
          from: { table_id: "t-posts", column_ids: ["c-posts-id"] },
          to: { table_id: "t-users", column_ids: ["c-users-id"] },
        },
      },
    ],
    verify: (_before, after) => {
      const added = relationship(after, "r-post-author");
      expect(
        added?.kind === "one_to_one" && added.on_delete === null && added.name === null,
        "relationship",
      );
    },
  },
  {
    operation: "relationship.update",
    does: "changes a relationship's actions",
    ops: [
      {
        op: "relationship.update",
        id: "r-user-posts",
        set: { on_delete: "restrict", kind: "one_to_one" },
      },
    ],
    verify: (_before, after) => {
      const updated = relationship(after, "r-user-posts");
      expect(updated?.on_delete === "restrict" && updated.kind === "one_to_one", "relationship");
    },
  },
  {
    operation: "relationship.swap",
    does: "swaps the ends of a relationship",
    ops: [{ op: "relationship.swap", id: "r-user-posts" }],
    verify: (before, after) => {
      const original = relationship(before, "r-user-posts");
      const swapped = relationship(after, "r-user-posts");
      expect(
        sameJson(swapped?.from, original?.to) && sameJson(swapped?.to, original?.from),
        "the ends were not swapped",
      );
    },
  },
  {
    operation: "relationship.delete",
    does: "deletes a relationship",
    ops: [{ op: "relationship.delete", id: "r-user-posts" }],
    verify: (_before, after) => expect(after.schema.relationships.length === 0, "still there"),
  },
  {
    operation: "layout.move",
    does: "moves tables",
    ops: [
      {
        op: "layout.move",
        moves: [
          { id: "t-users", x: 500, y: 600 },
          { id: "t-posts", x: -20, y: 10 },
        ],
      },
    ],
    verify: (_before, after) => {
      const users = after.layout.tables["t-users"];
      const posts = after.layout.tables["t-posts"];
      expect(
        users?.x === 500 && users.y === 600 && posts?.x === -20 && posts.y === 10,
        "positions",
      );
    },
  },
  {
    operation: "layout.resize",
    does: "changes a table's width",
    ops: [{ op: "layout.resize", id: "t-users", width: 320 }],
    verify: (_before, after) => expect(after.layout.tables["t-users"]?.width === 320, "width"),
  },
  {
    operation: "layout.bend",
    does: "sets a relationship line's bend point (RL-09.2)",
    ops: [{ op: "layout.bend", id: "r-user-posts", bend: { dx: 24, dy: -48 } }],
    verify: (_before, after) => {
      const bend = after.layout.relationships["r-user-posts"]?.bend;
      expect(bend?.dx === 24 && bend.dy === -48, "bend");
    },
  },
  {
    operation: "layout.route",
    does: "shapes a relationship line by hand and removes its bend (RL-12)",
    ops: [
      { op: "layout.bend", id: "r-user-posts", bend: { dx: 24, dy: -48 } },
      {
        op: "layout.route",
        id: "r-user-posts",
        route: {
          from_side: "right",
          to_side: "left",
          vertical_xs: [520, 700],
          horizontal_ys: [340],
        },
      },
    ],
    verify: (_before, after) => {
      const entry = after.layout.relationships["r-user-posts"];
      expect(
        entry?.bend === undefined &&
          entry?.route?.from_side === "right" &&
          entry.route.vertical_xs.join() === "520,700" &&
          entry.route.horizontal_ys.join() === "340",
        "route without a bend",
      );
    },
  },
  {
    operation: "layout.route",
    does: "with null puts the line back on its automatic route (RL-12.6)",
    ops: [
      {
        op: "layout.route",
        id: "r-user-posts",
        route: { from_side: "right", to_side: "left", vertical_xs: [520], horizontal_ys: [] },
      },
      { op: "layout.route", id: "r-user-posts", route: null },
    ],
    verify: (_before, after) =>
      expect(after.layout.relationships["r-user-posts"] === undefined, "no layout entry"),
  },
  {
    operation: "layout.flow",
    does: "reverses a relationship line's flow and keeps its bend (RL-04.2)",
    ops: [
      { op: "layout.bend", id: "r-user-posts", bend: { dx: 24, dy: -48 } },
      { op: "layout.flow", id: "r-user-posts", reversed: true },
    ],
    verify: (_before, after) => {
      const entry = after.layout.relationships["r-user-posts"];
      expect(entry?.flow_reversed === true && entry.bend?.dx === 24, "flow_reversed and bend");
    },
  },
  {
    operation: "layout.flow",
    does: "puts the flow back; an entry left with nothing is removed (RL-04.2)",
    ops: [
      { op: "layout.flow", id: "r-user-posts", reversed: true },
      { op: "layout.flow", id: "r-user-posts", reversed: false },
    ],
    verify: (_before, after) =>
      expect(after.layout.relationships["r-user-posts"] === undefined, "no entry"),
  },
  {
    operation: "layout.collapse",
    does: "collapses tables",
    ops: [{ op: "layout.collapse", ids: ["t-users", "t-posts"], collapsed: true }],
    verify: (_before, after) =>
      expect(
        after.layout.tables["t-users"]?.collapsed === true &&
          after.layout.tables["t-posts"]?.collapsed === true,
        "collapsed",
      ),
  },
  {
    operation: "layout.lock",
    does: "locks tables in place (TB-14)",
    ops: [{ op: "layout.lock", ids: ["t-users", "t-posts"], locked: true }],
    verify: (_before, after) =>
      expect(
        after.layout.tables["t-users"]?.locked === true &&
          after.layout.tables["t-posts"]?.locked === true,
        "locked",
      ),
  },
  {
    operation: "layout.lock",
    does: "unlocks a table and leaves the others locked (TB-14)",
    ops: [
      { op: "layout.lock", ids: ["t-users", "t-posts"], locked: true },
      { op: "layout.lock", ids: ["t-users"], locked: false },
    ],
    verify: (_before, after) =>
      expect(
        after.layout.tables["t-users"]?.locked === false &&
          after.layout.tables["t-posts"]?.locked === true,
        "users unlocked, posts locked",
      ),
  },
];

const everything = blogDiagramWithEverything;
const withGroup = blogDiagramWithGroupAndNote;
const usersOf = (document: Diagram) => table(document, "t-users")!;
const postsOf = (document: Diagram) => table(document, "t-posts")!;
const note = (document: Diagram, noteId: string) =>
  document.schema.notes.find((candidate) => candidate.id === noteId);
const group = (document: Diagram, groupId: string) =>
  document.schema.groups.find((candidate) => candidate.id === groupId);

const moreOperationCases: OperationCase[] = [
  {
    operation: "schema.add",
    does: "adds a schema",
    ops: [{ op: "schema.add", schema: { id: "s-core", name: "core", comment: "" } }],
    verify: (_before, after) =>
      expect(
        after.schema.schemas.some(
          (namespace) => namespace.id === "s-core" && namespace.name === "core",
        ),
        "schema",
      ),
  },
  {
    operation: "schema.update",
    start: everything,
    does: "renames a schema",
    ops: [{ op: "schema.update", id: "s-auth", set: { name: "accounts" } }],
    verify: (_before, after) => expect(after.schema.schemas[0]?.name === "accounts", "schema name"),
  },
  {
    operation: "schema.delete",
    start: everything,
    does: "deletes a schema and moves its tables to the default schema",
    ops: [{ op: "schema.delete", id: "s-auth" }],
    verify: (_before, after) =>
      expect(
        after.schema.schemas.length === 0 && usersOf(after).schema_id === null,
        "schema or table",
      ),
  },
  {
    operation: "enum.add",
    does: "adds an enum with its values",
    ops: [
      {
        op: "enum.add",
        enum: {
          id: "e-role",
          name: "role",
          schema_id: null,
          values: [{ name: "admin", comment: "" }],
          comment: "",
        },
      },
    ],
    verify: (_before, after) => expect(after.schema.enums[0]?.values[0]?.name === "admin", "enum"),
  },
  {
    operation: "enum.update",
    start: everything,
    does: "changes an enum's values",
    ops: [
      {
        op: "enum.update",
        id: "e-status",
        set: { values: [{ name: "archived", comment: "old" }] },
      },
    ],
    verify: (_before, after) => expect(after.schema.enums[0]?.values.length === 1, "enum values"),
  },
  {
    operation: "enum.delete",
    start: everything,
    does: "deletes an unused enum",
    ops: [{ op: "enum.delete", id: "e-unused" }],
    verify: (_before, after) => expect(after.schema.enums.length === 1, "enum still there"),
  },
  {
    operation: "table.duplicate",
    start: everything,
    does: "copies a table with new ids for its columns, indexes, checks and sample data",
    ops: [
      {
        op: "table.duplicate",
        id: "t-users",
        new_id: "t-users-2",
        id_map: {
          "c-users-id": "c-2-id",
          "c-users-email": "c-2-email",
          "k-users-id": "k-2-id",
          "k-users-email": "k-2-email",
        },
      },
    ],
    verify: (_before, after) => {
      const copy = table(after, "t-users-2");
      expect(
        copy?.name === "users_copy" && copy.schema_id === "s-auth",
        `copy is ${JSON.stringify(copy?.name)}`,
      );
      expect(
        copy.columns.map((column) => column.id).join(",") === "c-2-id,c-2-email",
        "column ids",
      );
      expect(
        copy.columns[1]?.checks[0]?.id === "k-2-email" && copy.checks[0]?.id === "k-2-id",
        "check ids",
      );
      expect(copy.records?.columns.join(",") === "c-2-id,c-2-email", "records columns");
      const layout = after.layout.tables["t-users-2"];
      expect(
        layout?.x === 40 && layout.y === 40,
        "a duplicate lands 40 right and below its source",
      );
    },
  },
  {
    operation: "index.add",
    does: "adds an index",
    ops: [
      {
        op: "index.add",
        table_id: "t-users",
        index: {
          id: "i-users-email",
          name: null,
          kind: "index",
          method: "btree",
          parts: [{ column_id: "c-users-email", order: "asc" }],
          comment: "",
        },
      },
    ],
    verify: (_before, after) => expect(usersOf(after).indexes[0]?.id === "i-users-email", "index"),
  },
  {
    operation: "index.update",
    does: "makes an index unique and names it",
    ops: [
      {
        op: "index.update",
        id: "i-posts-user",
        set: { kind: "unique", name: "posts_user_unique" },
      },
    ],
    verify: (_before, after) =>
      expect(
        postsOf(after).indexes[0]?.kind === "unique" &&
          postsOf(after).indexes[0]?.name === "posts_user_unique",
        "index",
      ),
  },
  {
    operation: "index.delete",
    does: "deletes an index",
    ops: [{ op: "index.delete", id: "i-posts-user" }],
    verify: (_before, after) => expect(postsOf(after).indexes.length === 0, "index still there"),
  },
  {
    operation: "index.move",
    start: everything,
    does: "moves an index to another position",
    ops: [{ op: "index.move", id: "i-posts-pair", index: 0 }],
    verify: (_before, after) =>
      expect(postsOf(after).indexes[0]?.id === "i-posts-pair", "index order"),
  },
  {
    operation: "check.add",
    does: "adds a check to a column",
    ops: [
      {
        op: "check.add",
        parent_id: "c-users-id",
        check: { id: "k-new", name: null, expression: "id > 0" },
      },
    ],
    verify: (_before, after) =>
      expect(usersOf(after).columns[0]?.checks[0]?.id === "k-new", "check"),
  },
  {
    operation: "check.update",
    start: everything,
    does: "changes a check's expression",
    ops: [{ op: "check.update", id: "k-users-id", set: { expression: "id >= 1" } }],
    verify: (_before, after) =>
      expect(usersOf(after).checks[0]?.expression === "id >= 1", "expression"),
  },
  {
    operation: "check.delete",
    start: everything,
    does: "deletes a column check",
    ops: [{ op: "check.delete", id: "k-users-email" }],
    verify: (_before, after) =>
      expect(usersOf(after).columns[1]?.checks.length === 0, "check still there"),
  },
  {
    operation: "group.add",
    does: "adds a group around its members",
    ops: [{ op: "group.add", group: { id: "g-people", name: "People" }, member_ids: ["t-users"] }],
    verify: (_before, after) => {
      expect(
        group(after, "g-people")?.color === null && usersOf(after).group_id === "g-people",
        "group or membership",
      );
      const layout = after.layout.groups["g-people"];
      expect(
        layout !== undefined && layout.x < 0 && layout.y < 0 && layout.width > 240,
        "the group does not surround its member",
      );
    },
  },
  {
    operation: "group.update",
    start: withGroup,
    does: "recolors and renames a group",
    ops: [{ op: "group.update", id: "g-content", set: { name: "Writing", color: "#22c55e" } }],
    verify: (_before, after) =>
      expect(
        group(after, "g-content")?.name === "Writing" &&
          group(after, "g-content")?.color === "#22c55e",
        "group",
      ),
  },
  {
    operation: "group.delete",
    start: withGroup,
    does: "deletes a group and keeps its members",
    ops: [{ op: "group.delete", id: "g-content", members: "keep_members" }],
    verify: (_before, after) =>
      expect(
        !group(after, "g-content") &&
          postsOf(after).group_id === null &&
          !after.layout.groups["g-content"],
        "group or members",
      ),
  },
  {
    operation: "group.delete",
    start: withGroup,
    does: "deletes a group with its members",
    ops: [{ op: "group.delete", id: "g-content", members: "delete_members" }],
    verify: (_before, after) =>
      expect(
        !table(after, "t-posts") && after.schema.relationships.length === 0,
        "members or their relationships remain",
      ),
  },
  {
    operation: "group.set_members",
    start: withGroup,
    does: "replaces a group's members",
    ops: [{ op: "group.set_members", id: "g-content", member_ids: ["t-users", "n-todo"] }],
    verify: (_before, after) =>
      expect(
        usersOf(after).group_id === "g-content" &&
          postsOf(after).group_id === null &&
          note(after, "n-todo")?.group_id === "g-content",
        "membership",
      ),
  },
  {
    operation: "group.move",
    start: withGroup,
    does: "moves a group to another place in the list of groups",
    ops: [
      { op: "group.add", group: { id: "g-people", name: "People" }, member_ids: ["t-users"] },
      { op: "group.move", id: "g-people", index: 0 },
    ],
    verify: (_before, after) =>
      expect(
        after.schema.groups.map((candidate) => candidate.id).join(",") === "g-people,g-content",
        "group order",
      ),
  },
  {
    operation: "note.add",
    does: "adds a note at a position, filling defaults",
    ops: [{ op: "note.add", note: { id: "n-new", content: "Hello" }, position: { x: 50, y: 60 } }],
    verify: (_before, after) => {
      const added = note(after, "n-new");
      expect(
        added?.font_size === "m" && added.name === null && added.color.length > 0,
        "note defaults",
      );
      expect(
        after.layout.notes["n-new"]?.x === 50 && after.layout.notes["n-new"]?.y === 60,
        "note position",
      );
    },
  },
  {
    operation: "note.update",
    start: withGroup,
    does: "changes a note's text and size",
    ops: [{ op: "note.update", id: "n-todo", set: { content: "Done", font_size: "xl" } }],
    verify: (_before, after) =>
      expect(
        note(after, "n-todo")?.content === "Done" && note(after, "n-todo")?.font_size === "xl",
        "note",
      ),
  },
  {
    operation: "note.delete",
    start: withGroup,
    does: "deletes a note and its layout",
    ops: [{ op: "note.delete", id: "n-todo" }],
    verify: (_before, after) =>
      expect(!note(after, "n-todo") && !after.layout.notes["n-todo"], "note still there"),
  },
  {
    operation: "records.set",
    does: "sets a table's sample data",
    ops: [
      {
        op: "records.set",
        table_id: "t-users",
        records: { columns: ["c-users-email"], rows: [["a@example.com"], [null]] },
      },
    ],
    verify: (_before, after) => expect(usersOf(after).records?.rows.length === 2, "records"),
  },
  {
    operation: "records.update_cells",
    start: everything,
    does: "changes sample data cells",
    ops: [
      {
        op: "records.update_cells",
        table_id: "t-users",
        cells: [{ row: 1, column_id: "c-users-email", value: { expression: "lower('X')" } }],
      },
    ],
    verify: (_before, after) =>
      expect(sameJson(usersOf(after).records?.rows[1], [2, { expression: "lower('X')" }]), "cell"),
  },
  {
    operation: "objects.delete",
    start: withGroup,
    does: "deletes a mixed selection, skipping what an earlier delete already removed",
    ops: [{ op: "objects.delete", ids: ["t-users", "c-users-email", "n-todo", "g-content"] }],
    verify: (_before, after) => {
      expect(
        !table(after, "t-users") && !note(after, "n-todo") && !group(after, "g-content"),
        "objects remain",
      );
      expect(
        postsOf(after).group_id === null && after.schema.relationships.length === 0,
        "dependent objects remain",
      );
    },
  },
  {
    operation: "objects.recolor",
    start: withGroup,
    does: "recolors tables, groups and relationships",
    ops: [
      { op: "objects.recolor", ids: ["t-users", "g-content", "r-user-posts"], color: "#ef4444" },
    ],
    verify: (_before, after) =>
      expect(
        usersOf(after).color === "#ef4444" &&
          group(after, "g-content")?.color === "#ef4444" &&
          relationship(after, "r-user-posts")?.color === "#ef4444",
        "colors",
      ),
  },
];

const requiredForEveryCase = [
  "open",
  "open:dbtablesketch",
  "serialize",
  "serialize:dbtablesketch",
  "apply",
  "undo",
  "redo",
];

export const operationChecks: ConformanceCheck[] = [...operationCases, ...moreOperationCases].map(
  (operationCase) => ({
    name: `${operationCase.operation} ${operationCase.does}; undo restores the diagram and redo applies it again`,
    requires: [...requiredForEveryCase, `op:${operationCase.operation}`],
    covers: { requests: ["apply", "undo", "redo"], operations: [operationCase.operation] },
    async run(session) {
      const start = operationCase.start ?? blogDiagram;
      await session.call("open", { bytes: encodeDocument(start()) });
      const before = await session.document();
      const applied = await session.call("apply", {
        label: operationCase.does,
        merge_key: null,
        ops: operationCase.ops,
      });
      expect(applied.revision === 1, `the first change gave revision ${applied.revision}`);
      const after = await session.document();
      operationCase.verify(before, after);
      const undone = await session.call("undo", {});
      expect(undone.revision === 2, `undo gave revision ${undone.revision}`);
      expect(
        sameJson(withoutMeta(await session.document()), withoutMeta(before)),
        "undo did not restore the diagram exactly",
      );
      const redone = await session.call("redo", {});
      expect(redone.revision === 3, `redo gave revision ${redone.revision}`);
      expect(
        sameJson(withoutMeta(await session.document()), withoutMeta(after)),
        "redo did not give the same diagram as the change",
      );
    },
  }),
);
