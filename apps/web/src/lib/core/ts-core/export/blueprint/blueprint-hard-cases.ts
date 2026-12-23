// A PostgreSQL diagram with what is hard for Blueprint's own guesses (EX-04.3, EX-04.4), next to the
// hard cases of the Laravel migrations: uuid keys with modifiers, a table named in the singular,
// keys to other columns than `id`, keys to the table itself, names a model has already, a schema
// that is PostgreSQL's own, and indexes without a btree.
import type { Column, Diagram } from "@dbtablesketch/core-protocol";
import { blogDiagram } from "@dbtablesketch/core-protocol/conformance";

import { columnOf, indexOf, relationshipOf, tableOf, typeOf } from "../sqlite-hard-cases";

const uuidOf = (id: string, settings: Partial<Column> = {}): Column =>
  columnOf(id, typeOf("uuid"), settings);
const keyOf = (tableName: string): Column => uuidOf(`${tableName}.id`, { primary_key: true });
const ascending = (columnId: string) => ({ column_id: columnId, order: "asc" as const });

export function blueprintHardCases(): Diagram {
  const diagram = blogDiagram();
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
  return {
    ...diagram,
    name: "Hard cases\nof Blueprint",
    dialect: "postgresql",
    schema: {
      ...diagram.schema,
      schemas: [{ id: "s-public", name: "public", comment: "" }],
      enums: [],
      groups: [],
      notes: [],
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
