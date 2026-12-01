// The Tables list's index section (IX-02, IX-03): which indexes it lists, how an index is named
// there (its own name, or the one generated on export, `<table>_<columns>_<index|unique|pkey>`,
// 09-core-interface.md, Viewing details; IX-05), and where a dragged index lands.
import type { Id, Index, Table } from "@dbtablesketch/core-protocol";

import { singleColumnIndex } from "./column-keys.ts";

export type IndexKind = Index["kind"];
export const indexKinds: IndexKind[] = ["primary", "unique", "index"];

const kindSuffixes = { index: "index", unique: "unique", primary: "pkey" } as const;

export function indexLabel(table: Table, index: Index): string {
  if (index.name) {
    return index.name;
  }
  const columnNames = index.parts.map((part) =>
    "column_id" in part
      ? (table.columns.find((column) => column.id === part.column_id)?.name ?? "column")
      : "expression",
  );
  return [table.name, ...columnNames, kindSuffixes[index.kind]].join("_");
}

/**
 * The indexes the index section lists, in table order: every index except a column's own plain
 * index, which its key type shows (the canonical key rule, 06-data-model.md).
 */
export function listedIndexes(table: Table): Index[] {
  const keyTypeIndexIds = new Set(
    table.columns.flatMap((column) => singleColumnIndex(table, column)?.id ?? []),
  );
  return table.indexes.filter((index) => !keyTypeIndexIds.has(index.id));
}

/** The column ids an index is made of, in order (expression parts left out). */
export function indexColumnIds(index: Index): Id[] {
  return index.parts.flatMap((part) => ("column_id" in part ? [part.column_id] : []));
}

/**
 * The place in `table.indexes` for a listed index moved to `listedTarget` in the section: the
 * place of the listed index it lands next to.
 */
export function indexMoveTarget(table: Table, listedTarget: number): number {
  const listed = listedIndexes(table);
  const landingNextTo = listed[Math.max(0, Math.min(listed.length - 1, listedTarget))];
  return landingNextTo ? table.indexes.findIndex((index) => index.id === landingNextTo.id) : 0;
}
