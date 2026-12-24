// The design preview's DBML text (CM-01.1): the preview keeps its diagram in memory with no core,
// so a short-lived core session opens it and writes the text.
import type { CodeSource } from "#lib/features/code-mode/code-pane-state.svelte.ts";
import type { CoreSession } from "#lib/state/core-session.svelte.ts";

import type { PreviewDiagram } from "./preview-diagram.svelte.ts";
import { previewDiagramBytes } from "./preview-import-source.ts";

export function createPreviewCodeSource(
  diagram: PreviewDiagram,
  startSession: () => Promise<CoreSession>,
): CodeSource {
  return {
    read: async () => {
      const session = await startSession();
      try {
        await session.open(previewDiagramBytes(diagram), "dbtablesketch");
        return (await session.openCode()).text;
      } finally {
        session.close();
      }
    },
    release: () => {},
  };
}
