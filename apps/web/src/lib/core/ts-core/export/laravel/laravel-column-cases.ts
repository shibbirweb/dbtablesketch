// How the shared fixtures of the Laravel columns write a case (EX-03.2, EX-04.2), for their tests.
import type { Column, Table } from "@dbtablesketch/core-protocol";

export const caseDialects = ["mysql", "mariadb", "postgresql", "sqlite", "sqlserver"] as const;
export type LaravelDialectName = (typeof caseDialects)[number];

/** A column as the fixture writes it: only what differs from a plain `integer` one. */
export type ColumnCase = Partial<Omit<Column, "id" | "type">> & {
  type: { enum_id: string; array_dims: number } | CaseType;
};
export type CaseType = {
  name: string;
  params?: (number | string)[];
  array_dims?: number;
  values?: string[];
};

/** The first column is the one written; the others are there for the table's key. */
export type StatementCase = {
  name: string;
  dialect: LaravelDialectName;
  columns: ColumnCase[];
  enum_values?: string[];
  enum_type_name?: string;
  checks?: string[];
};

export function tableOf(columns: ColumnCase[]): Table {
  return {
    id: "table",
    schema_id: null,
    name: "products",
    alias: null,
    comment: "",
    color: null,
    group_id: null,
    columns: columns.map((column, position) => ({
      name: "value",
      nullable: false,
      primary_key: false,
      unique: false,
      auto_increment: false,
      identity: null,
      unsigned: false,
      default: null,
      checks: [],
      comment: "",
      ...column,
      id: `column_${position}`,
      type: "enum_id" in column.type ? column.type : { params: [], array_dims: 0, ...column.type },
    })),
    indexes: [],
    checks: [],
    records: null,
  };
}
