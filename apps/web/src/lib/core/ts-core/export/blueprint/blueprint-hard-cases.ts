// Diagrams with what is hard for Blueprint's own guesses (EX-04.3, EX-04.4), next to the hard cases
// of the Laravel migrations. One of PostgreSQL: uuid keys with modifiers, a table named in the singular,
// keys to other columns than `id`, keys to the table itself, names a model has already, a schema
// that is PostgreSQL's own, and indexes without a btree. One of SQL Server: what Laravel or its database
// would do otherwise there.
import type { Column, Diagram, Relationship, Schema, Table } from "@dbtablesketch/core-protocol";
import { blogDiagram } from "@dbtablesketch/core-protocol/conformance";

import { columnOf, indexOf, relationshipOf, tableOf, typeOf } from "../sqlite-hard-cases";

const uuidOf = (id: string, settings: Partial<Column> = {}): Column =>
  columnOf(id, typeOf("uuid"), settings);
const keyOf = (tableName: string): Column => uuidOf(`${tableName}.id`, { primary_key: true });
const ascending = (columnId: string) => ({ column_id: columnId, order: "asc" as const });

type HardCases = {
  name: string;
  dialect: Diagram["dialect"];
  schemas: Schema[];
  tables: Table[];
  relationships: Relationship[];
};

function diagramOf({ name, dialect, ...parts }: HardCases): Diagram {
  const diagram = blogDiagram();
  return {
    ...diagram,
    name,
    dialect,
    schema: { ...diagram.schema, enums: [], groups: [], notes: [], ...parts },
    layout: {
      ...diagram.layout,
      groups: {},
      notes: {},
      relationships: {},
      tables: Object.fromEntries(
        parts.tables.map((table, position) => [
          table.id,
          { x: position * 360, y: 0, width: 240, collapsed: false, locked: false },
        ]),
      ),
    },
  };
}

export function blueprintHardCases(): Diagram {
  const tables = [
    tableOf("user", { schema_id: "s-public", columns: [keyOf("user")] }),
    tableOf("courses", {
      schema_id: "s-public",
      columns: [
        keyOf("courses"),
        columnOf("courses.code", typeOf("varchar", [20]), { unique: true }),
        uuidOf("courses.parent_id", { nullable: true }),
      ],
    }),
    tableOf("trips", {
      columns: [
        keyOf("trips"),
        uuidOf("trips.user_id"),
        uuidOf("trips.owner", { nullable: true, comment: "Who owns it" }),
        columnOf("trips.course_code", typeOf("varchar", [20]), {
          default: { kind: "string", value: "A" },
          comment: "The course",
        }),
        columnOf("trips.stops", typeOf("integer")),
        columnOf("trips.labels", typeOf("json"), { nullable: true }),
        columnOf("trips.words", typeOf("jsonb"), { nullable: true }),
      ],
      indexes: [
        indexOf("i-labels", { parts: [ascending("trips.labels")] }),
        indexOf("i-words", { method: "gin", parts: [ascending("trips.words")] }),
        indexOf("i-stops", { method: "BTREE", parts: [ascending("trips.stops")] }),
        indexOf("i-stops-again", { method: "hash", parts: [ascending("trips.stops")] }),
      ],
    }),
    tableOf("stops", {
      columns: [
        keyOf("stops"),
        uuidOf("stops.load_id", {
          unique: true,
          comment: "Its load",
          default: { kind: "string", value: "00000000-0000-0000-0000-000000000000" },
        }),
        columnOf("stops.course", typeOf("text")),
        uuidOf("stops.course_id"),
      ],
    }),
    tableOf("trip_papers", {
      columns: [
        uuidOf("trip_papers.trip_id", { primary_key: true }),
        uuidOf("trip_papers.first_reader_id", { nullable: true }),
        uuidOf("trip_papers.second_reader_id", { nullable: true }),
      ],
    }),
    tableOf("extras", { columns: [keyOf("extras")] }),
  ];
  return diagramOf({
    name: "Hard cases\nof Blueprint",
    dialect: "postgresql",
    schemas: [{ id: "s-public", name: "public", comment: "" }],
    tables,
    relationships: [
      relationshipOf("r-user", ["trips.user_id"], ["user.id"]),
      relationshipOf("r-owner", ["trips.owner"], ["user.id"], { on_delete: "set_null" }),
      relationshipOf("r-course", ["trips.course_code"], ["courses.code"], {
        on_delete: "set_default",
        on_update: "cascade",
      }),
      relationshipOf("r-course-again", ["trips.course_code"], ["courses.code"]),
      relationshipOf("r-parent", ["courses.parent_id"], ["courses.id"]),
      relationshipOf("r-stop-load", ["stops.load_id"], ["trips.id"], { on_delete: "cascade" }),
      relationshipOf("r-stop-course", ["stops.course_id"], ["courses.id"]),
      relationshipOf("r-papers", ["trip_papers.trip_id"], ["trips.id"], {
        kind: "one_to_one",
        on_delete: "cascade",
      }),
      relationshipOf("r-first", ["trip_papers.first_reader_id"], ["extras.id"]),
      relationshipOf("r-second", ["trip_papers.second_reader_id"], ["extras.id"]),
      relationshipOf("r-extra", ["extras.id"], ["stops.id"], { kind: "one_to_one" }),
    ],
  });
}

export function sqlserverBlueprintHardCases(): Diagram {
  const countingKey = (tableName: string): Column =>
    columnOf(`${tableName}.id`, typeOf("int"), { primary_key: true, auto_increment: true });
  const number = (id: string, settings: Partial<Column> = {}): Column =>
    columnOf(id, typeOf("int"), settings);
  const longName = `a_column_of_a_long_name_${"and_more_of_it_".repeat(6)}end`;
  const tables = [
    tableOf("customers", {
      schema_id: "s-dbo",
      columns: [
        countingKey("customers"),
        columnOf("customers.code", typeOf("varchar", [20]), { unique: true }),
        columnOf("customers.phone", typeOf("nvarchar", [32]), { nullable: true, unique: true }),
        columnOf("customers.about", typeOf("varchar", ["max"]), { nullable: true }),
        columnOf("customers.level", typeOf("enum", [], ["new", "old friend"]), {
          default: { kind: "string", value: "new" },
        }),
        columnOf("customers.interests", typeOf("set", [], ["music", "films"]), { nullable: true }),
        columnOf("customers.balance", typeOf("money"), {
          default: { kind: "number", value: 0.5 },
        }),
        columnOf("customers.country", typeOf("char", [2]), { nullable: true }),
        columnOf("customers.version", typeOf("rowversion")),
        columnOf("customers.seen_at", typeOf("datetime2", [0]), { nullable: true }),
        number("customers.friend_id", { nullable: true }),
        columnOf("customers.created_at", typeOf("datetime"), { nullable: true }),
        columnOf("customers.updated_at", typeOf("datetime"), { nullable: true }),
      ],
      indexes: [
        indexOf("i-about", { parts: [ascending("customers.about")] }),
        indexOf("i-country", {
          kind: "unique",
          parts: [ascending("customers.country"), ascending("customers.seen_at")],
        }),
      ],
    }),
    tableOf("orders", {
      columns: [
        countingKey("orders"),
        number("orders.customer_id"),
        columnOf("orders.placed_at", typeOf("datetime"), {
          default: { kind: "expression", value: "GETDATE()" },
        }),
      ],
    }),
    tableOf("invoices", {
      columns: [
        countingKey("invoices"),
        number("invoices.customer_id"),
        number("invoices.order_id"),
        number("invoices.long", { name: longName }),
      ],
      indexes: [indexOf("i-long", { parts: [ascending("invoices.long")] })],
    }),
    tableOf("lines", {
      columns: [
        number("lines.invoice_id"),
        number("lines.place"),
        columnOf("lines.gift_for", typeOf("varchar", [20])),
        columnOf("lines.count", typeOf("decimal", [9, 0]), { auto_increment: true }),
      ],
      indexes: [
        indexOf("i-lines-key", {
          kind: "primary",
          parts: [{ column_id: "lines.place", order: "desc" }, ascending("lines.invoice_id")],
        }),
      ],
    }),
  ];
  return diagramOf({
    name: "Hard cases of Blueprint on SQL Server",
    dialect: "sqlserver",
    schemas: [{ id: "s-dbo", name: "dbo", comment: "" }],
    tables,
    relationships: [
      relationshipOf("r-friend", ["customers.friend_id"], ["customers.id"], {
        on_delete: "cascade",
      }),
      relationshipOf("r-customer", ["orders.customer_id"], ["customers.id"], {
        on_delete: "cascade",
        on_update: "restrict",
      }),
      relationshipOf("r-code", ["lines.gift_for"], ["customers.code"], {
        on_delete: "set_default",
      }),
      relationshipOf("r-order", ["invoices.order_id"], ["orders.id"], { on_delete: "cascade" }),
      // A second way from a customer to its invoices.
      relationshipOf("r-payer", ["invoices.customer_id"], ["customers.id"], {
        on_delete: "cascade",
      }),
      relationshipOf("r-invoice", ["lines.invoice_id"], ["invoices.id"], {
        on_delete: "cascade",
        on_update: "cascade",
      }),
    ],
  });
}
