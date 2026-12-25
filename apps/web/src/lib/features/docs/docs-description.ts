// What the docs view says about a diagram (DC-01, DC-02), as plain data made from its document. The
// pages, their search and the data dictionary's PDF all read it, so they never tell different things
// (D3 of the docs view plan). The page makes it and not the core: reading and describing 2,000
// tables takes a few milliseconds (D5).
import type {
  Column,
  Diagram,
  Dialect,
  Enum,
  Id,
  Index,
  IndexPart,
  ReferentialAction,
  Relationship,
  RelationshipKind,
  Table,
} from "@dbtablesketch/core-protocol";
import { defaultSchemaName, shownSchemaNames } from "@dbtablesketch/file-format/schema-names";

import { defaultShownText } from "#lib/features/canvas/table-card-values.ts";
import { typeText } from "#lib/features/tables-panel/column-type-text.ts";
import { docsMessages } from "#lib/i18n/docs-messages.ts";
import { messages } from "#lib/i18n/en.ts";
import { nextTask } from "#lib/state/next-task.ts";

/** What names a table in the docs' addresses: its schema only where people see one (DB-09.3). */
export type DocsTableName = { schemaName: string | null; name: string };

export type DocsColumnReference = { table: DocsTableName; columnName: string };

export type DocsColumn = {
  id: Id;
  name: string;
  /** The type with its params, as the Tables list writes it; an enum's values are beside it. */
  typeText: string;
  /** An enum or set column's values in order; null for any other type. */
  enumValues: readonly string[] | null;
  isNullable: boolean;
  defaultText: string | null;
  isPrimaryKey: boolean;
  isUnique: boolean;
  /** The columns this one references, one for each foreign key it is in. */
  references: readonly DocsColumnReference[];
  /** `Auto increment`, `Unsigned` and the like, in the words of the column's settings. */
  attributes: readonly string[];
  comment: string;
};

export type DocsIndex = {
  id: Id;
  /** Null for a name the database makes up. */
  name: string | null;
  kind: Index["kind"];
  method: string | null;
  /** Column names and expressions, in order. */
  parts: readonly string[];
  comment: string;
};

export type DocsCheck = {
  id: Id;
  name: string | null;
  expression: string;
  /** The column of a column check; null for a table's own. */
  columnName: string | null;
};

/** A foreign key as one of its two tables sees it. */
export type DocsRelationship = {
  id: Id;
  name: string | null;
  kind: RelationshipKind;
  /** This table's columns. */
  columnNames: readonly string[];
  otherTable: DocsTableName;
  otherColumnNames: readonly string[];
  onDelete: ReferentialAction | null;
  onUpdate: ReferentialAction | null;
};

export type DocsTable = DocsTableName & {
  id: Id;
  groupName: string | null;
  comment: string;
  /** The first line of the comment; empty for none. */
  summary: string;
  columns: readonly DocsColumn[];
  indexes: readonly DocsIndex[];
  checks: readonly DocsCheck[];
  /** This table's foreign keys. */
  references: readonly DocsRelationship[];
  /** The foreign keys that lead to this table. */
  referencedBy: readonly DocsRelationship[];
};

/** The tables of a group, or with a null name those in none. */
export type DocsTableGroup = {
  id: Id | null;
  name: string | null;
  tables: readonly DocsTable[];
};

/** The tables of a schema, or with a null name all of them, in a diagram that shows no schema. */
export type DocsTableSection = {
  id: Id | null;
  schemaName: string | null;
  groups: readonly DocsTableGroup[];
};

export type DocsEnum = {
  id: Id;
  /** With its schema where people see one. */
  name: string;
  comment: string;
  values: readonly string[];
  usedBy: readonly DocsColumnReference[];
};

export type DocsDescription = {
  name: string;
  /** The diagram's own description; empty for none. */
  description: string;
  dialect: Dialect;
  counts: { tables: number; columns: number; relationships: number };
  /** Every table, in the order the overview lists them. */
  tables: readonly DocsTable[];
  sections: readonly DocsTableSection[];
  enums: readonly DocsEnum[];
};

/** A table's or an enum's name with its schema where people see one: `core.users`. */
export function shownDocsName({ schemaName, name }: DocsTableName): string {
  return schemaName === null ? name : `${schemaName}.${name}`;
}

/**
 * The table of a name, or null when the diagram has none. A diagram with an issue can have two of
 * one name: the first is taken.
 */
export function findDocsTable(
  { tables }: DocsDescription,
  { schemaName, name }: DocsTableName,
): DocsTable | null {
  return tables.find((table) => table.schemaName === schemaName && table.name === name) ?? null;
}

/** Dialects whose counting columns are called identity columns, as in the Tables list. */
const identityDialects: readonly Dialect[] = ["postgresql", "sqlserver"];
/** Dialects with unsigned numbers. */
const unsignedDialects: readonly Dialect[] = ["mysql", "mariadb"];

function firstLineOf(comment: string): string {
  return comment
    .trim()
    .split(/\r\n|\r|\n/, 1)[0]!
    .trimEnd();
}

function attributesOf(column: Column, dialect: Dialect): string[] {
  const labels = messages.columnAttributes;
  const { identity } = column;
  const attributes: string[] = [];
  if (identity !== null && (identity.seed !== 1 || identity.increment !== 1)) {
    attributes.push(docsMessages.identityFrom(identity.seed, identity.increment));
  } else if (identity !== null || column.auto_increment) {
    attributes.push(identityDialects.includes(dialect) ? labels.identity : labels.autoIncrement);
  }
  if (column.unsigned && unsignedDialects.includes(dialect)) {
    attributes.push(labels.unsigned);
  }
  return attributes;
}

function indexPartText(part: IndexPart, columnNames: ReadonlyMap<Id, string>): string {
  const text =
    "expression" in part
      ? part.expression
      : `${columnNames.get(part.column_id) ?? ""}${part.length === undefined ? "" : `(${part.length})`}`;
  return part.order === "desc" ? `${text} desc` : text;
}

function groupBy<Key, Value>(
  values: readonly Value[],
  keyOf: (value: Value) => Key,
): Map<Key, Value[]> {
  const groups = new Map<Key, Value[]>();
  for (const value of values) {
    const key = keyOf(value);
    const group = groups.get(key);
    if (group === undefined) {
      groups.set(key, [value]);
    } else {
      group.push(value);
    }
  }
  return groups;
}

/** The most tables described in one step. */
const tablesPerStep = 250;

/** Describes a diagram's document; every list keeps the diagram's order. */
export function describeDocs(document: Diagram): DocsDescription {
  const steps = describeInSteps(document);
  let step = steps.next();
  while (step.done !== true) {
    step = steps.next();
  }
  return step.value;
}

/**
 * The same for a page that is open: each step is a task of its own, so a diagram of thousands of
 * tables never holds the page (DC-01.6).
 */
export async function describeDocsInTasks(document: Diagram): Promise<DocsDescription> {
  const steps = describeInSteps(document);
  let step = steps.next();
  while (step.done !== true) {
    await nextTask();
    step = steps.next();
  }
  return step.value;
}

/** Describes the document and stops between its steps, so that the caller can let the page go on. */
function* describeInSteps(document: Diagram): Generator<void, DocsDescription, void> {
  const { dialect, schema } = document;
  const schemaNames = shownSchemaNames(document);
  const enumsById = new Map(schema.enums.map((namedEnum) => [namedEnum.id, namedEnum]));
  const enumNames = new Map(schema.enums.map(({ id, name }) => [id, name]));
  const groupNames = new Map(schema.groups.map(({ id, name }) => [id, name]));
  const columnNames = new Map(
    schema.tables.flatMap(({ columns }) => columns.map(({ id, name }) => [id, name] as const)),
  );
  const nameOf = ({ schema_id: schemaId, name }: Table | Enum): DocsTableName => ({
    schemaName: schemaId === null ? null : (schemaNames.get(schemaId) ?? null),
    name,
  });
  const tableNames = new Map(schema.tables.map((table) => [table.id, nameOf(table)]));
  // A relationship to a table that is not there has nothing to link to.
  const relationships = schema.relationships.filter(
    ({ from, to }) => tableNames.has(from.table_id) && tableNames.has(to.table_id),
  );
  const relationshipsFrom = groupBy(relationships, ({ from }) => from.table_id);
  const relationshipsTo = groupBy(relationships, ({ to }) => to.table_id);

  const columnReferences = new Map<Id, DocsColumnReference[]>();
  for (const { from, to } of relationships) {
    for (const [position, columnId] of from.column_ids.entries()) {
      const columnName = columnNames.get(to.column_ids[position] ?? "");
      if (columnName !== undefined) {
        const references = columnReferences.get(columnId) ?? [];
        references.push({ table: tableNames.get(to.table_id)!, columnName });
        columnReferences.set(columnId, references);
      }
    }
  }

  const namesOf = (columnIds: readonly Id[]) =>
    columnIds.flatMap((columnId) => columnNames.get(columnId) ?? []);

  function describeRelationship(
    relationship: Relationship,
    own: "from" | "to",
    other: "from" | "to",
  ): DocsRelationship {
    return {
      id: relationship.id,
      name: relationship.name,
      kind: relationship.kind,
      columnNames: namesOf(relationship[own].column_ids),
      otherTable: tableNames.get(relationship[other].table_id)!,
      otherColumnNames: namesOf(relationship[other].column_ids),
      onDelete: relationship.on_delete,
      onUpdate: relationship.on_update,
    };
  }

  const enumColumns = new Map<Id, DocsColumnReference[]>();

  function describeTable(table: Table): DocsTable {
    const tableName = tableNames.get(table.id)!;
    // A composite key is a primary index, not column flags.
    const primaryIndexColumnIds = new Set(
      table.indexes
        .filter(({ kind }) => kind === "primary")
        .flatMap(({ parts }) =>
          parts.flatMap((part) => ("column_id" in part ? part.column_id : [])),
        ),
    );
    const columns = table.columns.map((column): DocsColumn => {
      const { type } = column;
      if ("enum_id" in type) {
        const usedBy = enumColumns.get(type.enum_id) ?? [];
        usedBy.push({ table: tableName, columnName: column.name });
        enumColumns.set(type.enum_id, usedBy);
      }
      return {
        id: column.id,
        name: column.name,
        typeText: typeText(type, enumNames),
        enumValues:
          "enum_id" in type
            ? (enumsById.get(type.enum_id)?.values.map(({ name }) => name) ?? [])
            : (type.values ?? null),
        isNullable: column.nullable,
        defaultText: column.default === null ? null : defaultShownText(column.default),
        isPrimaryKey: column.primary_key || primaryIndexColumnIds.has(column.id),
        isUnique: column.unique,
        references: columnReferences.get(column.id) ?? [],
        attributes: attributesOf(column, dialect),
        comment: column.comment,
      };
    });
    return {
      ...tableName,
      id: table.id,
      groupName: table.group_id === null ? null : (groupNames.get(table.group_id) ?? null),
      comment: table.comment,
      summary: firstLineOf(table.comment),
      columns,
      indexes: table.indexes.map((index) => ({
        id: index.id,
        name: index.name,
        kind: index.kind,
        method: index.method,
        parts: index.parts.map((part) => indexPartText(part, columnNames)),
        comment: index.comment,
      })),
      checks: [
        ...table.checks.map((check) => ({ ...check, columnName: null })),
        ...table.columns.flatMap(({ name, checks }) =>
          checks.map((check) => ({ ...check, columnName: name })),
        ),
      ],
      references: (relationshipsFrom.get(table.id) ?? []).map((relationship) =>
        describeRelationship(relationship, "from", "to"),
      ),
      referencedBy: (relationshipsTo.get(table.id) ?? []).map((relationship) =>
        describeRelationship(relationship, "to", "from"),
      ),
    };
  }

  // What the tables need of each other is known.
  yield;
  const describedTables = new Map<Id, DocsTable>();
  for (const [position, table] of schema.tables.entries()) {
    if (position > 0 && position % tablesPerStep === 0) {
      yield;
    }
    describedTables.set(table.id, describeTable(table));
  }
  yield;

  function groupsOf(tables: readonly Table[]): DocsTableGroup[] {
    const tablesByGroup = groupBy(tables, ({ group_id: groupId }) =>
      groupId !== null && groupNames.has(groupId) ? groupId : null,
    );
    // The tables without a group come last.
    return [...schema.groups, { id: null, name: null }].flatMap(({ id, name }) => {
      const groupTables = tablesByGroup.get(id);
      return groupTables === undefined
        ? []
        : [{ id, name, tables: groupTables.map((table) => describedTables.get(table.id)!) }];
    });
  }

  function sectionsOf(): DocsTableSection[] {
    const tablesBySchema = groupBy(schema.tables, ({ schema_id: schemaId }) =>
      schemaId !== null && schemaNames.has(schemaId) ? schemaId : null,
    );
    if (schemaNames.size === 0) {
      return schema.tables.length === 0
        ? []
        : [{ id: null, schemaName: null, groups: groupsOf(schema.tables) }];
    }
    // The default schema comes first, as in the Schema field.
    const shownSchemas = [[null, defaultSchemaName(dialect) ?? null] as const, ...schemaNames];
    return shownSchemas.flatMap(([id, schemaName]) => {
      const schemaTables = tablesBySchema.get(id);
      return schemaTables === undefined ? [] : [{ id, schemaName, groups: groupsOf(schemaTables) }];
    });
  }

  const sections = sectionsOf();
  return {
    name: document.name,
    description: document.description,
    dialect,
    counts: {
      tables: schema.tables.length,
      columns: schema.tables.reduce((total, { columns }) => total + columns.length, 0),
      relationships: schema.relationships.length,
    },
    tables: sections.flatMap(({ groups }) => groups.flatMap(({ tables }) => tables)),
    sections,
    enums: schema.enums.map((namedEnum) => ({
      id: namedEnum.id,
      name: shownDocsName(nameOf(namedEnum)),
      comment: namedEnum.comment,
      values: namedEnum.values.map(({ name }) => name),
      usedBy: enumColumns.get(namedEnum.id) ?? [],
    })),
  };
}
