// The Issues panel's one-click fixes (EX-12.5), as the design preview offers them
// (`features/design-preview/preview-issues.ts`): one builder per issue code in a registry, never a
// growing `switch`. A builder only names the fix, at once, from what the editor already holds;
// its `apply` reads the table's detail through the session and sends existing protocol
// operations as one undoable change (D14), so the UI never touches the model.
import type {
  Column,
  Dialect,
  Id,
  Issue,
  Operation,
  SuggestedLink,
  Table,
} from "@dbtablesketch/core-protocol";

import type { LinkEnd } from "#lib/features/canvas/relationship-kinds.ts";
import { templateColumns, templateRulesOf } from "#lib/features/tables-panel/column-templates.ts";
import { keyTypeOperations, type ColumnKeyType } from "#lib/features/tables-panel/column-keys.ts";
import { hasIdentityColumn } from "#lib/features/tables-panel/identity-rules.ts";
import { stopCountingOperations } from "#lib/features/tables-panel/sqlite-rules.ts";
import { messages } from "#lib/i18n/en.ts";

import type { IssueFix } from "./panel-issue.ts";

const fixMessages = messages.issueFixes;
const columnLabels = messages.columnEditing.labels;

export type IssueFixContext = {
  /** The open diagram's dialect, read when a fix is applied. */
  dialect: () => Dialect | "";
  /** A table's name from the light index. */
  tableName: (tableId: Id) => string | undefined;
  /** A table's detail when the editor has it already, without waiting (for a label). */
  loadedTable: (tableId: Id) => Table | undefined;
  /** A table's current detail from the core (`object.get`), or null when it is gone. */
  tableDetail: (tableId: Id) => Promise<Table | null>;
  /** Applies the operations as one undo step, with the table edited last. */
  applyOperations: (label: string, operations: Operation[], editedTableId: Id) => Promise<unknown>;
  /** A new object id. */
  newId: () => Id;
  /** Links two columns as one undo step, by the drawing rule (RL-01.1). */
  link: (
    source: LinkEnd,
    target: LinkEnd,
    names: { source: string; target: string },
  ) => Promise<unknown>;
};

export type IssueFixBuilder = (issue: Issue, context: IssueFixContext) => IssueFix | undefined;

/** The table and the column an issue names first, from the core's current detail. */
async function tableAndColumnOf(
  issue: Issue,
  context: IssueFixContext,
): Promise<{ table: Table; column: Column } | null> {
  const [tableId, columnId] = issue.object_ids;
  if (!tableId || !columnId) {
    return null;
  }
  const table = await context.tableDetail(tableId);
  const column = table?.columns.find((candidate) => candidate.id === columnId);
  return table && column ? { table, column } : null;
}

function linkEndOf(table: Table, column: Column): LinkEnd {
  return {
    tableId: table.id,
    columnId: column.id,
    isPrimaryKey: column.primary_key,
    isNullable: column.nullable,
  };
}

/**
 * A first column `id` (or `<table>_id` when a column `id` exists), primary and not null; the
 * primary key comes off any other column, as the design preview's `addPrimaryKey` does. Its type
 * is `uuid` on PostgreSQL (D6); elsewhere it is the id template's whole number that counts up,
 * `int unsigned` on MySQL and MariaDB. On SQLite a column losing the key stops counting (D19); a
 * SQL Server table keeps the identity column it has, and the new id does not count (CO-07.4).
 */
export function primaryKeyColumnName(table: Table): string {
  return table.columns.some((column) => column.name === "id") ? `${table.name}_id` : "id";
}

/** The operations of "Add an id primary key", as one batch. */
export function primaryKeyOperations(
  table: Table,
  newColumnId: Id,
  dialect: Dialect | "",
): Operation[] {
  const rules = templateRulesOf(dialect);
  const countingColumn = rules === "postgresql" ? undefined : templateColumns("id", rules)[0];
  const canCount = dialect !== "sqlserver" || !hasIdentityColumn(table);
  const operations: Operation[] = table.columns
    .filter((column) => column.primary_key)
    .map((column) => ({ op: "column.update", id: column.id, set: { primary_key: false } }));
  if (dialect === "sqlite") {
    operations.push(...stopCountingOperations(table, operations));
  }
  operations.push({
    op: "column.add",
    table_id: table.id,
    index: 0,
    column: {
      id: newColumnId,
      name: primaryKeyColumnName(table),
      type: { name: countingColumn?.type ?? "uuid", params: [], array_dims: 0 },
      primary_key: true,
      nullable: false,
      ...(countingColumn && canCount ? { auto_increment: true } : {}),
      ...(countingColumn?.isUnsigned ? { unsigned: true } : {}),
    },
  });
  return operations;
}

const addPrimaryKey: IssueFixBuilder = (issue, context) => {
  const tableId = issue.object_ids[0];
  if (!tableId) {
    return undefined;
  }
  return {
    label: fixMessages.addPrimaryKey,
    apply: () => {
      void (async () => {
        const table = await context.tableDetail(tableId);
        if (!table) {
          return;
        }
        await context.applyOperations(
          fixMessages.primaryKeyAdded(primaryKeyColumnName(table), table.name),
          primaryKeyOperations(table, context.newId(), context.dialect()),
          table.id,
        );
      })();
    },
  };
};

/**
 * The suggested target as "<table>.<column>", from the light index and a detail the editor
 * already holds, or undefined until both are there (shared by the Issues panel's fix and the
 * Tables list's suggestion, RL-01.3).
 */
export function suggestedLinkLabel(
  suggestedLink: SuggestedLink,
  context: Pick<IssueFixContext, "tableName" | "loadedTable">,
): string | undefined {
  const targetTableName = context.tableName(suggestedLink.table_id);
  const targetColumnName = context
    .loadedTable(suggestedLink.table_id)
    ?.columns.find((column) => column.id === suggestedLink.column_id)?.name;
  if (targetTableName === undefined || targetColumnName === undefined) {
    return undefined;
  }
  return `${targetTableName}.${targetColumnName}`;
}

/**
 * Links a column to its suggested target as one undo step, reading both tables' current details
 * first, and selects nothing, as the design preview's `linkColumns` (D7). Shared by the Issues
 * panel's fix and the Tables list's suggestion (RL-01.3).
 */
export async function linkToSuggestedTarget(
  source: { tableId: Id; columnId: Id },
  suggestedLink: SuggestedLink,
  context: Pick<IssueFixContext, "tableDetail" | "link">,
): Promise<void> {
  const [sourceTable, targetTable] = await Promise.all([
    context.tableDetail(source.tableId),
    context.tableDetail(suggestedLink.table_id),
  ]);
  const sourceColumn = sourceTable?.columns.find((column) => column.id === source.columnId);
  const targetColumn = targetTable?.columns.find((column) => column.id === suggestedLink.column_id);
  if (!sourceTable || !sourceColumn || !targetTable || !targetColumn) {
    return;
  }
  await context.link(linkEndOf(sourceTable, sourceColumn), linkEndOf(targetTable, targetColumn), {
    source: `${sourceTable.name}.${sourceColumn.name}`,
    target: `${targetTable.name}.${targetColumn.name}`,
  });
}

const linkToSuggestedColumn: IssueFixBuilder = (issue, context) => {
  const suggestedLink = issue.suggested_link;
  const [tableId, columnId] = issue.object_ids;
  if (!suggestedLink || !tableId || !columnId) {
    return undefined;
  }
  const targetLabel = suggestedLinkLabel(suggestedLink, context);
  if (targetLabel === undefined) {
    return undefined;
  }
  return {
    label: fixMessages.linkTo(targetLabel),
    apply: () => {
      void linkToSuggestedTarget({ tableId, columnId }, suggestedLink, context);
    },
  };
};

/** A fix that gives the issue's column a key type, as the Tables list's key menu does. */
function setKeyType(label: string, keyType: ColumnKeyType): IssueFixBuilder {
  return (issue, context) => ({
    label,
    apply: () => {
      void (async () => {
        const found = await tableAndColumnOf(issue, context);
        if (!found) {
          return;
        }
        const operations = keyTypeOperations(found.table, found.column, keyType, context.newId);
        if (operations.length > 0) {
          await context.applyOperations(
            columnLabels.change(found.table.name, found.column.name),
            operations,
            found.table.id,
          );
        }
      })();
    },
  });
}

export const issueFixBuilders: ReadonlyMap<string, IssueFixBuilder> = new Map([
  ["table_without_primary_key", addPrimaryKey],
  ["id_column_without_relationship", linkToSuggestedColumn],
  ["foreign_key_without_index", setKeyType(fixMessages.addIndex, "index")],
  ["one_to_one_not_unique", setKeyType(fixMessages.makeUnique, "unique")],
]);

/** The issue's one-click fix, or undefined when its code has none. */
export function issueFix(issue: Issue, context: IssueFixContext): IssueFix | undefined {
  return issueFixBuilders.get(issue.code)?.(issue, context);
}
