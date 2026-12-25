// Diagrams the checks open, written as plain JSON so the suite needs nothing but messages: the
// blog example from 06-data-model.md with short ids.
import type { Diagram } from "../src/index";

export function blogDiagram(): Diagram {
  const bigint = { name: "bigint", params: [], array_dims: 0 };
  const column = (
    id: string,
    name: string,
    extra: Partial<Diagram["schema"]["tables"][number]["columns"][number]> = {},
  ) => ({
    id,
    name,
    type: bigint,
    nullable: false,
    primary_key: false,
    unique: false,
    auto_increment: false,
    identity: null,
    unsigned: false,
    default: null,
    checks: [],
    comment: "",
    ...extra,
  });
  return {
    format: "dbtablesketch",
    format_version: 8,
    id: "d-blog",
    name: "Blog",
    description: "",
    dialect: "postgresql",
    settings: {
      default_table_color: "auto",
      default_column_type: bigint,
      comments_collapsed: false,
      autosave_seconds: null,
      relationship_style: "labels",
      code_relationships: "separate",
    },
    schema: {
      schemas: [],
      enums: [],
      tables: [
        {
          id: "t-users",
          schema_id: null,
          name: "users",
          alias: null,
          comment: "",
          color: null,
          group_id: null,
          columns: [
            column("c-users-id", "id", { primary_key: true, auto_increment: true }),
            column("c-users-email", "email", {
              type: { name: "varchar", params: [255], array_dims: 0 },
              unique: true,
            }),
          ],
          indexes: [],
          checks: [],
          records: null,
        },
        {
          id: "t-posts",
          schema_id: null,
          name: "posts",
          alias: null,
          comment: "",
          color: null,
          group_id: null,
          columns: [
            column("c-posts-id", "id", { primary_key: true, auto_increment: true }),
            column("c-posts-user", "user_id", { nullable: true }),
          ],
          indexes: [
            {
              id: "i-posts-user",
              name: null,
              kind: "index",
              method: null,
              parts: [{ column_id: "c-posts-user", order: "asc" }],
              comment: "",
            },
          ],
          checks: [],
          records: null,
        },
      ],
      relationships: [
        {
          id: "r-user-posts",
          name: "user_posts",
          kind: "many_to_one",
          from: { table_id: "t-posts", column_ids: ["c-posts-user"] },
          to: { table_id: "t-users", column_ids: ["c-users-id"] },
          from_optional: true,
          to_optional: true,
          on_delete: "cascade",
          on_update: null,
          color: null,
          comment: "",
        },
      ],
      groups: [],
      notes: [],
    },
    layout: {
      tables: {
        "t-users": { x: 0, y: 0, width: 240, collapsed: false, locked: false },
        "t-posts": { x: 360, y: 0, width: 240, collapsed: false, locked: false },
      },
      groups: {},
      notes: {},
      relationships: {},
    },
    dbml_text: null,
    meta: {
      created_at: "2026-11-29T10:00:00Z",
      updated_at: "2026-11-29T10:05:00Z",
      app_version: "0.1.0",
    },
  };
}

/** The blog diagram with posts in a "Content" group and a sticky note, for index and render checks. */
export function blogDiagramWithGroupAndNote(): Diagram {
  const diagram = blogDiagram();
  diagram.schema.tables[1]!.group_id = "g-content";
  diagram.schema.groups.push({ id: "g-content", name: "Content", color: null, comment: "" });
  diagram.schema.notes.push({
    id: "n-todo",
    name: null,
    content: "Remember to add tags to posts before the launch next week\nSecond line",
    color: "yellow",
    font_size: "m",
    group_id: null,
  });
  diagram.layout.groups["g-content"] = {
    x: 340,
    y: -40,
    width: 300,
    height: 260,
    collapsed: false,
  };
  diagram.layout.notes["n-todo"] = { x: 0, y: 600, width: 220, height: 140 };
  return diagram;
}

/**
 * The blog diagram with something of every kind: users in an `auth` schema with a table check, a
 * column check and sample data; posts with a `status` enum column, a second index and its group;
 * an unused enum and a sticky note.
 */
export function blogDiagramWithEverything(): Diagram {
  const diagram = blogDiagramWithGroupAndNote();
  const [users, posts] = diagram.schema.tables;
  diagram.schema.schemas.push({ id: "s-auth", name: "auth", comment: "" });
  diagram.schema.enums.push(
    {
      id: "e-status",
      schema_id: null,
      name: "post_status",
      values: [
        { name: "draft", comment: "" },
        { name: "published", comment: "" },
      ],
      comment: "",
    },
    { id: "e-unused", schema_id: null, name: "unused", values: [], comment: "" },
  );
  users!.schema_id = "s-auth";
  users!.checks.push({ id: "k-users-id", name: null, expression: "id > 0" });
  users!.columns[1]!.checks.push({
    id: "k-users-email",
    name: "email_has_at",
    expression: "email like '%@%'",
  });
  users!.records = {
    columns: ["c-users-id", "c-users-email"],
    rows: [
      [1, "ada@example.com"],
      [2, "grace@example.com"],
    ],
  };
  posts!.columns.push({
    id: "c-posts-status",
    name: "status",
    type: { enum_id: "e-status", array_dims: 0 },
    nullable: false,
    primary_key: false,
    unique: false,
    auto_increment: false,
    identity: null,
    unsigned: false,
    default: { kind: "string", value: "draft" },
    checks: [],
    comment: "",
  });
  posts!.indexes.push({
    id: "i-posts-pair",
    name: "posts_pair",
    kind: "unique",
    method: null,
    parts: [
      { column_id: "c-posts-id", order: "asc" },
      { column_id: "c-posts-status", order: "desc" },
    ],
    comment: "",
  });
  return diagram;
}

/** A code mode text of the blog as a person may leave it: comments, tabs, CRLF, emoji, blank ends. */
export const blogDbmlText =
  "// The blog \u{1f4dd}\r\n\r\nTable users {\r\n\tid bigint [pk] // B\u00fccher\r\n}\r\n\n  ";

/** The same diagram as if saved by a future app: a newer format_version and a field we do not know. */
export function blogDiagramFromNewerVersion(): Record<string, unknown> {
  return { ...blogDiagram(), format_version: 9, future_field: { kept: true } };
}

export function encodeDocument(document: unknown): ArrayBuffer {
  return new TextEncoder().encode(JSON.stringify(document, null, 2)).buffer as ArrayBuffer;
}

export function decodeDocument(bytes: ArrayBuffer): Diagram {
  return JSON.parse(new TextDecoder().decode(bytes)) as Diagram;
}

/** The document without `meta`, whose timestamps change with every edit. */
export function withoutMeta(document: Diagram): Omit<Diagram, "meta"> {
  const copy: Partial<Diagram> = structuredClone(document);
  delete copy.meta;
  return copy as Omit<Diagram, "meta">;
}

/** Deep equality that ignores object key order (the writer orders keys its own way). */
export function sameJson(first: unknown, second: unknown): boolean {
  return canonicalJson(first) === canonicalJson(second);
}

function canonicalJson(value: unknown): string {
  if (Array.isArray(value)) {
    return `[${value.map(canonicalJson).join(",")}]`;
  }
  if (value !== null && typeof value === "object") {
    const record = value as Record<string, unknown>;
    return `{${Object.keys(record)
      .sort()
      .map((key) => `${JSON.stringify(key)}:${canonicalJson(record[key])}`)
      .join(",")}}`;
  }
  return JSON.stringify(value);
}
