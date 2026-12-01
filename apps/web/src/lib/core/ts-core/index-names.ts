// Names for indexes without one (06-data-model.md, Index: null means generated on export). The
// canvas, the Tables list and SQL export all use `<table>_<columns>_<index|unique|pkey>`, and an
// exported name longer than the dialect allows is shortened with a stable hash (IX-05).
import type { Index, Table } from "@dbtablesketch/core-protocol";

const kindSuffixes = { index: "index", unique: "unique", primary: "pkey" } as const;

/** The generated name of an index: its table, its column names (or `expression`) and its kind. */
export function generatedIndexName(table: Table, index: Index): string {
  const columnNames = index.parts.map((part) =>
    "column_id" in part
      ? (table.columns.find((column) => column.id === part.column_id)?.name ?? "column")
      : "expression",
  );
  return [table.name, ...columnNames, kindSuffixes[index.kind]].join("_");
}

/** The index's own name, or the generated one. */
export function indexDisplayName(table: Table, index: Index): string {
  return index.name ?? generatedIndexName(table, index);
}

/** FNV-1a over the UTF-16 code units: 32 bits, the same on every run and in every core. */
function stableHash(text: string): string {
  let hash = 0x811c9dc5;
  for (let position = 0; position < text.length; position++) {
    hash ^= text.charCodeAt(position);
    hash = Math.imul(hash, 0x01000193) >>> 0;
  }
  return hash.toString(16).padStart(8, "0");
}

/**
 * A name cut to `maximumLength` characters: the start of the name, `_` and an 8-character hash
 * of the whole name, so two long names that start alike still differ (IX-05.1).
 */
export function shortenedName(name: string, maximumLength: number): string {
  if (name.length <= maximumLength) {
    return name;
  }
  return `${name.slice(0, maximumLength - 9)}_${stableHash(name)}`;
}
