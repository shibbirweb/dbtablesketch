// Validation (06-data-model.md, Validation): `validate` and the `issues` event report errors and
// warnings with object ids after every change; issues never block editing.
import type { Issue } from "../../src/index";
import { expect } from "../conformance-session";
import { blogDiagram, encodeDocument } from "../documents";
import type { ConformanceCheck } from "./conformance-check";

const has = (issues: Issue[], code: string, objectId: string) =>
  issues.some((issue) => issue.code === code && issue.object_ids.includes(objectId));

export const validationChecks: ConformanceCheck[] = [
  {
    name: "validate reports errors and warnings with object ids, and every change that alters them pushes issues",
    requires: [
      "open",
      "open:dbtablesketch",
      "validate",
      "apply",
      "undo",
      "op:table.add",
      "op:column.update",
    ],
    covers: { requests: ["validate", "apply"] },
    async run(session) {
      await session.call("open", { bytes: encodeDocument(blogDiagram()) });
      const clean = await session.call("validate", {});
      expect(
        clean.errors.length === 0 && clean.warnings.length === 0,
        `the blog has issues: ${JSON.stringify(clean)}`,
      );

      session.clearMessages();
      const required = await session.call("apply", {
        label: "Make user_id required",
        merge_key: null,
        ops: [{ op: "column.update", id: "c-posts-user", set: { nullable: false } }],
      });
      expect(required.issues_changed, "issues_changed is false after a change that adds a warning");
      const pushed = session.events("issues").at(-1);
      expect(
        pushed !== undefined && has(pushed.warnings, "optional_mismatch", "r-user-posts"),
        "no optional_mismatch warning was pushed",
      );

      await session.call("apply", {
        label: "Add table",
        merge_key: null,
        ops: [{ op: "table.add", table: { id: "t-copy", name: "Users" } }],
      });
      const issues = await session.call("validate", {});
      expect(
        has(issues.errors, "duplicate_table_name", "t-copy") &&
          has(issues.errors, "duplicate_table_name", "t-users"),
        "no duplicate_table_name error naming both tables",
      );
      expect(
        has(issues.warnings, "table_without_primary_key", "t-copy"),
        "no table_without_primary_key warning",
      );

      await session.call("undo", {});
      await session.call("undo", {});
      const restored = await session.call("validate", {});
      expect(
        restored.errors.length === 0 && restored.warnings.length === 0,
        "undo did not clear the issues",
      );
    },
  },
  {
    name: "validate finds relationship type mismatches, targets that are not unique and duplicate primary keys",
    requires: ["open", "open:dbtablesketch", "validate"],
    covers: { requests: ["validate"] },
    async run(session) {
      const diagram = blogDiagram();
      const [users, posts] = diagram.schema.tables;
      posts!.columns[1]!.type = { name: "varchar", params: [36], array_dims: 0 };
      users!.columns[0]!.primary_key = false;
      posts!.indexes.push({
        id: "i-posts-pk",
        name: null,
        kind: "primary",
        method: null,
        parts: [{ column_id: "c-posts-id", order: "asc" }],
        comment: "",
      });
      await session.call("open", { bytes: encodeDocument(diagram) });
      const issues = await session.call("validate", {});
      expect(
        has(issues.warnings, "foreign_key_type_mismatch", "r-user-posts"),
        "no foreign_key_type_mismatch",
      );
      expect(
        has(issues.warnings, "relationship_target_not_unique", "r-user-posts"),
        "no relationship_target_not_unique",
      );
      expect(
        has(issues.errors, "multiple_primary_keys", "t-posts"),
        "no multiple_primary_keys error",
      );
    },
  },
];
