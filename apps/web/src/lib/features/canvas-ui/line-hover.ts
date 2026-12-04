// Hovering a line (RL-04.3, the design preview's feature 23), shared by the design preview and
// the real canvas: the line and its two columns are highlighted, and a tooltip by the pointer
// names both ends and the kind, `orders.user_id → users.id (N:1)`.
import type { RelationshipKind } from "@dbtablesketch/core-protocol";

import { messages } from "#lib/i18n/en.ts";

import { kindLabel } from "./line-label.ts";

/** What a hovered line's tooltip names: both ends and the kind. */
export type HoveredLineEnds = {
  kind: RelationshipKind;
  fromTableName: string;
  fromColumnName: string;
  toTableName: string;
  toColumnName: string;
};

/** The line under the pointer and where the pointer is, in page pixels. */
export type HoveredLine = { relationshipId: string; clientX: number; clientY: number };

/** How far right of and below the pointer the tooltip starts, in screen pixels. */
export const lineHoverTooltipOffset = 14;

/** A hovered line's tooltip text. */
export function lineHoverText(ends: HoveredLineEnds): string {
  return messages.lineHoverLabel(
    `${ends.fromTableName}.${ends.fromColumnName}`,
    `${ends.toTableName}.${ends.toColumnName}`,
    kindLabel(ends.kind),
  );
}
