// The rules every `apply`, `undo` and `redo` follows (09-core-interface.md, Editing and History):
// batches are atomic, errors change nothing, events come before the response, merge keys merge.
import { isEvent, type Operation } from "../../src/index";
import { type ConformanceSession, expect } from "../conformance-session";
import {
  blogDiagram,
  blogDiagramWithEverything,
  encodeDocument,
  sameJson,
  withoutMeta,
} from "../documents";
import type { ConformanceCheck } from "./conformance-check";

const editing = ["open", "open:dbtablesketch", "serialize", "serialize:dbtablesketch", "apply"];

const apply = (session: ConformanceSession, ops: Operation[], mergeKey: string | null = null) =>
  session.send("apply", { label: "Edit", merge_key: mergeKey, ops });

async function openBlog(session: ConformanceSession) {
  await session.call("open", { bytes: encodeDocument(blogDiagram()) });
  return session.document();
}

/** Sends a batch that must fail with `code` and proves the diagram and revision did not change. */
async function refuseAndKeep(
  session: ConformanceSession,
  ops: Operation[],
  code: string,
): Promise<void> {
  const before = await session.document();
  const statsBefore = await session.call("stats", {});
  const reply = await apply(session, ops);
  expect(!reply.ok && reply.error.code === code, `expected ${code}, got ${JSON.stringify(reply)}`);
  expect(sameJson(await session.document(), before), "a refused batch changed the diagram");
  const statsAfter = await session.call("stats", {});
  expect(statsAfter.revision === statsBefore.revision, "a refused batch changed the revision");
}

export const editingChecks: ConformanceCheck[] = [
  {
    name: "a new table without a color takes the default table color: auto gives the next palette color in turn",
    requires: [...editing, "op:table.add", "op:table.update", "op:settings.update"],
    covers: { requests: ["apply"], operations: ["table.add", "table.update", "settings.update"] },
    async run(session) {
      await openBlog(session);
      const colorOf = async (tableId: string) =>
        (await session.document()).schema.tables.find((table) => table.id === tableId)?.color;
      await apply(session, [
        { op: "table.update", id: "t-posts", set: { color: "#0d9488" } },
        { op: "table.add", table: { id: "t-first", name: "first" } },
      ]);
      expect(
        (await colorOf("t-first")) === "#16a34a",
        `after a teal table, auto gives green (got ${await colorOf("t-first")})`,
      );
      await apply(session, [{ op: "table.add", table: { id: "t-second", name: "second" } }]);
      expect(
        (await colorOf("t-second")) === "#65a30d",
        `the next one gives lime (got ${await colorOf("t-second")})`,
      );
      await apply(session, [
        { op: "table.add", table: { id: "t-grey", name: "grey", color: null } },
        { op: "settings.update", set: { default_table_color: "#ea580c" } },
        { op: "table.add", table: { id: "t-chosen", name: "chosen" } },
      ]);
      expect((await colorOf("t-grey")) === null, "a color given with the table is kept");
      expect(
        (await colorOf("t-chosen")) === "#ea580c",
        "a chosen default color is given to every new table",
      );
    },
  },
  {
    name: "an operation on an id that does not exist fails with not_found and changes nothing",
    requires: [...editing, "stats", "op:table.update", "op:column.update"],
    covers: { errors: ["not_found"] },
    async run(session) {
      await openBlog(session);
      await refuseAndKeep(
        session,
        [{ op: "table.update", id: "t-missing", set: { name: "x" } }],
        "not_found",
      );
      await refuseAndKeep(
        session,
        [{ op: "column.update", id: "c-missing", set: { name: "x" } }],
        "not_found",
      );
    },
  },
  {
    name: "adding an object with an id that is taken fails with conflict and changes nothing",
    requires: [...editing, "stats", "op:table.add"],
    covers: { errors: ["conflict"] },
    async run(session) {
      await openBlog(session);
      await refuseAndKeep(
        session,
        [{ op: "table.add", table: { id: "t-users", name: "again" } }],
        "conflict",
      );
      // A column id is taken across the whole diagram, not only in its table.
      await refuseAndKeep(
        session,
        [
          {
            op: "table.add",
            table: {
              id: "t-new",
              name: "new",
              columns: [
                {
                  id: "c-users-id",
                  name: "id",
                  type: { name: "bigint", params: [], array_dims: 0 },
                },
              ],
            },
          },
        ],
        "conflict",
      );
    },
  },
  {
    name: "IX-02.2 a second primary key definition in a table fails with conflict and changes nothing",
    requires: [...editing, "stats", "op:index.add", "op:index.update", "op:column.update"],
    covers: { errors: ["conflict"], operations: ["index.add", "index.update", "column.update"] },
    async run(session) {
      await openBlog(session);
      const primaryIndex = {
        id: "i-users-pk",
        name: null,
        kind: "primary" as const,
        method: null,
        parts: [
          { column_id: "c-users-id", order: "asc" as const },
          { column_id: "c-users-email", order: "asc" as const },
        ],
        comment: "",
      };
      // users.id is flagged as the primary key already.
      await refuseAndKeep(
        session,
        [{ op: "index.add", table_id: "t-users", index: primaryIndex }],
        "conflict",
      );
      // Taking the flag off first in the same batch makes room for the index.
      const moved = await apply(session, [
        { op: "column.update", id: "c-users-id", set: { primary_key: false } },
        { op: "index.add", table_id: "t-users", index: primaryIndex },
      ]);
      expect(moved.ok, `moving the key to an index failed: ${JSON.stringify(moved)}`);
      await refuseAndKeep(
        session,
        [{ op: "column.update", id: "c-users-email", set: { primary_key: true } }],
        "conflict",
      );
      await refuseAndKeep(
        session,
        [
          {
            op: "index.add",
            table_id: "t-users",
            index: { ...primaryIndex, id: "i-users-unique", kind: "unique" },
          },
          { op: "index.update", id: "i-users-unique", set: { kind: "primary" } },
        ],
        "conflict",
      );
    },
  },
  {
    name: "an unknown operation or an invalid field fails with invalid_op and changes nothing",
    requires: [...editing, "stats", "op:table.update"],
    covers: { errors: ["invalid_op"] },
    async run(session) {
      await openBlog(session);
      await refuseAndKeep(
        session,
        [{ op: "table.explode", id: "t-users" } as unknown as Operation],
        "invalid_op",
      );
      await refuseAndKeep(
        session,
        [{ op: "table.update", id: "t-users", set: { name: 42 } } as unknown as Operation],
        "invalid_op",
      );
      await refuseAndKeep(
        session,
        [{ op: "table.update", id: "t-users", set: { columns: [] } } as unknown as Operation],
        "invalid_op",
      );
    },
  },
  {
    name: "diagram.update refuses a name that is empty after trimming spaces with invalid_op and changes nothing",
    requires: [...editing, "stats", "op:diagram.update"],
    covers: { errors: ["invalid_op"], operations: ["diagram.update"] },
    async run(session) {
      await openBlog(session);
      await refuseAndKeep(session, [{ op: "diagram.update", set: { name: "" } }], "invalid_op");
      await refuseAndKeep(session, [{ op: "diagram.update", set: { name: "   " } }], "invalid_op");
    },
  },
  {
    name: "deleting an enum that columns still use fails with conflict and changes nothing",
    requires: [...editing, "stats", "op:enum.delete"],
    covers: { errors: ["conflict"] },
    async run(session) {
      await session.call("open", { bytes: encodeDocument(blogDiagramWithEverything()) });
      await refuseAndKeep(session, [{ op: "enum.delete", id: "e-status" }], "conflict");
    },
  },
  {
    name: "apply without operations fails with invalid_request",
    requires: [...editing],
    covers: { errors: ["invalid_request"] },
    async run(session) {
      await openBlog(session);
      await session.refuse(
        "apply",
        { label: "Nothing", merge_key: null, ops: [] },
        "invalid_request",
      );
    },
  },
  {
    name: "a batch is all or nothing: a failing operation takes back the ones before it",
    requires: [...editing, "stats", "op:table.add", "op:table.update"],
    covers: { requests: ["apply"] },
    async run(session) {
      await openBlog(session);
      await refuseAndKeep(
        session,
        [
          { op: "table.add", table: { id: "t-tags", name: "tags" } },
          { op: "table.update", id: "t-users", set: { name: "accounts" } },
          { op: "table.update", id: "t-missing", set: { name: "x" } },
        ],
        "not_found",
      );
    },
  },
  {
    name: "apply announces changed, history and dirty before its response, one revision per change",
    requires: [...editing, "op:table.add"],
    covers: { requests: ["apply"] },
    async run(session) {
      await openBlog(session);
      session.clearMessages();
      const reply = await apply(session, [
        {
          op: "table.add",
          table: {
            id: "t-tags",
            name: "tags",
            columns: [
              { id: "c-tags-id", name: "id", type: { name: "bigint", params: [], array_dims: 0 } },
            ],
          },
          position: { x: 10, y: 20 },
        },
      ]);
      expect(reply.ok && reply.revision === 1, `apply answered ${JSON.stringify(reply)}`);
      const responsePosition = session.messages.findIndex((message) => !isEvent(message));
      const eventNames = session.messages
        .slice(0, responsePosition)
        .flatMap((message) => (isEvent(message) ? [message.event] : []));
      for (const event of ["changed", "history", "dirty"]) {
        expect(
          eventNames.includes(event),
          `no ${event} event before the response (got ${eventNames.join(", ")})`,
        );
      }
      const changed = session.events("changed")[0]!;
      expect(changed.revision === 1, `changed has revision ${changed.revision}`);
      expect(
        changed.ids.includes("t-tags") && changed.ids.includes("c-tags-id"),
        "changed.ids misses the new objects",
      );
      expect(changed.schema_changed, "schema_changed is false for a new table");
      expect(
        sameJson(changed.counts, { tables: 3, columns: 5, relationships: 1 }),
        `counts are ${JSON.stringify(changed.counts)}`,
      );
      const entry = changed.index.find((indexEntry) => indexEntry.id === "t-tags");
      expect(
        entry?.kind === "table" && entry.name === "tags" && entry.x === 10 && entry.y === 20,
        "index entry",
      );
      const history = session.events("history").at(-1)!;
      expect(
        history.can_undo && history.undo_label === "Edit" && !history.can_redo,
        `history is ${JSON.stringify(history)}`,
      );
      expect(session.events("dirty").at(-1)?.dirty === true, "dirty is not set");
    },
  },
  {
    name: "a layout change is not a schema change, and a deleted object is listed in removed",
    requires: [...editing, "op:layout.move", "op:table.delete"],
    covers: { requests: ["apply"] },
    async run(session) {
      await openBlog(session);
      session.clearMessages();
      await apply(session, [{ op: "layout.move", moves: [{ id: "t-users", x: 5, y: 5 }] }]);
      const moved = session.events("changed")[0]!;
      expect(!moved.schema_changed && moved.counts === undefined, "a move changed the schema");
      session.clearMessages();
      await apply(session, [{ op: "table.delete", id: "t-users" }]);
      const deleted = session.events("changed")[0]!;
      expect(
        deleted.removed.includes("t-users") && deleted.removed.includes("r-user-posts"),
        `removed is ${JSON.stringify(deleted.removed)}`,
      );
      expect(
        deleted.ids.includes("t-posts"),
        "the other table of a removed relationship is not in ids",
      );
    },
  },
  {
    name: "undo and redo with nothing to take back or apply again fail with invalid_request",
    requires: [...editing, "undo", "redo", "op:table.update"],
    covers: { requests: ["undo", "redo"], errors: ["invalid_request"] },
    async run(session) {
      await openBlog(session);
      await session.refuse("undo", {}, "invalid_request");
      await session.refuse("redo", {}, "invalid_request");
      await session.call("apply", {
        label: "Rename table",
        merge_key: null,
        ops: [{ op: "table.update", id: "t-users", set: { name: "accounts" } }],
      });
      await session.call("undo", {});
      await session.refuse("undo", {}, "invalid_request");
      await session.call("redo", {});
      await session.refuse("redo", {}, "invalid_request");
    },
  },
  {
    name: "a new change after undo clears redo, and history labels name the next steps",
    requires: [...editing, "undo", "redo", "op:table.update"],
    covers: { requests: ["undo", "redo"] },
    async run(session) {
      await openBlog(session);
      const rename = (label: string, name: string) =>
        session.call("apply", {
          label,
          merge_key: null,
          ops: [{ op: "table.update", id: "t-users", set: { name } }],
        });
      await rename("Rename to accounts", "accounts");
      await rename("Rename to members", "members");
      session.clearMessages();
      await session.call("undo", {});
      const afterUndo = session.events("history").at(-1)!;
      expect(
        afterUndo.undo_label === "Rename to accounts" &&
          afterUndo.redo_label === "Rename to members",
        `history is ${JSON.stringify(afterUndo)}`,
      );
      session.clearMessages();
      await rename("Rename to people", "people");
      const afterChange = session.events("history").at(-1)!;
      expect(
        !afterChange.can_redo && afterChange.redo_label === null,
        "redo survived a new change",
      );
    },
  },
  {
    name: "batches with the same merge_key are one undo step",
    requires: [...editing, "undo", "op:layout.move"],
    covers: { requests: ["apply", "undo"] },
    async run(session) {
      const before = await openBlog(session);
      for (const x of [10, 20, 30]) {
        const reply = await apply(
          session,
          [{ op: "layout.move", moves: [{ id: "t-users", x, y: 0 }] }],
          "nudge-t-users",
        );
        expect(reply.ok, `nudge failed: ${JSON.stringify(reply)}`);
      }
      await session.call("undo", {});
      expect(
        sameJson(withoutMeta(await session.document()), withoutMeta(before)),
        "one undo did not take back every merged nudge",
      );
      await session.refuse("undo", {}, "invalid_request");
    },
  },
];
