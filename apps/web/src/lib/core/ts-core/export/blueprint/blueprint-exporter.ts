// Laravel Blueprint (EX-04): one `draft.yaml` with a model per table, in the order of the foreign
// keys, since Blueprint makes its migrations in the order of the draft.
import type { Diagram, Id, Table } from "@dbtablesketch/core-protocol";

import { CoreFailure } from "../../core-failure";
import type { Exporter } from "../exporter";
import { laravelDialectFor, type LaravelDialect } from "../laravel/laravel-column-types";
import {
  documentWithoutRefused,
  isRefusedTable,
  refusedTableText,
  refusedTexts,
} from "../refused-by-database";
import { onOneLine, SqlWriter } from "../sql/write-sql";
import { tablesByDependency } from "../table-order";
import { draftColumnNames, draftColumns, shown } from "./blueprint-columns";
import {
  checkOmissions,
  draftComments,
  namespaceOmissions,
  type DraftOmission,
} from "./blueprint-comments";
import { addIndexes } from "./blueprint-indexes";
import { addRelationships } from "./blueprint-relationships";
import type { DraftTable } from "./draft-table";
import { draftModels } from "./model-names";
import { yamlLine } from "./yaml-text";

export type Draft = { text: string; omissions: DraftOmission[] };

/** The lines of a model: its columns, then its relationships and indexes. */
function modelText({ model, entries, relationships, indexes }: DraftTable): string {
  const kinds = Object.entries(relationships).filter(([, names]) => names.length > 0);
  const lines = [
    yamlLine(1, model.name, null),
    ...(model.namesTable ? [yamlLine(2, "meta", null), yamlLine(3, "table", model.tableName)] : []),
    ...entries.map(({ key, definition }) => yamlLine(2, key, definition)),
    ...(kinds.length > 0 ? [yamlLine(2, "relationships", null)] : []),
    ...kinds.map(([word, names]) => yamlLine(3, word, names.join(", "))),
    ...(indexes.length > 0 ? [yamlLine(2, "indexes", null)] : []),
    ...indexes.map(({ word, columnNames }) =>
      yamlLine(3, word, columnNames.join(", ")).replace(word, `- ${word}`),
    ),
  ];
  return `${lines.join("\n")}\n`;
}

/** The draft of a diagram, in a dialect Laravel migrations are written for. */
export function blueprintDraft(
  diagram: Diagram,
  laravel: LaravelDialect,
  wholeDiagram: Diagram = diagram,
): Draft {
  const { sql } = laravel;
  const document = documentWithoutRefused(diagram, sql);
  const writer = new SqlWriter(document, sql);
  const models = draftModels(document.schema.tables, (table) => writer.schemaName(table.schema_id));
  const refusedTables = new Map(diagram.schema.tables.map((table) => [table.id, table]));
  const drafts = new Map<Id, DraftTable>();
  // SQL has a way to write one for SQLite, which Laravel's migrations have not.
  const isLeftOut = ({ columns }: Table) =>
    columns.length === 0 && !laravel.takesTablesWithoutColumns;
  for (const table of document.schema.tables) {
    const model = models.get(table)!;
    const columns = draftColumns(table, model.namesTable, laravel, (column) => ({
      laravel,
      ...writer.columnContext(table, column),
    }));
    const columnNames = draftColumnNames(table, model.namesTable);
    drafts.set(table.id, {
      table,
      model,
      columnNames: new Map([...columnNames].map(([{ id }, name]) => [id, name])),
      entries: columns.entries,
      relationships: { belongsTo: [], hasOne: [], hasMany: [] },
      indexes: [],
      omissions: [
        ...refusedTexts(refusedTables.get(table.id) ?? table, diagram, sql).map(onOneLine),
        ...(model.refusedName !== null
          ? [`the table is named ${model.tableName}, since Laravel cannot name it so`]
          : []),
        ...(isLeftOut(table) && !isRefusedTable(table, sql)
          ? [refusedTableText(table, diagram.dialect)]
          : []),
        ...(table.comment && !isLeftOut(table)
          ? [`The comment is left out, since a draft has none of a table: ${shown(table.comment)}`]
          : []),
        ...columns.omissions,
      ],
    });
  }
  const { tables, lateForeignKeys } = tablesByDependency(document);
  // Where foreign keys stand in the table, they may name one that comes later.
  const lateKeys = new Set(sql.foreignKeysInTable ? [] : lateForeignKeys.map(({ id }) => id));
  addRelationships(drafts, document, wholeDiagram, laravel, lateKeys);
  const indexNames = new Set<string>();
  const omissions = namespaceOmissions(document, laravel);
  for (const draft of drafts.values()) {
    addIndexes(draft, laravel, writer, indexNames);
    draft.omissions.push(...checkOmissions(draft.table));
    const subject = onOneLine(draft.table.name);
    omissions.push(...draft.omissions.map((what) => ({ subject, what })));
  }
  const blocks = tables
    .filter((table) => !isLeftOut(table))
    .map((table) => modelText(drafts.get(table.id)!));
  const modelsText = blocks.length === 0 ? "models: {}\n" : `models:\n${blocks.join("\n")}`;
  return { text: `${draftComments(document, omissions)}\n${modelsText}`, omissions };
}

export const blueprintExporter: Exporter = {
  format: "laravel_blueprint",
  write({ document, wholeDocument }) {
    const { dialect } = document;
    const laravel = laravelDialectFor(dialect);
    // A draft for SQL Server comes with EX-04.4.
    if (!laravel || dialect === "sqlserver") {
      throw new CoreFailure(
        "unsupported",
        `Laravel Blueprint drafts are written for MySQL, MariaDB, PostgreSQL and SQLite for now, not ${dialect}`,
        { dialect },
      );
    }
    return {
      filename: "draft.yaml",
      mime: "application/yaml",
      content: blueprintDraft(document, laravel, wholeDocument).text,
    };
  },
};
