// Laravel Blueprint (EX-04): one `draft.yaml` with a model per table, in the order of the foreign
// keys, since Blueprint makes its migrations in the order of the draft.
import type { Diagram } from "@dbtablesketch/core-protocol";

import { CoreFailure } from "../../core-failure";
import type { Exporter } from "../exporter";
import { laravelDialectFor, type LaravelDialect } from "../laravel/laravel-column-types";
import { documentWithoutRefused, isRefusedTable, refusedTexts } from "../refused-by-database";
import { onOneLine, SqlWriter } from "../sql/write-sql";
import { tablesByDependency } from "../table-order";
import { draftColumns } from "./blueprint-columns";
import { draftModels } from "./model-names";
import { yamlLine } from "./yaml-text";

/** Something of a table that the draft says otherwise than the diagram, or not at all. */
export type DraftOmission = { table: string; what: string };

export type Draft = { text: string; omissions: DraftOmission[] };

/** The draft of a diagram, in a dialect Laravel migrations are written for. */
export function blueprintDraft(diagram: Diagram, laravel: LaravelDialect): Draft {
  const document = documentWithoutRefused(diagram, laravel.sql);
  const writer = new SqlWriter(document, laravel.sql);
  const models = draftModels(document.schema.tables, (table) => writer.schemaName(table.schema_id));
  const refusedTables = new Map(diagram.schema.tables.map((table) => [table.id, table]));
  const omissions: DraftOmission[] = [];
  const blocks: string[] = [];
  for (const table of tablesByDependency(document).tables) {
    const model = models.get(table)!;
    const omit = (what: string) => omissions.push({ table: onOneLine(table.name), what });
    refusedTexts(refusedTables.get(table.id) ?? table, diagram, laravel.sql).forEach(omit);
    if (isRefusedTable(table, laravel.sql)) {
      continue;
    }
    if (model.refusedName !== null) {
      omit(`the table is named ${model.tableName}, since Laravel cannot name it so`);
    }
    const columns = draftColumns(table, model.namesTable, laravel, (column) => ({
      laravel,
      ...writer.columnContext(table, column),
    }));
    columns.omissions.forEach(omit);
    const lines = [
      yamlLine(1, model.name, null),
      ...(model.namesTable
        ? [yamlLine(2, "meta", null), yamlLine(3, "table", model.tableName)]
        : []),
      ...columns.entries.map(({ key, definition }) => yamlLine(2, key, definition)),
    ];
    blocks.push(`${lines.join("\n")}\n`);
  }
  return {
    text: blocks.length === 0 ? "models: {}\n" : `models:\n${blocks.join("\n")}`,
    omissions,
  };
}

export const blueprintExporter: Exporter = {
  format: "laravel_blueprint",
  write({ document }) {
    const { dialect } = document;
    const laravel = laravelDialectFor(dialect);
    if (!laravel) {
      throw new CoreFailure(
        "unsupported",
        `Laravel Blueprint drafts are written for MySQL, MariaDB, PostgreSQL and SQLite for now, not ${dialect}`,
        { dialect },
      );
    }
    return {
      filename: "draft.yaml",
      mime: "application/yaml",
      content: blueprintDraft(document, laravel).text,
    };
  },
};
