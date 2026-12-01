// The MySQL sample diagram (feature 13): a blog, with every case the real canvas is compared
// against in MySQL terms: unsigned auto-increment ids, `enum` and `set` columns with their own
// values (one without values yet), `tinyint(1)` flags, `datetime` defaults of CURRENT_TIMESTAMP,
// `json`, a one-to-one, two self-references, two lines between the same tables, optional ends,
// junctions with composite primary keys, a hand-shaped line, a bent line, a reversed flow, a
// table with many columns, a wide table, a name too long for its table, a table with no
// columns, groups of one and of several tables, and tables in no group. It opens in the same
// preview editor as the online shop.
import type {
  ColumnKeyType,
  SampleColumn,
  SampleDiagramData,
  SampleRelationship,
  SampleTable,
} from "./sample-schema.ts";

type ColumnOptions = {
  key?: ColumnKeyType;
  isNullable?: boolean;
  comment?: string;
  values?: string[];
  isUnsigned?: boolean;
  isAutoIncrement?: boolean;
  defaultValue?: string;
};

function columnsOf(tableId: string, rows: [string, string, ColumnOptions?][]): SampleColumn[] {
  return rows.map(([name, type, options = {}]) => ({
    id: `${tableId}.${name}`,
    name,
    type,
    keyType: options.key ?? "none",
    isNullable: options.isNullable ?? false,
    ...(options.comment ? { comment: options.comment } : {}),
    ...(options.values ? { enumValues: options.values } : {}),
    ...(options.isUnsigned ? { isUnsigned: true } : {}),
    ...(options.isAutoIncrement ? { isAutoIncrement: true } : {}),
    ...(options.defaultValue ? { defaultValue: options.defaultValue } : {}),
  }));
}

/** An unsigned auto-increment `int` primary key, the usual MySQL id. */
const idColumn: [string, string, ColumnOptions] = [
  "id",
  "int",
  { key: "primary", isUnsigned: true, isAutoIncrement: true },
];
const unsignedInt = (options: ColumnOptions = {}): ColumnOptions => ({
  isUnsigned: true,
  ...options,
});

function blogTables(): SampleTable[] {
  return [
    {
      id: "users",
      name: "users",
      color: "blue",
      groupId: "people",
      comment: "Readers, authors and editors",
      x: 20,
      y: 50,
      width: 250,
      columns: columnsOf("users", [
        idColumn,
        ["email", "varchar(255)", { key: "unique" }],
        ["display_name", "varchar(80)"],
        [
          "role",
          "enum",
          { values: ["reader", "author", "editor", "admin"], defaultValue: "'reader'" },
        ],
        ["is_active", "tinyint(1)", { defaultValue: "1" }],
        ["created_at", "datetime", { defaultValue: "CURRENT_TIMESTAMP" }],
      ]),
      indexes: [],
    },
    {
      id: "author_profiles",
      name: "author_profiles",
      color: "blue",
      groupId: "people",
      x: 340,
      y: 80,
      width: 240,
      columns: columnsOf("author_profiles", [
        ["user_id", "int", { key: "primary", isUnsigned: true }],
        ["bio", "text", { isNullable: true }],
        ["website", "varchar(255)", { isNullable: true }],
        ["social_links", "json", { isNullable: true }],
      ]),
      indexes: [],
    },
    {
      id: "posts",
      name: "posts",
      color: "teal",
      groupId: "content",
      x: 1030,
      y: 400,
      width: 260,
      columns: columnsOf("posts", [
        idColumn,
        ["author_id", "int", unsignedInt({ key: "index" })],
        ["editor_id", "int", unsignedInt({ key: "index", isNullable: true })],
        ["category_id", "int", unsignedInt({ key: "index", isNullable: true })],
        ["title", "varchar(200)"],
        ["slug", "varchar(220)", { key: "unique" }],
        [
          "status",
          "enum",
          { values: ["draft", "review", "published", "archived"], defaultValue: "'draft'" },
        ],
        ["flags", "set", { values: ["featured", "pinned", "sponsored"], isNullable: true }],
        ["body", "longtext"],
        ["published_at", "datetime", { isNullable: true }],
        ["view_count", "bigint", unsignedInt({ defaultValue: "0" })],
      ]),
      indexes: [],
    },
    {
      id: "post_revisions",
      name: "post_revisions",
      color: "teal",
      groupId: "content",
      x: 1360,
      y: 490,
      width: 240,
      columns: columnsOf("post_revisions", [
        ["id", "bigint", { key: "primary", isUnsigned: true, isAutoIncrement: true }],
        ["post_id", "int", unsignedInt()],
        ["body", "longtext"],
        ["created_at", "datetime", { defaultValue: "CURRENT_TIMESTAMP" }],
      ]),
      indexes: [],
    },
    {
      id: "categories",
      name: "categories",
      color: "violet",
      groupId: "content",
      x: 720,
      y: 490,
      width: 240,
      columns: columnsOf("categories", [
        idColumn,
        ["parent_id", "int", unsignedInt({ key: "index", isNullable: true })],
        ["name", "varchar(80)"],
        ["sort_order", "smallint", unsignedInt({ defaultValue: "0" })],
      ]),
      indexes: [],
    },
    {
      id: "tags",
      name: "tags",
      color: "amber",
      groupId: "tagging",
      x: 1740,
      y: 170,
      width: 220,
      columns: columnsOf("tags", [idColumn, ["name", "varchar(50)", { key: "unique" }]]),
      indexes: [],
    },
    {
      id: "post_tags",
      name: "post_tags",
      color: "amber",
      groupId: "tagging",
      x: 2030,
      y: 170,
      width: 220,
      columns: columnsOf("post_tags", [
        ["post_id", "int", { key: "primary", isUnsigned: true }],
        ["tag_id", "int", { key: "primary", isUnsigned: true }],
      ]),
      indexes: [],
    },
    {
      id: "comments",
      name: "comments",
      color: "rose",
      groupId: "discussion",
      x: 1740,
      y: 370,
      width: 250,
      columns: columnsOf("comments", [
        ["id", "bigint", { key: "primary", isUnsigned: true, isAutoIncrement: true }],
        ["post_id", "int", unsignedInt({ key: "index" })],
        ["parent_id", "bigint", unsignedInt({ key: "index", isNullable: true })],
        [
          "author_id",
          "int",
          unsignedInt({ key: "index", isNullable: true, comment: "Empty for guests" }),
        ],
        ["body", "text"],
        ["status", "enum", { values: ["pending", "approved", "spam"], defaultValue: "'pending'" }],
        ["created_at", "datetime", { defaultValue: "CURRENT_TIMESTAMP" }],
      ]),
      indexes: [],
    },
    {
      id: "media",
      name: "media",
      color: "green",
      groupId: "media",
      x: 1740,
      y: 700,
      width: 240,
      columns: columnsOf("media", [
        idColumn,
        ["uploader_id", "int", unsignedInt({ key: "index" })],
        ["file_name", "varchar(255)"],
        ["mime_type", "varchar(100)"],
        ["size_bytes", "int", unsignedInt()],
        ["width", "smallint", unsignedInt({ isNullable: true })],
        ["height", "smallint", unsignedInt({ isNullable: true })],
        ["uploaded_at", "datetime", { defaultValue: "CURRENT_TIMESTAMP" }],
      ]),
      indexes: [],
    },
    {
      id: "post_media",
      name: "post_media",
      color: "green",
      groupId: "media",
      x: 2050,
      y: 770,
      width: 230,
      columns: columnsOf("post_media", [
        ["post_id", "int", { key: "primary", isUnsigned: true }],
        ["media_id", "int", { key: "primary", isUnsigned: true }],
        ["position", "tinyint", unsignedInt({ defaultValue: "0" })],
      ]),
      indexes: [],
    },
    {
      id: "page_views",
      name: "page_views",
      color: "rose",
      comment: "One row per view, for the stats page",
      x: 0,
      y: 310,
      width: 340,
      columns: columnsOf("page_views", [
        ["id", "bigint", { key: "primary", isUnsigned: true, isAutoIncrement: true }],
        ["post_id", "int", unsignedInt({ key: "index" })],
        ["visitor_hash", "char(64)"],
        ["referrer", "varchar(255)", { isNullable: true }],
        ["utm_source", "varchar(64)", { isNullable: true }],
        ["utm_medium", "varchar(64)", { isNullable: true }],
        ["utm_campaign", "varchar(64)", { isNullable: true }],
        ["country", "char(2)", { isNullable: true }],
        ["device", "enum", { values: ["desktop", "tablet", "phone", "bot"] }],
        ["browser", "varchar(40)", { isNullable: true }],
        ["viewed_at", "datetime", { key: "index", defaultValue: "CURRENT_TIMESTAMP" }],
        ["duration_ms", "int", unsignedInt({ isNullable: true })],
      ]),
      indexes: [],
    },
    {
      id: "site_settings",
      name: "site_settings",
      color: "violet",
      x: 0,
      y: 700,
      width: 240,
      columns: columnsOf("site_settings", [
        ["setting_key", "varchar(64)", { key: "primary" }],
        ["value", "json"],
        ["theme", "enum", { values: [], comment: "Themes still to be decided" }],
      ]),
      indexes: [],
    },
    {
      id: "newsletter_subscriptions_with_double_opt_in",
      name: "newsletter_subscriptions_with_double_opt_in",
      color: "blue",
      x: 0,
      y: 860,
      width: 220,
      columns: columnsOf("newsletter_subscriptions_with_double_opt_in", [
        idColumn,
        ["email", "varchar(255)", { key: "unique" }],
        ["confirmation_email_last_sent_at", "datetime", { isNullable: true }],
        ["is_confirmed", "tinyint(1)", { defaultValue: "0" }],
      ]),
      indexes: [],
    },
    {
      id: "legacy_imports",
      name: "legacy_imports",
      color: "amber",
      comment: "Columns still to come",
      x: 0,
      y: 1050,
      width: 220,
      columns: [],
      indexes: [],
    },
  ];
}

function relationship(
  from: string,
  to: string,
  details: Partial<Omit<SampleRelationship, "id" | "fromTableId" | "fromColumnId">> = {},
): SampleRelationship {
  const [fromTableId = "", fromColumnName = ""] = from.split(".");
  const [toTableId = "", toColumnName = ""] = to.split(".");
  return {
    id: `${from}->${to}`,
    kind: "many_to_one",
    fromOptional: false,
    toOptional: true,
    onDelete: null,
    onUpdate: null,
    ...details,
    fromTableId,
    fromColumnId: `${fromTableId}.${fromColumnName}`,
    toTableId: details.toTableId ?? toTableId,
    toColumnId: details.toColumnId ?? `${toTableId}.${toColumnName}`,
  };
}

function blogRelationships(): SampleRelationship[] {
  return [
    relationship("author_profiles.user_id", "users.id", {
      kind: "one_to_one",
      toOptional: false,
      onDelete: "cascade",
    }),
    // Two lines between posts and users; the editor's is optional and bent.
    relationship("posts.author_id", "users.id", { onDelete: "restrict" }),
    relationship("posts.editor_id", "users.id", {
      fromOptional: true,
      onDelete: "set_null",
      bend: { x: 18, y: 0 },
    }),
    relationship("posts.category_id", "categories.id", {
      fromOptional: true,
      toOptional: true,
      onDelete: "set_null",
    }),
    relationship("categories.parent_id", "categories.id", {
      fromOptional: true,
      onDelete: "cascade",
    }),
    relationship("post_revisions.post_id", "posts.id", { onDelete: "cascade" }),
    relationship("post_tags.post_id", "posts.id", { onDelete: "cascade" }),
    relationship("post_tags.tag_id", "tags.id", { onDelete: "cascade", isFlowReversed: true }),
    relationship("comments.post_id", "posts.id", { onDelete: "cascade" }),
    relationship("comments.parent_id", "comments.id", {
      fromOptional: true,
      onDelete: "cascade",
    }),
    // A hand-shaped line: along the top of the diagram, clear of every group.
    relationship("comments.author_id", "users.id", {
      fromOptional: true,
      onDelete: "set_null",
      onUpdate: "cascade",
      route: { fromSide: "left", toSide: "right", verticalXs: [1680, 300], horizontalYs: [-20] },
    }),
    relationship("media.uploader_id", "users.id", { onDelete: "restrict" }),
    relationship("post_media.post_id", "posts.id", { onDelete: "cascade" }),
    relationship("post_media.media_id", "media.id", { onDelete: "cascade" }),
  ];
}

export function blogSample(): SampleDiagramData {
  return {
    dialect: "mysql",
    tables: blogTables(),
    relationships: blogRelationships(),
    groups: [
      { id: "people", name: "People", color: "blue" },
      { id: "content", name: "Content", color: "teal" },
      { id: "tagging", name: "Tagging", color: "orange" },
      { id: "discussion", name: "Discussion", color: "rose" },
      { id: "media", name: "Media", color: "green" },
    ],
    notes: [
      {
        id: "note-two-authors",
        text: "Two lines from posts to users: who wrote it and who edited it.",
        color: "yellow",
        fontSize: "small",
        x: 640,
        y: 60,
        width: 260,
        height: 120,
      },
      {
        id: "note-junctions",
        text: "post_tags and post_media are junctions: their two key columns are the primary key.",
        color: "purple",
        fontSize: "medium",
        x: 2300,
        y: 170,
        width: 280,
        height: 140,
      },
      {
        id: "note-ungrouped",
        text: "Tables in no group sit on their own.",
        color: "teal",
        fontSize: "large",
        x: 380,
        y: 860,
        width: 240,
        height: 130,
      },
    ],
    enums: [],
  };
}
