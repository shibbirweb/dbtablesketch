// Markdown for AI (EX-10): the schema as one Markdown file made to be pasted into an AI assistant,
// `<diagram>-for-ai.md`. The sections are Tables, Relationships, Enums, Groups and Notes, each left
// out when it would be empty. Everything is sorted by name (UTF-16 code units, as the Rust core
// sorts), so the order on the canvas and in the document never shows (EX-10.4). Types, defaults
// and SQL stand in code spans, names and comments are escaped text.
import type {
  Check,
  Column,
  Diagram,
  Id,
  Index,
  Relationship,
  RelationshipEnd,
  Table,
} from "@dbtablesketch/core-protocol";

import { indexDisplayName } from "../index-names";
import { RenderContext } from "../render-data";
import { dialectDisplayNames } from "./dialect-display-names";
import { exportFileName } from "./export-file-name";
import type { Exporter } from "./exporter";

/** Characters that mean something anywhere in a line of Markdown. */
const alwaysEscaped = "\\`*<[]~";

/** Characters that start a heading, a list, a quote, a table or an underline. */
const escapedAtLineStart = "#-+>=|:";

function isAsciiWordCharacter(character: string | undefined): boolean {
  return character !== undefined && /^[A-Za-z0-9]$/.test(character);
}

function escapedOneLine(line: string, isCell: boolean): string {
  let escaped = "";
  for (let position = 0; position < line.length; position++) {
    const character = line.charAt(position);
    const isEscaped =
      alwaysEscaped.includes(character) ||
      (character === "|" && isCell) ||
      // `user_id` stays as it is; an underscore at the edge of a word could start emphasis.
      (character === "_" &&
        !(isAsciiWordCharacter(line[position - 1]) && isAsciiWordCharacter(line[position + 1]))) ||
      (character === "&" && /^&#?[A-Za-z0-9]+;/.test(line.slice(position))) ||
      (!isCell &&
        ((position === 0 && escapedAtLineStart.includes(character)) ||
          // A heading drops the `#` it ends with.
          (character === "#" && position === line.length - 1) ||
          ((character === "." || character === ")") && /^[0-9]+$/.test(line.slice(0, position)))));
    escaped += isEscaped ? `\\${character}` : character;
  }
  return escaped;
}

/** The text's lines without the blanks around them, escaped and joined by `lineBreak`. */
function escapedText(text: string, isCell: boolean, lineBreak: string): string {
  return text
    .replace(/\r\n?/g, "\n")
    .replace(/^[ \t\n]+|[ \t\n]+$/g, "")
    .split("\n")
    .map((line) => escapedOneLine(line.replace(/^[ \t]+|[ \t]+$/g, ""), isCell))
    .join(lineBreak);
}

/** Text in a table cell. */
function cellText(text: string): string {
  return escapedText(text, true, "<br>");
}

/** Text in a heading or a list line. */
function lineText(text: string): string {
  return escapedText(text, false, "<br>");
}

/** Text that stands on its own and keeps its line breaks. */
function blockText(text: string): string {
  return escapedText(text, false, "\n");
}

/** A code span, with more backticks around it than the text has in a row. */
function codeSpan(text: string, isCell = false): string {
  const code = text.replace(/\r\n?|\n/g, " ");
  if (code === "") {
    return "";
  }
  // A table reads `\\|` as a backslash and the end of the cell, so a code span cannot hold it.
  if (isCell && code.includes("\\|")) {
    return cellText(text);
  }
  const longestRun = Math.max(0, ...(code.match(/`+/g) ?? []).map((run) => run.length));
  const fence = "`".repeat(longestRun + 1);
  const needsPadding =
    code.startsWith("`") || code.endsWith("`") || (code.startsWith(" ") && code.endsWith(" "));
  const padding = needsPadding ? " " : "";
  return `${fence}${padding}${isCell ? code.replaceAll("|", "\\|") : code}${padding}${fence}`;
}

/** The objects sorted by their keys' UTF-16 code units; equal keys keep the document's order. */
function sortedByKey<Named>(objects: readonly Named[], keyOf: (object: Named) => string): Named[] {
  return objects
    .map((object) => ({ object, key: keyOf(object) }))
    .sort((first, second) => (first.key < second.key ? -1 : first.key > second.key ? 1 : 0))
    .map(({ object }) => object);
}

/** The objects by the id `idOf` gives, each list in the objects' order; none for a null id. */
function groupedById<Grouped>(
  objects: readonly Grouped[],
  idOf: (object: Grouped) => Id | null,
): Map<Id, Grouped[]> {
  const grouped = new Map<Id, Grouped[]>();
  for (const object of objects) {
    const id = idOf(object);
    if (id === null) {
      continue;
    }
    const sameId = grouped.get(id);
    if (sameId) {
      sameId.push(object);
    } else {
      grouped.set(id, [object]);
    }
  }
  return grouped;
}

/** `. <comment>` at the end of a list line, or nothing. */
function commentSuffix(comment: string): string {
  const text = lineText(comment);
  return text === "" ? "" : `. ${text}`;
}

/** `<name>: ` before a list line's text, or nothing for an object without a name. */
function namePrefix(name: string | null): string {
  const text = lineText(name ?? "");
  return text === "" ? "" : `${text}: `;
}

class MarkdownWriter {
  private readonly context: RenderContext;
  private readonly schemaNames: Map<Id, string>;
  /** Every table of the diagram, since a foreign key may point outside the scope. */
  private readonly tables: Map<Id, Table>;
  private readonly shownTables: Table[];
  private readonly shownTableIds: Set<Id>;
  private readonly shownTablesByGroup: Map<Id, Table[]>;
  /** The whole diagram's foreign keys by their from table, sorted once for every table. */
  private readonly foreignKeysByTable: Map<Id, Relationship[]>;

  constructor(
    private readonly document: Diagram,
    private readonly wholeDocument: Diagram,
  ) {
    const { schemas, tables } = wholeDocument.schema;
    this.context = new RenderContext(wholeDocument);
    this.schemaNames = new Map(schemas.map((namespace) => [namespace.id, namespace.name]));
    this.tables = new Map(tables.map((table) => [table.id, table]));
    this.shownTables = sortedByKey(document.schema.tables, (table) => this.nameKey(table));
    this.shownTableIds = new Set(document.schema.tables.map((table) => table.id));
    this.shownTablesByGroup = groupedById(this.shownTables, (table) => table.group_id);
    this.foreignKeysByTable = groupedById(
      this.sortedRelationships(wholeDocument).filter(({ kind }) => kind !== "many_to_many"),
      (relationship) => relationship.from.table_id,
    );
  }

  write(): string {
    const { document } = this;
    const blocks = [
      `# ${lineText(document.name)}`,
      `Database: ${dialectDisplayNames[document.dialect]}`,
      blockText(document.description),
      ...this.section(
        "Tables",
        this.shownTables.flatMap((table) => this.tableBlocks(table)),
      ),
      ...this.section("Relationships", [this.relationshipList()]),
      ...this.section("Enums", [this.enumList()]),
      ...this.section("Groups", [this.groupList()]),
      ...this.section("Notes", this.noteBlocks()),
    ];
    return `${blocks.filter((block) => block !== "").join("\n\n")}\n`;
  }

  /** The section's heading and blocks, or nothing when every block is empty. */
  private section(title: string, blocks: string[]): string[] {
    return blocks.some((block) => block !== "") ? [`## ${title}`, ...blocks] : [];
  }

  private schemaName(object: { schema_id: Id | null }): string {
    return (object.schema_id && this.schemaNames.get(object.schema_id)) || "";
  }

  /** `schema.name`, or the name alone. */
  private qualifiedName(object: { schema_id: Id | null; name: string }): string {
    const schemaName = this.schemaName(object);
    return schemaName === "" ? object.name : `${schemaName}.${object.name}`;
  }

  /** Sorts by schema, then name. */
  private nameKey(object: { schema_id: Id | null; name: string }): string {
    return `${this.schemaName(object)}\0${object.name}`;
  }

  private columnName(table: Table, columnId: Id): string {
    return table.columns.find((column) => column.id === columnId)?.name ?? columnId;
  }

  private tableBlocks(table: Table): string[] {
    const indexes = table.indexes.filter((index) => index.kind !== "primary");
    const checks = [...table.columns.flatMap((column) => column.checks), ...table.checks];
    return [
      `### ${lineText(this.qualifiedName(table))}`,
      blockText(table.comment),
      table.columns.length > 0 ? this.columnTable(table) : "This table has no columns.",
      ...this.labeledList(
        "Indexes:",
        indexes.map((index) => this.indexLine(table, index)),
      ),
      ...this.labeledList(
        "Checks:",
        checks.map((check) => this.checkLine(check)),
      ),
    ];
  }

  private labeledList(label: string, lines: string[]): string[] {
    return lines.length > 0 ? [label, lines.join("\n")] : [];
  }

  private columnTable(table: Table): string {
    const foreignKeys = this.foreignKeysByTable.get(table.id) ?? [];
    const rows = table.columns.map((column) => [
      cellText(column.name),
      codeSpan(this.typeText(column), true),
      column.nullable ? "yes" : "no",
      this.defaultText(column),
      this.keyText(column, foreignKeys),
      cellText(column.comment),
    ]);
    return [
      "| Column | Type | Nullable | Default | Key | Comment |",
      "| --- | --- | --- | --- | --- | --- |",
      ...rows.map((cells) => `| ${cells.join(" | ")} |`),
    ].join("\n");
  }

  /** The type as the canvas writes it; only MySQL and MariaDB have `unsigned`. */
  private typeText(column: Column): string {
    const { dialect } = this.document;
    const isUnsigned = column.unsigned && (dialect === "mysql" || dialect === "mariadb");
    return `${this.context.formatType(column.type)}${isUnsigned ? " unsigned" : ""}`;
  }

  private defaultText(column: Column): string {
    if (column.auto_increment || column.identity) {
      return "auto increment";
    }
    const value = column.default;
    if (!value) {
      return "";
    }
    if (value.kind === "null") {
      return codeSpan("null", true);
    }
    return codeSpan(
      value.kind === "string" ? `'${value.value.replaceAll("'", "''")}'` : String(value.value),
      true,
    );
  }

  private keyText(column: Column, foreignKeys: Relationship[]): string {
    const keys: string[] = [];
    if (this.context.primaryKeyColumns.has(column.id)) {
      keys.push("PK");
    }
    if (column.unique) {
      keys.push("UK");
    }
    for (const { from, to } of foreignKeys) {
      const target = this.tables.get(to.table_id);
      const position = from.column_ids.indexOf(column.id);
      const targetColumnId = to.column_ids[position];
      if (target && targetColumnId !== undefined) {
        const targetName = `${this.qualifiedName(target)}.${this.columnName(target, targetColumnId)}`;
        const outside = this.shownTableIds.has(target.id) ? "" : " (not in this export)";
        keys.push(`FK -> ${cellText(targetName)}${outside}`);
      }
    }
    return keys.join(", ");
  }

  private indexLine(table: Table, index: Index): string {
    const parts = index.parts.map((part) => {
      const order = part.order === "desc" ? " desc" : "";
      if ("expression" in part) {
        return `${codeSpan(part.expression)}${order}`;
      }
      const length = part.length === undefined ? "" : `(${part.length})`;
      return `${lineText(this.columnName(table, part.column_id))}${length}${order}`;
    });
    const facts = [
      ...(index.kind === "unique" ? ["unique"] : []),
      ...(index.method ? [lineText(index.method)] : []),
      `on ${parts.join(", ")}`,
    ];
    const name = lineText(indexDisplayName(table, index));
    return `- ${name}: ${facts.join(", ")}${commentSuffix(index.comment)}`;
  }

  private checkLine(check: Check): string {
    return `- ${namePrefix(check.name)}${codeSpan(check.expression)}`;
  }

  /** Relationships by their from table and columns, then their to table and columns. */
  private sortedRelationships(document: Diagram): Relationship[] {
    const endKey = (end: RelationshipEnd): string => {
      const table = this.tables.get(end.table_id);
      return table
        ? [this.nameKey(table), ...end.column_ids.map((id) => this.columnName(table, id))].join(
            "\0",
          )
        : "";
    };
    return sortedByKey(
      document.schema.relationships,
      ({ from, to }) => `${endKey(from)}\0\0${endKey(to)}`,
    );
  }

  /** `orders.user_id`, or `orders.(a, b)` for more than one column. */
  private endText(table: Table, end: RelationshipEnd): string {
    const names = end.column_ids.map((columnId) => this.columnName(table, columnId)).join(", ");
    const columns = end.column_ids.length === 1 ? names : `(${names})`;
    return lineText(`${this.qualifiedName(table)}.${columns}`);
  }

  private relationshipList(): string {
    return this.sortedRelationships(this.document)
      .flatMap((relationship) => {
        const from = this.tables.get(relationship.from.table_id);
        const to = this.tables.get(relationship.to.table_id);
        if (!from || !to) {
          return [];
        }
        const facts = [relationship.kind.replaceAll("_", " ")];
        if (relationship.on_delete) {
          facts.push(`on delete ${relationship.on_delete.replaceAll("_", " ")}`);
        }
        if (relationship.on_update) {
          facts.push(`on update ${relationship.on_update.replaceAll("_", " ")}`);
        }
        const ends = `${this.endText(from, relationship.from)} -> ${this.endText(to, relationship.to)}`;
        return [
          `- ${namePrefix(relationship.name)}${ends} (${facts.join(", ")})${commentSuffix(relationship.comment)}`,
        ];
      })
      .join("\n");
  }

  private enumList(): string {
    return sortedByKey(this.document.schema.enums, (namedEnum) => this.nameKey(namedEnum))
      .map((namedEnum) => {
        const values = namedEnum.values.map((value) => {
          const note = lineText(value.comment);
          return `${lineText(value.name)}${note === "" ? "" : ` (${note})`}`;
        });
        const name = lineText(this.qualifiedName(namedEnum));
        const list = values.length > 0 ? `: ${values.join(", ")}` : " (no values)";
        return `- ${name}${list}${commentSuffix(namedEnum.comment)}`;
      })
      .join("\n");
  }

  /** The groups that hold a shown table; a selection of tables leaves its group out of the cut. */
  private groupList(): string {
    return sortedByKey(this.wholeDocument.schema.groups, (group) => group.name)
      .flatMap((group) => {
        const tableNames = (this.shownTablesByGroup.get(group.id) ?? []).map((table) =>
          lineText(this.qualifiedName(table)),
        );
        return tableNames.length > 0
          ? [`- ${lineText(group.name)}: ${tableNames.join(", ")}${commentSuffix(group.comment)}`]
          : [];
      })
      .join("\n");
  }

  /** Each note's text under its name, or under its place among the notes; none for a blank note. */
  private noteBlocks(): string[] {
    return this.document.schema.notes.flatMap((note, position) => {
      const text = blockText(note.content);
      const name = lineText(note.name ?? "") || `Note ${position + 1}`;
      return text === "" ? [] : [`### ${name}`, text];
    });
  }
}

export const markdownAiExporter: Exporter = {
  format: "markdown_ai",
  write: ({ document, wholeDocument }) => ({
    filename: exportFileName(document.name, "-for-ai.md"),
    mime: "text/markdown",
    content: new MarkdownWriter(document, wholeDocument).write(),
  }),
};
