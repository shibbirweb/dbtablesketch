// A diagram's schema by names instead of ids, in one spelling whoever wrote it, so the schema a
// database dumps can be compared with the diagram the migrations came from (EX-03.5). For tests.
import type {
  Check,
  Column,
  Default,
  Diagram,
  Index,
  Relationship,
  Table,
} from "@dbtablesketch/core-protocol";

import { sqliteAffinity } from "../../type-catalog/sqlite-affinity";
import { primaryKeyColumnIds } from "../primary-key";
import { catalogTypeName, laravelDialectFor, type LaravelDialect } from "./laravel-column-types";
import { columnNamesOf, isForeignKey } from "./laravel-keys";

type ColumnOutline = {
  type: string;
  isNullable: boolean;
  isCounting: boolean;
  default: string | null;
  comment: string;
};

export type TableOutline = {
  comment: string;
  /** By name, in the table's order. */
  columns: [string, ColumnOutline][];
  primaryKey: string[];
  uniqueKeys: string[];
  indexes: string[];
  foreignKeys: string[];
  checks: string[];
};

export type SchemaOutline = {
  /** By name, with the schema's name before it. */
  tables: Record<string, TableOutline>;
  enumTypes: Record<string, string[]>;
};

/**
 * An expression without what databases add to it or take away when they print it: spaces,
 * parentheses, quotes around names, casts and character sets.
 */
function plainExpression(expression: string): string {
  return expression
    .replace(/::("[^"]+"|[a-z_.]+)( (varying|precision|without time zone|with time zone))?/gi, "")
    .replace(/_utf8mb4\\?'/gi, "'")
    .replace(/\\'|''/g, "'")
    .replace(/[\s()"`\\]/g, "")
    .toLowerCase();
}

/** The names MySQL, PostgreSQL and MariaDB give a check without one. */
const givenCheckName = /_(chk_\d+|check\d*)$|^CONSTRAINT_\d+$/;

function checkText({ name, expression }: Check): string {
  const isNamed = name !== null && !givenCheckName.test(name);
  return `${isNamed ? name : "unnamed"}: ${plainExpression(expression)}`;
}

function defaultText(value: Default | null): string | null {
  if (value === null || value.kind === "null") {
    return null;
  }
  const text = plainExpression(String(value.value)).replace(/^'(.*)'$/, "$1");
  // `0.00` and `true` are the number of the value they are kept as.
  const number = text === "true" ? 1 : text === "false" ? 0 : Number(text);
  return text === "" || Number.isNaN(number) ? text : String(number);
}

class OutlineWriter {
  private readonly laravel: LaravelDialect;
  private readonly tables: Map<string, Table>;

  constructor(private readonly document: Diagram) {
    this.laravel = laravelDialectFor(document.dialect)!;
    this.tables = new Map(document.schema.tables.map((table) => [table.id, table]));
  }

  outline(): SchemaOutline {
    const { tables, enums } = this.document.schema;
    return {
      tables: Object.fromEntries(
        tables.map((table) => [
          this.qualifiedName(table.schema_id, table.name),
          this.tableOutline(table),
        ]),
      ),
      enumTypes: this.laravel.sql.hasEnumTypes
        ? Object.fromEntries(
            enums.map(({ schema_id, name, values }) => [
              this.qualifiedName(schema_id, name),
              values.map((value) => value.name),
            ]),
          )
        : {},
    };
  }

  /** The name with its schema's before it, except the one every database has. */
  private qualifiedName(schemaId: string | null, name: string): string {
    const schemaName = this.laravel.sql.hasSchemas
      ? this.document.schema.schemas.find(({ id }) => id === schemaId)?.name
      : undefined;
    const ownSchemaName = this.document.dialect === "sqlserver" ? "dbo" : "public";
    return schemaName === undefined || schemaName === ownSchemaName
      ? name
      : `${schemaName}.${name}`;
  }

  private typeText({ type, unsigned }: Column): string {
    const arrays = "[]".repeat(type.array_dims);
    if (this.document.dialect === "sqlite") {
      // Laravel makes a type of the same affinity there, without its length (D7), and an enum or
      // an array is a text.
      const isPlain = "name" in type && !type.values && type.array_dims === 0;
      return isPlain ? sqliteAffinity(type.name) : "text";
    }
    if ("enum_id" in type) {
      const namedEnum = this.document.schema.enums.find(({ id }) => id === type.enum_id)!;
      return this.laravel.sql.hasEnumTypes
        ? `${this.qualifiedName(namedEnum.schema_id, namedEnum.name)}${arrays}`
        : `enum(${namedEnum.values.map(({ name }) => name).join(", ")})${arrays}`;
    }
    const typeName = catalogTypeName(this.laravel, type.name);
    // An integer's width says nothing about its values, and MariaDB prints one for each integer;
    // only `tinyint(1)` means something, a boolean.
    const isInteger = this.laravel.methods.some(
      (method) => method.typeName === typeName && method.increments !== null,
    );
    const isBoolean = typeName === "tinyint" && type.params[0] === 1 && !unsigned;
    const params = isInteger && !isBoolean ? [] : (type.values ?? type.params);
    const written = params.length > 0 ? `${typeName}(${params.join(", ")})` : typeName;
    return `${written}${arrays}${unsigned ? " unsigned" : ""}`;
  }

  private tableOutline(table: Table): TableOutline {
    const primaryKey = primaryKeyColumnIds(table);
    const checks: Check[] = [...table.columns.flatMap((column) => column.checks), ...table.checks];
    const uniqueColumns = table.columns.filter((column) => column.unique && !column.primary_key);
    const isUnique = ({ kind }: Index) => kind === "unique";
    const ownIndexes = table.indexes.filter(({ kind }) => kind !== "primary");
    return {
      comment: table.comment,
      columns: table.columns.map((column) => [
        column.name,
        {
          type: this.typeText(column),
          isNullable: column.nullable && !column.auto_increment && !primaryKey.includes(column.id),
          isCounting: column.auto_increment,
          default: column.auto_increment ? null : defaultText(column.default),
          comment: column.comment,
        },
      ]),
      primaryKey: columnNamesOf(table, primaryKey),
      // Two unique keys of the same column are one flag of it when they are imported.
      uniqueKeys: [
        ...new Set([
          ...uniqueColumns.map(({ name }) => name),
          ...ownIndexes.filter(isUnique).map((index) => this.indexText(table, index)),
        ]),
      ].sort(),
      indexes: ownIndexes
        .filter((index) => !isUnique(index))
        .map((index) => this.indexText(table, index))
        .sort(),
      foreignKeys: this.document.schema.relationships
        .filter((relationship) => relationship.from.table_id === table.id)
        .filter(isForeignKey)
        .map((relationship) => this.foreignKeyText(table, relationship))
        .sort(),
      checks: checks.map(checkText).sort(),
    };
  }

  private indexText(table: Table, index: Index): string {
    const parts = index.parts.map((part) => {
      const order = part.order === "desc" ? " desc" : "";
      if ("expression" in part) {
        return `${plainExpression(part.expression)}${order}`;
      }
      const length = part.length === undefined ? "" : `(${part.length})`;
      return `${columnNamesOf(table, [part.column_id]).join("")}${length}${order}`;
    });
    // A unique key of one column is a flag of the column when it is imported, without its name.
    if (index.kind === "unique" && parts.length === 1) {
      return parts.join("");
    }
    const method = index.method?.toLowerCase() ?? "btree";
    const comment = index.comment ? `, ${JSON.stringify(index.comment)}` : "";
    return `${index.name ?? "unnamed"} ${method} (${parts.join(", ")})${comment}`;
  }

  private foreignKeyText(table: Table, relationship: Relationship): string {
    const to = this.tables.get(relationship.to.table_id)!;
    const { from, on_delete, on_update } = relationship;
    // `NO ACTION` is what a foreign key without an action has, so databases leave it out.
    const isAction = (action: string | null) => action !== null && action !== "no_action";
    const actions =
      `${isAction(on_delete) ? ` on delete ${on_delete}` : ""}` +
      `${isAction(on_update) ? ` on update ${on_update}` : ""}`;
    return (
      `${relationship.name ?? "unnamed"} (${columnNamesOf(table, from.column_ids).join(", ")}) to ` +
      `${this.qualifiedName(to.schema_id, to.name)} ` +
      `(${columnNamesOf(to, relationship.to.column_ids).join(", ")})${actions}`
    );
  }
}

export function schemaOutline(document: Diagram): SchemaOutline {
  return new OutlineWriter(document).outline();
}
