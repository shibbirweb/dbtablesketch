// Writes a schema as DBML text (06-data-model.md, Mapping to other formats): enums, tables with
// their columns, indexes and notes, relationships as `Ref`, groups as `TableGroup` and sticky
// notes. The clipboard uses it for plain-text copies; the DBML export builds on it.
import type {
  Column,
  Default,
  Diagram,
  Id,
  Index,
  Relationship,
  SchemaSection,
  Table,
} from "@dbtablesketch/core-protocol";

import { RenderContext } from "../render-data";

const plainName = /^[A-Za-z_][A-Za-z0-9_]*$/;

export function dbmlName(name: string): string {
  return plainName.test(name) ? name : `"${name.replaceAll("\\", "\\\\").replaceAll('"', '\\"')}"`;
}

export function dbmlString(text: string): string {
  if (text.includes("\n")) {
    return `'''${text.replaceAll("\\", "\\\\").replaceAll("'''", "\\'''")}'''`;
  }
  return `'${text.replaceAll("\\", "\\\\").replaceAll("'", "\\'")}'`;
}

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
      return `\`${value.value.replaceAll("`", "\\`")}\``;
  }
}

function settings(parts: string[]): string {
  return parts.length > 0 ? ` [${parts.join(", ")}]` : "";
}

class DbmlWriter {
  private readonly lines: string[] = [];
  private readonly render: RenderContext;
  private readonly schemaNames: Map<Id, string>;
  private readonly tables: Map<Id, Table>;

  constructor(private readonly schema: SchemaSection) {
    this.render = new RenderContext({ schema } as Diagram);
    this.schemaNames = new Map(schema.schemas.map((namespace) => [namespace.id, namespace.name]));
    this.tables = new Map(schema.tables.map((table) => [table.id, table]));
  }

  private qualified(schemaId: Id | null, name: string): string {
    const schemaName = schemaId ? this.schemaNames.get(schemaId) : undefined;
    return schemaName ? `${dbmlName(schemaName)}.${dbmlName(name)}` : dbmlName(name);
  }

  private columnType(column: Column): string {
    const type = this.render.formatType(column.type);
    return /^[A-Za-z_][A-Za-z0-9_]*(\([^()]*\))?$/.test(type)
      ? type
      : `"${type.replaceAll('"', '\\"')}"`;
  }

  private writeColumn(column: Column): void {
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
    if (column.comment) {
      parts.push(`note: ${dbmlString(column.comment)}`);
    }
    this.lines.push(`  ${dbmlName(column.name)} ${this.columnType(column)}${settings(parts)}`);
  }

  private writeIndex(table: Table, index: Index): void {
    const parts = index.parts.map((part) =>
      "column_id" in part
        ? dbmlName(
            table.columns.find((column) => column.id === part.column_id)?.name ?? part.column_id,
          )
        : `\`${part.expression}\``,
    );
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
      options.push(`type: ${index.method}`);
    }
    if (index.comment) {
      options.push(`note: ${dbmlString(index.comment)}`);
    }
    const columns = parts.length === 1 ? parts[0]! : `(${parts.join(", ")})`;
    this.lines.push(`    ${columns}${settings(options)}`);
  }

  private writeTable(table: Table): void {
    const alias = table.alias ? ` as ${dbmlName(table.alias)}` : "";
    const options = table.color ? settings([`headercolor: ${table.color}`]) : "";
    this.lines.push(`Table ${this.qualified(table.schema_id, table.name)}${alias}${options} {`);
    for (const column of table.columns) {
      this.writeColumn(column);
    }
    if (table.indexes.length > 0) {
      this.lines.push("", "  Indexes {");
      for (const index of table.indexes) {
        this.writeIndex(table, index);
      }
      this.lines.push("  }");
    }
    if (table.comment) {
      this.lines.push("", `  Note: ${dbmlString(table.comment)}`);
    }
    this.lines.push("}", "");
  }

  private endpoint(end: Relationship["from"]): string | null {
    const table = this.tables.get(end.table_id);
    if (!table) {
      return null;
    }
    const names = end.column_ids.map((columnId) =>
      dbmlName(table.columns.find((column) => column.id === columnId)?.name ?? columnId),
    );
    const columns = names.length === 1 ? names[0]! : `(${names.join(", ")})`;
    return `${this.qualified(table.schema_id, table.name)}.${columns}`;
  }

  private writeRelationship(relationship: Relationship): void {
    const from = this.endpoint(relationship.from);
    const to = this.endpoint(relationship.to);
    if (!from || !to) {
      return;
    }
    const symbol = { many_to_one: ">", one_to_one: "-", many_to_many: "<>" }[relationship.kind];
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
    const name = relationship.name ? ` ${dbmlName(relationship.name)}` : "";
    this.lines.push(`Ref${name}: ${from} ${symbol} ${to}${settings(options)}`);
  }

  write(): string {
    for (const namedEnum of this.schema.enums) {
      this.lines.push(`Enum ${this.qualified(namedEnum.schema_id, namedEnum.name)} {`);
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
      this.lines.push(`TableGroup ${dbmlName(group.name)} {`);
      for (const table of this.schema.tables.filter(
        (candidate) => candidate.group_id === group.id,
      )) {
        this.lines.push(`  ${this.qualified(table.schema_id, table.name)}`);
      }
      this.lines.push("}", "");
    }
    this.schema.notes.forEach((note, position) => {
      this.lines.push(
        `Note ${dbmlName(note.name ?? `note_${position + 1}`)} {`,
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
