// The real editor's import source (IM-01 to IM-04, D12 of the core-handoff plan): the editor's
// own core session reads the input against the open diagram, keeps the reading until it is
// applied or discarded, and applies it as one undo step (IM-03.3).
import type { ImportSource } from "#lib/features/canvas-ui/import-dialog/import-source.ts";
import type { CoreSession } from "#lib/state/core-session.svelte.ts";
import type { LayoutState } from "#lib/state/layout-state.svelte.ts";

export function createEditorImportSource(
  session: CoreSession,
  layout: Pick<LayoutState, "gridStep">,
): ImportSource {
  return {
    parse: (bytes, format, dialect) => session.parseImport(bytes, format, dialect),
    discard: (importId) => session.discardImport(importId),
    apply: async (importId, onConflict) => {
      await session.applyImport(importId, onConflict, layout.gridStep);
    },
  };
}
