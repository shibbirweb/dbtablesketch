// The clipboard (09-core-interface.md, Tools): `clipboard.copy` gives our JSON and DBML text, and
// `objects.paste` recreates the copy with new ids as one undoable change.
import { expect } from "../conformance-session";
import { blogDiagram, encodeDocument, sameJson, withoutMeta } from "../documents";
import type { ConformanceCheck } from "./conformance-check";

export const clipboardChecks: ConformanceCheck[] = [
  {
    name: "clipboard.copy gives our JSON and DBML text, with relationships only between copied tables",
    requires: ["open", "open:dbtablesketch", "clipboard.copy"],
    covers: { requests: ["clipboard.copy"], errors: ["not_found", "invalid_request"] },
    async run(session) {
      await session.call("open", { bytes: encodeDocument(blogDiagram()) });
      const both = await session.call("clipboard.copy", { ids: ["t-users", "t-posts"] });
      const payload = JSON.parse(both.json);
      expect(payload.format === "dbtablesketch-clipboard", `format is ${payload.format}`);
      expect(
        payload.schema.tables.length === 2 && payload.schema.relationships.length === 1,
        "tables or relationship missing",
      );
      expect(
        both.dbml.includes("Table users {") &&
          both.dbml.includes("Ref user_posts: posts.user_id ?>? users.id [delete: cascade]"),
        `DBML was:\n${both.dbml}`,
      );
      const one = await session.call("clipboard.copy", { ids: ["t-users"] });
      expect(
        JSON.parse(one.json).schema.relationships.length === 0,
        "a relationship to an uncopied table was copied",
      );
      await session.refuse("clipboard.copy", { ids: ["t-missing"] }, "not_found");
      await session.refuse("clipboard.copy", { ids: [] }, "invalid_request");
    },
  },
  {
    name: "objects.paste recreates the copy with new ids at a position; undo removes it and redo brings back the same ids",
    requires: [
      "open",
      "open:dbtablesketch",
      "serialize",
      "serialize:dbtablesketch",
      "clipboard.copy",
      "apply",
      "undo",
      "redo",
      "op:objects.paste",
    ],
    covers: { requests: ["apply", "undo", "redo"], operations: ["objects.paste"] },
    async run(session) {
      await session.call("open", { bytes: encodeDocument(blogDiagram()) });
      const before = await session.document();
      const { json } = await session.call("clipboard.copy", { ids: ["t-users", "t-posts"] });
      await session.call("apply", {
        label: "Paste",
        merge_key: null,
        ops: [{ op: "objects.paste", json, position: { x: 1000, y: 500 } }],
      });
      const after = await session.document();
      const names = after.schema.tables
        .map((table) => table.name)
        .sort()
        .join(",");
      expect(names === "posts,posts_copy,users,users_copy", `tables are ${names}`);
      const usersCopy = after.schema.tables.find((table) => table.name === "users_copy")!;
      const postsCopy = after.schema.tables.find((table) => table.name === "posts_copy")!;
      expect(
        usersCopy.id !== "t-users" &&
          usersCopy.columns.every((column) => !column.id.startsWith("c-")),
        "the copy kept old ids",
      );
      const layout = (tableId: string) => after.layout.tables[tableId];
      expect(
        layout(usersCopy.id)?.x === 1000 &&
          layout(usersCopy.id)?.y === 500 &&
          layout(postsCopy.id)?.x === 1360,
        "the copy is not at the position",
      );
      const copiedLine = after.schema.relationships.find(
        (relationship) => relationship.from.table_id === postsCopy.id,
      );
      expect(
        copiedLine?.to.table_id === usersCopy.id &&
          copiedLine.to.column_ids[0] === usersCopy.columns[0]!.id,
        "the relationship does not link the copies",
      );
      expect(
        postsCopy.indexes[0]?.parts[0] !== undefined &&
          "column_id" in postsCopy.indexes[0].parts[0] &&
          postsCopy.indexes[0].parts[0].column_id === postsCopy.columns[1]!.id,
        "the index does not use the copied column",
      );
      await session.call("undo", {});
      expect(
        sameJson(withoutMeta(await session.document()), withoutMeta(before)),
        "undo did not remove the paste",
      );
      await session.call("redo", {});
      expect(
        sameJson(withoutMeta(await session.document()), withoutMeta(after)),
        "redo did not bring back the same ids",
      );
    },
  },
  {
    name: "objects.paste with name_copies names every copy users_copy, then users_copy_2, also when the name is free (SE-03.1)",
    requires: ["open", "open:dbtablesketch", "clipboard.copy", "apply", "op:objects.paste"],
    covers: { operations: ["objects.paste"] },
    async run(session) {
      await session.call("open", { bytes: encodeDocument(blogDiagram()) });
      const { json } = await session.call("clipboard.copy", { ids: ["t-users"] });
      await session.call("apply", {
        label: "Cut",
        merge_key: null,
        ops: [{ op: "table.delete", id: "t-users" }],
      });
      for (const position of [
        { x: 0, y: 0 },
        { x: 24, y: 24 },
      ]) {
        await session.call("apply", {
          label: "Paste",
          merge_key: null,
          ops: [{ op: "objects.paste", json, position, name_copies: true }],
        });
      }
      const names = (await session.document()).schema.tables
        .map((table) => table.name)
        .sort()
        .join(",");
      expect(names === "posts,users_copy,users_copy_2", `tables are ${names}`);
    },
  },
  {
    name: "objects.paste refuses JSON that is not a clipboard payload with invalid_op",
    requires: ["open", "open:dbtablesketch", "apply", "op:objects.paste"],
    covers: { errors: ["invalid_op"] },
    async run(session) {
      await session.call("open", { bytes: encodeDocument(blogDiagram()) });
      await session.refuse(
        "apply",
        {
          label: "Paste",
          merge_key: null,
          ops: [{ op: "objects.paste", json: '{"tables": []}', position: { x: 0, y: 0 } }],
        },
        "invalid_op",
      );
    },
  },
];
