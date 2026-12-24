// Writes a schema as DBML text (06-data-model.md, Mapping to other formats): enums, tables with
// their columns, indexes, checks, notes and records, relationships as `Ref`, groups as
// `TableGroup` and sticky notes. The clipboard uses it for plain-text copies; the DBML export
// builds on it. Reading the text again gives the same schema, except for what DBML has no words
// for (CM-03.3; the Rust core's `round_trip_tests.rs` lists that).
import type {
  Check,
  Column,
  Default,
  Diagram,
  Enum,
  Id,
  Index,
  IndexPart,
  RecordValue,
  Records,
  Relationship,
  SchemaSection,
  Table,
} from "@dbtablesketch/core-protocol";

import { RenderContext } from "../render-data";
import { dbmlExpression, dbmlName, dbmlString, inDoubleQuotes, isPlainName } from "./dbml-text";

/**
 * A type DBML reads without quotes: a plain name, with numbers, words and strings without quotes,
 * backslashes, parentheses and control characters in its own parentheses.
 */
const plainType =
  /^[A-Za-z_][A-Za-z0-9_]*(\(('[^'()\\\p{Cc}]*'|[A-Za-z0-9_.+-]+)(, ('[^'()\\\p{Cc}]*'|[A-Za-z0-9_.+-]+))*\))?$/u;

/** DBML's default schema, which readers take for the diagram's own. */
const defaultSchemaName = "public";

function defaultValue(value: Default): string {
  switch (value.kind) {
    case "string":
      return dbmlString(value.value);
    case "number":
      return String(value.value);
    case "boolean":
      return value.value ? "true" : "false";
    case "null":
      return "null";
    case "expression":
      return dbmlExpression(value.value);
  }
}

function recordValue(value: RecordValue): string {
  if (typeof value === "string") {
    return dbmlString(value);
  }
  if (typeof value === "object" && value !== null) {
    return dbmlExpression(value.expression);
  }
  return String(value);
}

function settings(parts: string[]): string {
  return parts.length > 0 ? ` [${parts.join(", ")}]` : "";
}

/** One column alone, any other number in parentheses. */
function columnList(names: string[]): string {
  return names.length === 1 ? names[0]! : `(${names.join(", ")})`;
}

/** The column's name, or the id itself when the table has no such column. */
function columnName(table: Table, columnId: Id): string {
  return dbmlName(table.columns.find((column) => column.id === columnId)?.name ?? columnId);
}

class DbmlWriter {
  private readonly lines: string[] = [];
  private readonly render: RenderContext;
  private readonly schemaNames: Map<Id, string>;
  private readonly tables: Map<Id, Table>;
  private readonly enums: Map<Id, Enum>;
  /** The names of the enums in each schema. */
  private readonly enumNamesBySchema = new Map<Id, Set<string>>();

  constructor(private readonly schema: SchemaSection) {
    this.render = new RenderContext({ schema } as Diagram);
    this.schemaNames = new Map(schema.schemas.map((namespace) => [namespace.id, namespace.name]));
    this.tables = new Map(schema.tables.map((table) => [table.id, table]));
    this.enums = new Map(schema.enums.map((namedEnum) => [namedEnum.id, namedEnum]));
    for (const { schema_id: schemaId, name } of schema.enums) {
      if (schemaId) {
        const enumNames = this.enumNamesBySchema.get(schemaId) ?? new Set<string>();
        this.enumNamesBySchema.set(schemaId, enumNames.add(name));
      }
    }
  }

  private qualified(schemaId: Id | null, name: string): string {
    const schemaName = schemaId ? this.schemaNames.get(schemaId) : undefined;
    return schemaName ? `${dbmlName(schemaName)}.${dbmlName(name)}` : dbmlName(name);
  }

  /**
   * An enum's name as the type of a column of `table`. A bare name means the enum of the table's
   * schema first, so the diagram's own enum says its schema when that one has the name too.
   */
  private enumTypeName(table: Table, namedEnum: Enum): string {
    const tableEnumNames = table.schema_id ? this.enumNamesBySchema.get(table.schema_id) : null;
    return !namedEnum.schema_id && tableEnumNames?.has(namedEnum.name)
      ? `${defaultSchemaName}.${dbmlName(namedEnum.name)}`
      : this.qualified(namedEnum.schema_id, namedEnum.name);
  }

  private columnType(table: Table, column: Column): string {
    if ("enum_id" in column.type) {
      const namedEnum = this.enums.get(column.type.enum_id);
      const name = namedEnum ? this.enumTypeName(table, namedEnum) : "enum";
      return `${name}${"[]".repeat(column.type.array_dims)}`;
    }
    const type = `${this.render.formatType(column.type)}${column.unsigned ? " unsigned" : ""}`;
    return plainType.test(type) ? type : inDoubleQuotes(type);
  }

  private writeColumn(table: Table, column: Column): void {
    const parts: string[] = [];
    if (column.primary_key) {
      parts.push("pk");
    }
    if (column.auto_increment || column.identity) {
      parts.push("increment");
    }
    parts.push(column.nullable ? "null" : "not null");
    if (column.unique) {
      parts.push("unique");
    }
    if (column.default) {
      parts.push(`default: ${defaultValue(column.default)}`);
    }
    for (const check of column.checks) {
      // A column's setting has no place for a name; the table's block has.
      if (!check.name) {
        parts.push(`check: ${dbmlExpression(check.expression)}`);
      }
    }
    if (column.comment) {
      parts.push(`note: ${dbmlString(column.comment)}`);
    }
    this.lines.push(
      `  ${dbmlName(column.name)} ${this.columnType(table, column)}${settings(parts)}`,
    );
  }

  private indexPart(table: Table, part: IndexPart): string {
    const written =
      "column_id" in part ? columnName(table, part.column_id) : dbmlExpression(part.expression);
    return part.order === "desc" ? `${written} [desc]` : written;
  }

  private writeIndex(table: Table, index: Index): void {
    const options: string[] = [];
    if (index.kind === "primary") {
      options.push("pk");
    }
    if (index.kind === "unique") {
      options.push("unique");
    }
    if (index.name) {
      options.push(`name: ${dbmlString(index.name)}`);
    }
    if (index.method) {
      const method = isPlainName(index.method) ? index.method : dbmlString(index.method);
      options.push(`type: ${method}`);
    }
    if (index.comment) {
      options.push(`note: ${dbmlString(index.comment)}`);
    }
    const parts = index.parts.map((part) => this.indexPart(table, part));
    // The order of a part is read only between parentheses.
    const hasOrder = index.parts.some((part) => part.order === "desc");
    const columns = hasOrder ? `(${parts.join(", ")})` : columnList(parts);
    this.lines.push(`    ${columns}${settings(options)}`);
  }

  private writeChecks(checks: Check[]): void {
    this.lines.push("", "  Checks {");
    for (const check of checks) {
      const options = check.name ? [`name: ${dbmlString(check.name)}`] : [];
      this.lines.push(`    ${dbmlExpression(check.expression)}${settings(options)}`);
    }
    this.lines.push("  }");
  }

  private writeRecords(table: Table, records: Records): void {
    const columns = records.columns.map((columnId) => columnName(table, columnId));
    this.lines.push("", `  Records (${columns.join(", ")}) {`);
    for (const row of records.rows) {
      const values = columns.map((_, position) => recordValue(row[position] ?? null));
      this.lines.push(`    ${values.join(", ")}`);
    }
    this.lines.push("  }");
  }

  private writeTable(table: Table): void {
    const alias = table.alias ? ` as ${dbmlName(table.alias)}` : "";
    const options = table.color ? settings([`headercolor: ${table.color}`]) : "";
    this.lines.push(`Table ${this.qualified(table.schema_id, table.name)}${alias}${options} {`);
    const bodyStart = this.lines.length;
    for (const column of table.columns) {
      this.writeColumn(table, column);
    }
    if (table.indexes.length > 0) {
      this.lines.push("", "  Indexes {");
      for (const index of table.indexes) {
        this.writeIndex(table, index);
      }
      this.lines.push("  }");
    }
    const namedColumnChecks = table.columns
      .flatMap((column) => column.checks)
      .filter((check) => check.name);
    const checks = [...namedColumnChecks, ...table.checks];
    if (checks.length > 0) {
      this.writeChecks(checks);
    }
    if (table.comment) {
      this.lines.push("", `  Note: ${dbmlString(table.comment)}`);
    }
    if (table.records && table.records.columns.length > 0) {
      this.writeRecords(table, table.records);
    }
    // Without a column nothing stands above the first of these (CM-08.1).
    if (this.lines[bodyStart] === "") {
      this.lines.splice(bodyStart, 1);
    }
    this.lines.push("}", "");
  }

  private endpoint(end: Relationship["from"]): string | null {
    const table = this.tables.get(end.table_id);
    if (!table) {
      return null;
    }
    const columns = columnList(end.column_ids.map((columnId) => columnName(table, columnId)));
    return `${this.qualified(table.schema_id, table.name)}.${columns}`;
  }

  private writeRelationship(relationship: Relationship): void {
    const from = this.endpoint(relationship.from);
    const to = this.endpoint(relationship.to);
    if (!from || !to) {
      return;
    }
    const sign = { many_to_one: ">", one_to_one: "-", many_to_many: "<>" }[relationship.kind];
    const operator = `${relationship.from_optional ? "?" : ""}${sign}${relationship.to_optional ? "?" : ""}`;
    const options: string[] = [];
    if (relationship.on_delete) {
      options.push(`delete: ${relationship.on_delete.replaceAll("_", " ")}`);
    }
    if (relationship.on_update) {
      options.push(`update: ${relationship.on_update.replaceAll("_", " ")}`);
    }
    if (relationship.color) {
      options.push(`color: ${relationship.color}`);
    }
    if (relationship.comment) {
      options.push(`note: ${dbmlString(relationship.comment)}`);
    }
    const name = relationship.name ? ` ${dbmlName(relationship.name)}` : "";
    this.lines.push(`Ref${name}: ${from} ${operator} ${to}${settings(options)}`);
  }

  write(): string {
    for (const namedEnum of this.schema.enums) {
      const enumName = this.qualified(namedEnum.schema_id, namedEnum.name);
      const options = namedEnum.comment ? [`note: ${dbmlString(namedEnum.comment)}`] : [];
      this.lines.push(`Enum ${enumName}${settings(options)} {`);
      for (const value of namedEnum.values) {
        const note = value.comment ? settings([`note: ${dbmlString(value.comment)}`]) : "";
        this.lines.push(`  ${dbmlName(value.name)}${note}`);
      }
      this.lines.push("}", "");
    }
    for (const table of this.schema.tables) {
      this.writeTable(table);
    }
    if (this.schema.relationships.length > 0) {
      for (const relationship of this.schema.relationships) {
        this.writeRelationship(relationship);
      }
      this.lines.push("");
    }
    for (const group of this.schema.groups) {
      const options: string[] = [];
      if (group.color) {
        options.push(`color: ${group.color}`);
      }
      if (group.comment) {
        options.push(`note: ${dbmlString(group.comment)}`);
      }
      this.lines.push(`TableGroup ${dbmlName(group.name)}${settings(options)} {`);
      for (const table of this.schema.tables.filter(
        (candidate) => candidate.group_id === group.id,
      )) {
        this.lines.push(`  ${this.qualified(table.schema_id, table.name)}`);
      }
      this.lines.push("}", "");
    }
    this.schema.notes.forEach((note, position) => {
      this.lines.push(
        `Note ${dbmlName(note.name || `note_${position + 1}`)} {`,
        `  ${dbmlString(note.content)}`,
        "}",
        "",
      );
    });
    while (this.lines.at(-1) === "") {
      this.lines.pop();
    }
    return this.lines.length > 0 ? `${this.lines.join("\n")}\n` : "";
  }
}

export function writeDbml(schema: SchemaSection): string {
  return new DbmlWriter(schema).write();
}
