// Every operation, one check each: it changes the diagram as specified, undo restores the diagram
// exactly and redo applies it again (CR-05.1). They start from the blog diagram.
import type { Diagram, Operation, OperationType } from "../../src/index";
import { expect } from "../conformance-session";
import { blogDiagram, encodeDocument, sameJson, withoutMeta } from "../documents";
import type { ConformanceCheck } from "./conformance-check";

type OperationCase = {
  operation: OperationType;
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
      expect(added?.name === "tags" && added.comment === "" && added.color === null, "table");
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

export const operationChecks: ConformanceCheck[] = operationCases.map((operationCase) => ({
  name: `${operationCase.operation} ${operationCase.does}; undo restores the diagram and redo applies it again`,
  requires: [...requiredForEveryCase, `op:${operationCase.operation}`],
  covers: { requests: ["apply", "undo", "redo"], operations: [operationCase.operation] },
  async run(session) {
    await session.call("open", { bytes: encodeDocument(blogDiagram()) });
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
}));
