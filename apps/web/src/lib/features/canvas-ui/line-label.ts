// Line labels (RL-10.3, the design preview's feature 32), shared by the design preview and the
// real canvas: the canvas `...` menu labels every relationship line with nothing, its kind
// (`1:1`, `N:1`) or its foreign key's constraint name. A relationship without a name shows the
// dialect's default naming, as the design preview names it: `fk_<table>_<column>` in MySQL,
// MariaDB and SQLite, `<table>_<column>_fkey` in the others. Only the drawing changes; the choice is not
// saved, as in the design preview.
import type { Dialect, RelationshipKind } from "@dbtablesketch/core-protocol";

import { usesMysqlRules } from "#lib/features/tables-panel/mysql-rules.ts";

export type LineLabels = "none" | "kind" | "name";

export const lineLabelChoices: LineLabels[] = ["none", "kind", "name"];

export function isLineLabels(value: string): value is LineLabels {
  return (lineLabelChoices as string[]).includes(value);
}

/**
 * What a line's label names: its kind, its own constraint name (null or empty when it has none)
 * and its foreign key column.
 */
export type LabelledRelationship = {
  kind: RelationshipKind;
  constraintName: string | null;
  fromTableName: string;
  fromColumnName: string;
};

/** The kind as a line label shows it. */
export function kindLabel(kind: RelationshipKind): string {
  if (kind === "one_to_one") {
    return "1:1";
  }
  return kind === "many_to_many" ? "N:M" : "N:1";
}

/** The constraint name a dialect gives a foreign key that was not named. */
export function defaultConstraintName(
  dialect: Dialect | "",
  fromTableName: string,
  fromColumnName: string,
): string {
  return usesMysqlRules(dialect) || dialect === "sqlite"
    ? `fk_${fromTableName}_${fromColumnName}`
    : `${fromTableName}_${fromColumnName}_fkey`;
}

/** A line's label for the choice, or null when lines are not labelled. */
export function lineLabelText(
  lineLabels: LineLabels,
  relationship: LabelledRelationship,
  dialect: Dialect | "",
): string | null {
  if (lineLabels === "none") {
    return null;
  }
  if (lineLabels === "kind") {
    return kindLabel(relationship.kind);
  }
  if (relationship.constraintName) {
    return relationship.constraintName;
  }
  return defaultConstraintName(dialect, relationship.fromTableName, relationship.fromColumnName);
}
