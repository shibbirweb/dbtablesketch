// The Issues panel's one-click fixes (EX-12.5), as the design preview offers them
// (`features/design-preview/preview-issues.ts`): one builder per issue code in a registry, never a
// growing `switch`. A builder only names the fix, at once, from what the editor already holds;
// its `apply` reads the table's detail through the session and sends existing protocol
// operations as one undoable change (D14), so the UI never touches the model.
import type { Column, Id, Issue, Operation, Table } from "@dbtablesketch/core-protocol";

import type { LinkEnd } from "#lib/features/canvas/relationship-kinds.ts";
import { keyTypeOperations, type ColumnKeyType } from "#lib/features/tables-panel/column-keys.ts";
import { messages } from "#lib/i18n/en.ts";

import type { IssueFix } from "./panel-issue.ts";

const fixMessages = messages.issueFixes;
const columnLabels = messages.columnEditing.labels;

export type IssueFixContext = {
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
 * A first column `id` (or `<table>_id` when a column `id` exists), type `uuid` on every dialect
 * (D6), primary and not null; the primary key comes off any other column, as the design
 * preview's `addPrimaryKey` does.
 */
export function primaryKeyColumnName(table: Table): string {
  return table.columns.some((column) => column.name === "id") ? `${table.name}_id` : "id";
}

/** The operations of "Add an id primary key", as one batch. */
export function primaryKeyOperations(table: Table, newColumnId: Id): Operation[] {
  const operations: Operation[] = table.columns
    .filter((column) => column.primary_key)
    .map((column) => ({ op: "column.update", id: column.id, set: { primary_key: false } }));
  operations.push({
    op: "column.add",
    table_id: table.id,
    index: 0,
    column: {
      id: newColumnId,
      name: primaryKeyColumnName(table),
      type: { name: "uuid", params: [], array_dims: 0 },
      primary_key: true,
      nullable: false,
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
          primaryKeyOperations(table, context.newId()),
          table.id,
        );
      })();
    },
  };
};

const linkToSuggestedColumn: IssueFixBuilder = (issue, context) => {
  const suggestedLink = issue.suggested_link;
  if (!suggestedLink) {
    return undefined;
  }
  const targetTableName = context.tableName(suggestedLink.table_id);
  const targetColumnName = context
    .loadedTable(suggestedLink.table_id)
    ?.columns.find((column) => column.id === suggestedLink.column_id)?.name;
  if (targetTableName === undefined || targetColumnName === undefined) {
    return undefined;
  }
  const targetLabel = `${targetTableName}.${targetColumnName}`;
  return {
    label: fixMessages.linkTo(targetLabel),
    apply: () => {
      void (async () => {
        const [source, targetTable] = await Promise.all([
          tableAndColumnOf(issue, context),
          context.tableDetail(suggestedLink.table_id),
        ]);
        const targetColumn = targetTable?.columns.find(
          (column) => column.id === suggestedLink.column_id,
        );
        if (!source || !targetTable || !targetColumn) {
          return;
        }
        await context.link(
          linkEndOf(source.table, source.column),
          linkEndOf(targetTable, targetColumn),
          {
            source: `${source.table.name}.${source.column.name}`,
            target: `${targetTable.name}.${targetColumn.name}`,
          },
        );
      })();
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
