// One diagram with what is hard to write as Laravel migrations (EX-03.4), given to each dialect as
// far as its types allow: a cycle of two tables, tables that name themselves, keys of two columns,
// long names, indexes of every kind, checks, enums, a type without a Blueprint method, a counting
// column outside the key, comments with quotes and line breaks, and names that hold a quote, a
// space, a `$`, or what Laravel splits a name at.
import type { Column, ColumnType, Diagram, Index, Table } from "@dbtablesketch/core-protocol";
import { blogDiagram } from "@dbtablesketch/core-protocol/conformance";

import { checkOf, columnOf, indexOf, relationshipOf, tableOf, typeOf } from "../sqlite-hard-cases";

export const laravelHardCaseDialects = [
  "mysql",
  "mariadb",
  "postgresql",
  "sqlite",
  "sqlserver",
] as const;
export type LaravelHardCaseDialect = (typeof laravelHardCaseDialects)[number];

/** What each dialect calls the types the diagram needs. */
type DialectTypes = {
  /** A type Blueprint has no method for. */
  withoutMethod: ColumnType;
  /** A key that does not count. */
  code: ColumnType;
  wholeNumber: ColumnType;
  /** Of the two columns `timestamps()` makes. */
  moment: ColumnType;
  /** The name of a text with a length. */
  shortText: string;
  longText: ColumnType;
};

const mysqlTypes: DialectTypes = {
  withoutMethod: typeOf("bit", [8]),
  code: typeOf("char", [36]),
  wholeNumber: typeOf("int"),
  moment: typeOf("timestamp"),
  shortText: "varchar",
  longText: typeOf("text"),
};

const typesOfDialect: Record<LaravelHardCaseDialect, DialectTypes> = {
  mysql: mysqlTypes,
  mariadb: { ...mysqlTypes, withoutMethod: typeOf("inet6") },
  postgresql: {
    withoutMethod: typeOf("interval"),
    code: typeOf("uuid"),
    wholeNumber: typeOf("integer"),
    moment: typeOf("timestamp"),
    shortText: "varchar",
    longText: typeOf("text"),
  },
  sqlite: {
    withoutMethod: typeOf("boolean"),
    code: typeOf("text"),
    wholeNumber: typeOf("integer"),
    moment: typeOf("datetime"),
    shortText: "varchar",
    longText: typeOf("text"),
  },
  sqlserver: {
    withoutMethod: typeOf("xml"),
    code: typeOf("uniqueidentifier"),
    wholeNumber: typeOf("int"),
    moment: typeOf("datetime2"),
    shortText: "nvarchar",
    longText: typeOf("nvarchar", ["max"]),
  },
};

const ascending = (columnId: string) => ({ column_id: columnId, order: "asc" as const });
const descending = (columnId: string) => ({ column_id: columnId, order: "desc" as const });

export function laravelHardCases(dialect: LaravelHardCaseDialect): Diagram {
  const types = typesOfDialect[dialect];
  const isMysqlFamily = dialect === "mysql" || dialect === "mariadb";
  const isSqlserver = dialect === "sqlserver";
  const shortText = (length: number) => typeOf(types.shortText, [length]);
  // SQL Server takes no circle of actions, nor one on a key to its own table (error 1785).
  const setNullInCircle = isSqlserver ? "no_action" : "set_null";
  const countingKey = (id: string): Column =>
    columnOf(id, typeOf(dialect === "sqlite" ? "integer" : "bigint"), {
      primary_key: true,
      auto_increment: true,
      unsigned: isMysqlFamily,
    });
  /** A column for a foreign key to a counting key. */
  const reference = (id: string, settings: Partial<Column> = {}): Column =>
    columnOf(id, typeOf("bigint"), { unsigned: isMysqlFamily, nullable: true, ...settings });

  const authors = tableOf("authors", {
    comment: 'People who write,\nit\'s "them" in C:\\authors',
    columns: [
      countingKey("authors.id"),
      columnOf("authors.name", shortText(80), {
        comment: 'It\'s the "pen name"\nor the real one',
      }),
      reference("authors.mentor_id", { comment: "Another author" }),
      reference("authors.favorite_book_id"),
    ],
  });

  const books = tableOf("books", {
    comment: "Everything in print",
    columns: [
      countingKey("books.id"),
      reference("books.author_id", { nullable: false }),
      reference("books.translator_id", { unique: true }),
      columnOf("books.category_code", types.code, { nullable: true }),
      columnOf("books.title", shortText(120), { unique: true }),
      columnOf("books.summary", types.longText, { nullable: true }),
      columnOf("books.price", typeOf("decimal", [8, 2]), {
        default: { kind: "number", value: 9.5 },
        checks: [checkOf("k-price", "books_price_positive", "price >= 0")],
      }),
      columnOf("books.pages", types.wholeNumber, {
        checks: [
          checkOf("k-pages-low", null, "pages > 0"),
          checkOf("k-pages-high", null, "pages < 9000"),
        ],
      }),
      columnOf("books.extra", types.withoutMethod, { nullable: true }),
      columnOf("books.created_at", types.moment, { nullable: true }),
      columnOf("books.updated_at", types.moment, { nullable: true }),
    ],
    indexes: [
      indexOf("i-title", { kind: "unique", parts: [ascending("books.title")] }),
      indexOf("i-newest", {
        name: "books_newest",
        parts: [descending("books.created_at"), ascending("books.title")],
        comment: "The newest first\nthen by title",
      }),
      indexOf("i-pages", {
        name: "books_pages",
        method: isMysqlFamily ? "HASH" : dialect === "postgresql" ? "BRIN" : null,
        parts: [ascending("books.pages")],
      }),
      indexOf("i-price", {
        name: "books_price",
        method: dialect === "sqlite" ? null : "btree",
        parts: [descending("books.price")],
      }),
      indexOf("i-author", {
        kind: "unique",
        parts: [ascending("books.author_id"), descending("books.title")],
      }),
      indexOf("i-lower", {
        parts: [{ expression: "lower(title)", order: "asc" }],
      }),
      // SQL Server has no index on a part of a text, and none on one without a limit.
      ...(isSqlserver
        ? []
        : [
            indexOf("i-summary", {
              name: "books_summary",
              parts: [{ ...ascending("books.summary"), length: 20 }],
            }),
          ]),
      ...(isMysqlFamily
        ? [
            indexOf("i-words", {
              name: "books_words",
              method: "FULLTEXT",
              parts: [ascending("books.summary")],
            }),
            indexOf("i-extra", {
              name: "books_extra",
              parts: [ascending("books.extra")],
              comment: "It's for the reports",
            }),
          ]
        : []),
    ] satisfies Index[],
    checks: [
      checkOf("k-books", "books_worth_it", "price < 1000 OR pages > 10"),
      checkOf("k-title", null, "title <> 'it''s \\ nothing'"),
    ],
  });

  // Its key does not count, so the foreign key to itself has to wait for it.
  const categories = tableOf("categories", {
    schema_id: "s-library",
    columns: [
      columnOf("categories.id", types.code, { primary_key: true }),
      columnOf("categories.parent_id", types.code, { nullable: true }),
      columnOf("categories.kind", typeOf("enum", [], ["fiction", "it's real"]), {
        default: { kind: "string", value: "it's real" },
      }),
    ],
    indexes: [indexOf("i-parent", { parts: [ascending("categories.parent_id")] })],
  });

  const shelves = tableOf("shelves", {
    columns: [
      columnOf("shelves.room", shortText(40)),
      columnOf("shelves.number", types.wholeNumber),
    ],
    indexes: [
      indexOf("i-shelves-key", {
        name: "shelves_key",
        kind: "primary",
        parts: [ascending("shelves.room"), ascending("shelves.number")],
      }),
    ],
  });

  const copies = tableOf("copies", {
    columns: [
      countingKey("copies.id"),
      columnOf("copies.room", shortText(40), { nullable: true }),
      columnOf("copies.shelf_number", types.wholeNumber, { nullable: true }),
      columnOf(
        "copies.status",
        { enum_id: "e-status", array_dims: 0 },
        { default: { kind: "string", value: "it's out" } },
      ),
      reference("copies.last_person_who_was_seen_with_this_copy_in_their_hands_id"),
      // PostgreSQL's `?` asks whether a key is there, and PDO takes one for a value to fill in.
      ...(dialect === "postgresql"
        ? [
            columnOf("copies.labels", typeOf("jsonb"), {
              nullable: true,
              checks: [checkOf("k-labels", "copies_not_lost", "NOT labels ? 'lost?'")],
            }),
          ]
        : []),
    ],
    indexes: [
      indexOf("i-status", {
        // SQLite's index names are of the whole database, so this one is taken there.
        name: dialect === "sqlite" ? "books_pages" : "copies_status",
        parts: [ascending("copies.status")],
      }),
      indexOf("i-place", {
        name: "copies_place",
        kind: "unique",
        parts: [ascending("copies.room"), ascending("copies.shelf_number")],
      }),
      ...(dialect === "postgresql"
        ? [
            indexOf("i-rare", {
              name: "copies_rare",
              parts: [{ expression: "labels ? 'rare'", order: "asc" as const }],
            }),
          ]
        : []),
    ],
  });

  // MySQL takes a counting column only with a key, which is not the primary one here.
  const tickets = tableOf("tickets", {
    columns: [
      columnOf("tickets.code", shortText(20), { primary_key: true }),
      columnOf("tickets.number", types.wholeNumber, {
        auto_increment: true,
        unique: true,
        comment: "Counts up",
      }),
    ],
  });

  const lists = tableOf("lists", {
    name: "Reader's $ list",
    columns: [
      columnOf("lists.id", types.wholeNumber, { primary_key: true }),
      columnOf("lists.title", shortText(40), { name: 'it\'s a "title"', unique: true }),
      columnOf("lists.price", types.wholeNumber, {
        name: "price in $",
        nullable: true,
        comment: "What {$this} costs",
      }),
    ],
    indexes: [indexOf("i-lists", { parts: [ascending("lists.price")] })],
  });

  const daily = tableOf("daily", {
    name: "stats.daily",
    comment: "One row\nfor each day",
    columns: [
      columnOf("daily.id", types.wholeNumber, { primary_key: true }),
      columnOf("daily.visits", types.wholeNumber, {
        name: "visits->total",
        comment: "All of them",
      }),
      columnOf("daily.day", typeOf("date"), { name: "day as text" }),
      columnOf("daily.note", types.wholeNumber, { name: "note.id", nullable: true }),
      reference("daily.author_id"),
    ],
    indexes: [indexOf("i-daily", { name: "daily_day", parts: [ascending("daily.day")] })],
  });

  const dailyNotes = tableOf("daily_notes", {
    columns: [
      columnOf("daily_notes.id", types.wholeNumber, { primary_key: true }),
      columnOf("daily_notes.day_id", types.wholeNumber, { nullable: true }),
    ],
    indexes: [
      indexOf("i-notes", { name: "notes.by_day", parts: [ascending("daily_notes.day_id")] }),
    ],
  });

  /**
   * What only SQL Server has: named keys on a counter, their order, a counter's
   * own steps, and one counter in a table.
   */
  const sqlserverTables = [
    tableOf("stops", {
      columns: [
        countingKey("stops.id"),
        columnOf("stops.place", typeOf("geography")),
        columnOf("stops.seen_at", types.moment, {
          default: { kind: "expression", value: "CURRENT_TIMESTAMP" },
        }),
        columnOf("stops.kind", shortText(20), { default: { kind: "string", value: "it's café" } }),
        columnOf("stops.is_open", typeOf("bit"), { default: { kind: "boolean", value: true } }),
      ],
      indexes: [
        indexOf("i-stops-key", {
          name: "stops_key",
          kind: "primary",
          parts: [ascending("stops.id")],
        }),
        indexOf("i-stops-place", {
          name: "stops_place",
          method: "spatial",
          parts: [ascending("stops.place")],
        }),
      ],
    }),
    tableOf("receipts", {
      columns: [
        columnOf("receipts.number", typeOf("bigint"), {
          primary_key: true,
          auto_increment: true,
          identity: { seed: 1000, increment: 10 },
        }),
        reference("receipts.corrects_number"),
      ],
      indexes: [
        indexOf("i-receipts-key", {
          name: "receipts_newest",
          kind: "primary",
          parts: [descending("receipts.number")],
        }),
      ],
    }),
    tableOf("visits", {
      columns: [
        columnOf("visits.count", types.wholeNumber, { auto_increment: true }),
        columnOf("visits.day", typeOf("date")),
        columnOf("visits.guests", types.wholeNumber, { auto_increment: true }),
      ],
    }),
  ];

  const tables: Table[] = [
    copies,
    authors,
    books,
    categories,
    shelves,
    tickets,
    lists,
    daily,
    dailyNotes,
    ...(isSqlserver ? sqlserverTables : []),
  ];
  const diagram = blogDiagram();
  return {
    ...diagram,
    name: "Hard cases",
    dialect,
    schema: {
      ...diagram.schema,
      schemas: [{ id: "s-library", name: "library", comment: isSqlserver ? "It's for books" : "" }],
      enums: [
        {
          id: "e-status",
          schema_id: "s-library",
          name: "Copy Status",
          values: [
            { name: "in", comment: "" },
            { name: "it's out", comment: "" },
          ],
          comment: "",
        },
      ],
      groups: [],
      notes: [],
      tables,
      relationships: [
        relationshipOf("r-mentor", ["authors.mentor_id"], ["authors.id"], {
          on_delete: setNullInCircle,
        }),
        relationshipOf("r-favorite", ["authors.favorite_book_id"], ["books.id"], {
          on_delete: setNullInCircle,
        }),
        relationshipOf("r-author", ["books.author_id"], ["authors.id"], {
          name: "books_written_by",
          on_delete: "cascade",
          on_update: "restrict",
        }),
        relationshipOf("r-translator", ["books.translator_id"], ["authors.id"]),
        relationshipOf("r-category", ["books.category_code"], ["categories.id"], {
          on_update: "no_action",
        }),
        relationshipOf("r-parent", ["categories.parent_id"], ["categories.id"]),
        relationshipOf(
          "r-shelf",
          ["copies.room", "copies.shelf_number"],
          ["shelves.room", "shelves.number"],
          {
            name: "copies_shelf",
            on_delete: "restrict",
            on_update: "cascade",
          },
        ),
        relationshipOf(
          "r-person",
          ["copies.last_person_who_was_seen_with_this_copy_in_their_hands_id"],
          ["authors.id"],
        ),
        relationshipOf("r-readers", ["authors.id"], ["categories.id"], { kind: "many_to_many" }),
        relationshipOf("r-daily-author", ["daily.author_id"], ["authors.id"]),
        relationshipOf("r-daily-note", ["daily.note"], ["daily_notes.id"]),
        relationshipOf("r-note-day", ["daily_notes.day_id"], ["daily.id"]),
        ...(isSqlserver
          ? [relationshipOf("r-corrects", ["receipts.corrects_number"], ["receipts.number"])]
          : []),
      ],
    },
    layout: {
      ...diagram.layout,
      groups: {},
      notes: {},
      relationships: {},
      tables: Object.fromEntries(
        tables.map((table, position) => [
          table.id,
          { x: position * 360, y: 0, width: 240, collapsed: false, locked: false },
        ]),
      ),
    },
  };
}
