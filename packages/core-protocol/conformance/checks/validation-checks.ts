// Validation (06-data-model.md, Validation): `validate` and the `issues` event report errors and
// warnings with object ids after every change; issues never block editing.
import type { Issue, Operation } from "../../src/index";
import { expect } from "../conformance-session";
import { blogDiagram, encodeDocument } from "../documents";
import type { ConformanceCheck } from "./conformance-check";

const has = (issues: Issue[], code: string, objectId: string) =>
  issues.some((issue) => issue.code === code && issue.object_ids.includes(objectId));

export const validationChecks: ConformanceCheck[] = [
  {
    name: "schema.add and schema.update refuse the default schema's name and one that is taken with conflict, and a dialect without schemas lists the tables outside the default one",
    requires: ["open", "open:dbtablesketch", "validate", "apply", "op:schema.add", "op:table.add"],
    covers: { requests: ["validate", "apply"] },
    async run(session) {
      await session.call("open", { bytes: encodeDocument(blogDiagram()) });
      const change = (...ops: Operation[]) => ({ label: "Schemas", merge_key: null, ops });
      const added = (id: string, name: string): Operation => ({
        op: "schema.add",
        schema: { id, name, comment: "" },
      });
      await session.call(
        "apply",
        change(added("s-core", "core"), added("s-core-upper", "Core"), {
          op: "table.add",
          table: { id: "t-core-users", name: "users", schema_id: "s-core" },
        }),
      );
      await session.refuse("apply", change(added("s-again", "core")), "conflict");
      await session.refuse("apply", change(added("s-public", "public")), "conflict");
      await session.refuse(
        "apply",
        change({ op: "schema.update", id: "s-core-upper", set: { name: "core" } }),
        "conflict",
      );
      const withSchemas = await session.call("validate", {});
      expect(
        !has(withSchemas.errors, "duplicate_table_name", "t-core-users"),
        "one name in two schemas is a duplicate on PostgreSQL",
      );
      await session.call("apply", change({ op: "dialect.change", dialect: "mysql" }));
      const withoutSchemas = await session.call("validate", {});
      expect(
        has(withoutSchemas.errors, "duplicate_table_name", "t-core-users") &&
          has(withoutSchemas.warnings, "schema_not_exported", "t-core-users"),
        `no duplicate_table_name and schema_not_exported on MySQL: ${JSON.stringify(withoutSchemas)}`,
      );
    },
  },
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
  {
    name: "EX-12.4 validate warns about a one-to-one key that is not unique, a foreign key without an index and an unlinked <name>_id column with its suggested link",
    requires: [
      "open",
      "open:dbtablesketch",
      "validate",
      "apply",
      "undo",
      "op:relationship.update",
      "op:index.delete",
      "op:relationship.delete",
    ],
    covers: {
      requests: ["validate", "apply", "undo"],
      operations: ["relationship.update", "index.delete", "relationship.delete"],
    },
    async run(session) {
      // The blog is clean: posts.user_id has a relationship and an index.
      await session.call("open", { bytes: encodeDocument(blogDiagram()) });

      await session.call("apply", {
        label: "Make it one-to-one",
        merge_key: null,
        ops: [{ op: "relationship.update", id: "r-user-posts", set: { kind: "one_to_one" } }],
      });
      const oneToOne = (await session.call("validate", {})).warnings.find(
        (issue) => issue.code === "one_to_one_not_unique",
      );
      expect(
        oneToOne?.message === "posts.user_id is one-to-one but not unique" &&
          oneToOne.object_ids[0] === "t-posts" &&
          oneToOne.object_ids.includes("c-posts-user") &&
          oneToOne.object_ids.includes("r-user-posts"),
        `no one_to_one_not_unique on posts.user_id: ${JSON.stringify(oneToOne)}`,
      );

      await session.call("apply", {
        label: "Delete index",
        merge_key: null,
        ops: [{ op: "index.delete", id: "i-posts-user" }],
      });
      const withoutIndex = (await session.call("validate", {})).warnings.find(
        (issue) => issue.code === "foreign_key_without_index",
      );
      expect(
        withoutIndex?.message === "posts.user_id is a foreign key without an index" &&
          withoutIndex.object_ids[0] === "t-posts" &&
          withoutIndex.object_ids.includes("c-posts-user"),
        `no foreign_key_without_index on posts.user_id: ${JSON.stringify(withoutIndex)}`,
      );

      await session.call("apply", {
        label: "Delete relationship",
        merge_key: null,
        ops: [{ op: "relationship.delete", id: "r-user-posts" }],
      });
      const unlinked = (await session.call("validate", {})).warnings.find(
        (issue) => issue.code === "id_column_without_relationship",
      );
      expect(
        unlinked?.message === "posts.user_id looks like a foreign key but has no relationship" &&
          unlinked.object_ids[0] === "t-posts" &&
          unlinked.object_ids.includes("c-posts-user") &&
          unlinked.suggested_link?.table_id === "t-users" &&
          unlinked.suggested_link.column_id === "c-users-id",
        `no id_column_without_relationship linking posts.user_id to users.id: ${JSON.stringify(unlinked)}`,
      );

      await session.call("undo", {});
      await session.call("undo", {});
      await session.call("undo", {});
      const restored = await session.call("validate", {});
      expect(
        restored.errors.length === 0 && restored.warnings.length === 0,
        `undo did not clear the warnings: ${JSON.stringify(restored)}`,
      );
    },
  },
];
