// A link with changes (PG-04.3, 09-core-interface.md, Editing). The whole diagram one link gives is
// in fixtures/link-patch/; here only what the request promises around it.
import { expect } from "../conformance-session";
import type { ConformanceCheck } from "./conformance-check";

const label = "Open a link";

export const patchChecks: ConformanceCheck[] = [
  {
    name: "PG-04.3 patch.apply gives a link's objects new ids and places them as one undo step, and a failing operation names its index",
    requires: ["patch.apply"],
    covers: { requests: ["patch.apply"], errors: ["not_found", "invalid_request"] },
    async run(session) {
      await session.call("new", { name: "Link", dialect: "mysql" });
      const failed = await session.refuse(
        "patch.apply",
        {
          label,
          ops: [
            { op: "table.add", table: { id: "users", name: "users" } },
            { op: "column.add", table_id: "posts", column: { id: "title", name: "title" } },
          ],
        },
        "not_found",
      );
      expect(failed.details?.op_index === 1, `the failure is ${JSON.stringify(failed)}`);
      expect((await session.document()).schema.tables.length === 0, "a failed link added a table");

      await session.call("patch.apply", {
        label,
        ops: [
          { op: "table.add", table: { id: "users", name: "users" }, position: { x: 480, y: 240 } },
          { op: "table.add", table: { id: "posts", name: "posts" } },
          { op: "column.add", table_id: "posts", column: { id: "title", name: "title" } },
        ],
      });
      const { schema, layout } = await session.document();
      const [users, posts] = schema.tables;
      expect(users !== undefined && posts !== undefined, "the link's tables are missing");
      expect(users.id !== "users" && posts.id !== "posts", "a table kept the link's id");
      expect(posts.columns[0]?.name === "title", "the column did not find its table");
      const placed = layout.tables[users.id];
      expect(placed?.x === 480 && placed.y === 240, "the table with a position moved");
      const laidOut = layout.tables[posts.id];
      expect(laidOut !== undefined && laidOut.x > 480, "the other table is not beside it");

      await session.refuse("patch.apply", { label, ops: [] }, "invalid_request");
      await session.call("undo", {});
      expect((await session.document()).schema.tables.length === 0, "undo left a table");
    },
  },
];
