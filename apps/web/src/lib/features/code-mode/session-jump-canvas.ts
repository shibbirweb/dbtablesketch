// The canvas of an open diagram, for the jumps from and to its code (CM-07).
import type { DbmlBlockObject, IndexEntry } from "@dbtablesketch/core-protocol";

import type { CoreSession } from "#lib/state/core-session.svelte.ts";
import type { DiagramIndex } from "#lib/state/diagram-index.svelte.ts";
import type { LayoutState } from "#lib/state/layout-state.svelte.ts";
import type { SelectionState } from "#lib/state/selection-state.svelte.ts";
import type { ViewportState } from "#lib/state/viewport-state.svelte.ts";

import { isHeaderInView, showCodeBesideCanvas, type JumpCanvas } from "./code-jump.svelte.ts";

export function sessionJumpCanvas(editor: {
  session: Pick<CoreSession, "objectDetail">;
  index: DiagramIndex;
  selection: SelectionState;
  viewport: ViewportState;
  layout: LayoutState;
}): JumpCanvas {
  const { session, index, selection, viewport, layout } = editor;

  /** Pans to the first of the tables when none is in view. */
  function panTo(tables: (IndexEntry | undefined)[]): void {
    const known = tables.filter((table) => table !== undefined);
    const view = viewport.viewRect();
    if (known.length > 0 && !known.some((table) => isHeaderInView(table, view))) {
      viewport.centerOn(known[0]!);
    }
  }

  async function panToRelationship(relationshipId: string): Promise<void> {
    const detail = await session.objectDetail(relationshipId).catch(() => null);
    if (
      detail?.kind === "relationship" &&
      selection.selectedRelationshipId === relationshipId &&
      layout.shownView === "split"
    ) {
      const { from, to } = detail.relationship;
      panTo([index.get(from.table_id), index.get(to.table_id)]);
    }
  }

  return {
    selected: (): DbmlBlockObject | null => {
      if (selection.selectedRelationshipId !== null) {
        return { kind: "relationship", id: selection.selectedRelationshipId };
      }
      const [id, ...others] = selection.selectedIds;
      return id !== undefined && others.length === 0 && index.get(id)?.kind === "table"
        ? { kind: "table", id }
        : null;
    },
    isBesideCode: () => layout.shownView === "split",
    showCode: () => showCodeBesideCanvas(layout),
    show: ({ kind, id }) => {
      if (kind === "table") {
        selection.select(id);
        // In a frame of its own, since both are much work on a large diagram (CM-03.6).
        requestAnimationFrame(() => {
          if (selection.selectedIds.length === 1 && selection.isSelected(id)) {
            panTo([index.get(id)]);
          }
        });
      } else {
        selection.selectRelationship(id);
        void panToRelationship(id);
      }
    },
  };
}
