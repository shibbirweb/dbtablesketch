// The difference of two files (VH-05.1, 09-core-interface.md, Tools). The pairs with their whole
// answers are in fixtures/document-diff/; here only what the request promises around them.
import { expect } from "../conformance-session";
import {
  blogDbmlText,
  blogDiagram,
  blogDiagramFromNewerVersion,
  encodeDocument,
  sameJson,
} from "../documents";
import type { ConformanceCheck } from "./conformance-check";

export const diffChecks: ConformanceCheck[] = [
  {
    name: "CM-03.7 diff does not compare the code mode texts",
    requires: ["diff"],
    covers: { requests: ["diff"] },
    async run(session) {
      const answer = await session.call("diff", {
        base: encodeDocument(blogDiagram()),
        other: encodeDocument({ ...blogDiagram(), dbml_text: blogDbmlText }),
      });
      const count = answer.added.length + answer.changed.length + answer.removed.length;
      expect(count === 0, `the answer is ${JSON.stringify(answer)}`);
    },
  },
  {
    name: "diff lists what was added, changed and removed between two files, a newer app's too, without an open document",
    requires: ["diff"],
    covers: { requests: ["diff"], errors: ["invalid_request", "parse_error"] },
    async run(session) {
      const other = blogDiagram();
      const [users, posts] = other.schema.tables;
      users!.name = "accounts";
      posts!.indexes = [];
      posts!.checks.push({ id: "k-posts", name: null, expression: "id > 0" });
      const answer = await session.call("diff", {
        base: encodeDocument(blogDiagram()),
        other: encodeDocument(other),
      });
      const expected = {
        added: [{ kind: "check", id: "k-posts", table_id: "t-posts", name: null }],
        changed: [
          {
            kind: "table",
            id: "t-users",
            name: "accounts",
            changes: [{ field: "name", before: "users", after: "accounts" }],
          },
          { kind: "table", id: "t-posts", name: "posts", changes: [] },
        ],
        removed: [{ kind: "index", id: "i-posts-user", table_id: "t-posts", name: null }],
      };
      expect(sameJson(answer, expected), `the difference is ${JSON.stringify(answer)}`);
      const same = await session.call("diff", {
        base: encodeDocument(blogDiagram()),
        other: encodeDocument(blogDiagramFromNewerVersion()),
      });
      expect(
        sameJson(same, { added: [], changed: [], removed: [] }),
        `the same diagram from a newer app differs: ${JSON.stringify(same)}`,
      );
      await session.refuse(
        "diff",
        { base: encodeDocument(blogDiagram()) } as never,
        "invalid_request",
      );
      await session.refuse(
        "diff",
        {
          base: new TextEncoder().encode("not a diagram").buffer as ArrayBuffer,
          other: encodeDocument(blogDiagram()),
        },
        "parse_error",
      );
    },
  },
  {
    name: "diff leaves the open document, its undo history and its revision as they are and announces nothing",
    requires: [
      "open",
      "open:dbtablesketch",
      "serialize",
      "apply",
      "op:table.update",
      "undo",
      "diff",
    ],
    covers: { requests: ["diff"] },
    async run(session) {
      await session.call("open", { bytes: encodeDocument(blogDiagram()) });
      await session.call("apply", {
        label: "Rename",
        merge_key: null,
        ops: [{ op: "table.update", id: "t-users", set: { name: "people" } }],
      });
      const { bytes } = await session.call("serialize", {
        format: "dbtablesketch",
        mark_saved: false,
      });
      const { revision } = await session.call("stats", {});
      session.clearMessages();
      const answer = await session.call("diff", {
        base: encodeDocument(blogDiagram()),
        other: bytes,
      });
      expect(answer.changed[0]?.id === "t-users", "the open document's change is not listed");
      expect(session.messages.length === 1, "diff announced an event");
      expect(
        (await session.call("stats", {})).revision === revision,
        "diff changed the revision of the open document",
      );
      await session.call("undo", {});
      const undone = await session.document();
      expect(undone.schema.tables[0]?.name === "users", "undo did not take the rename back");
    },
  },
];
