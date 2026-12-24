// The DBML text of the document a core session has open.
import type { Dialect } from "@dbtablesketch/core-protocol";

import { showTableCapMessage } from "#lib/commands/table-cap-message.ts";
import type { CoreSession } from "#lib/state/core-session.svelte.ts";
import { TableCapError } from "#lib/state/table-cap.ts";

import type { CodeSource } from "./code-source.ts";
import { offeredTypes } from "./offered-types.ts";

export function sessionCodeSource(
  session: Pick<
    CoreSession,
    | "openCode"
    | "closeCode"
    | "editCode"
    | "locateCode"
    | "formatCode"
    | "wholeCode"
    | "listenToCode"
    | "requireTableCap"
    | "typeCatalog"
    | "dialect"
  >,
  /** The canvas grid new objects are placed on, null for none. */
  gridStep: () => number | null = () => null,
): CodeSource {
  let isOverTableCap = false;

  /**
   * What the text says is on the diagram already, so going over the playground's table cap is told
   * and not refused: refusing would take away what was typed.
   */
  async function tellTableCap(): Promise<void> {
    try {
      await session.requireTableCap();
      isOverTableCap = false;
    } catch (error) {
      if (error instanceof TableCapError && !isOverTableCap) {
        isOverTableCap = true;
        showTableCapMessage(error);
      }
    }
  }

  return {
    open: () => session.openCode(),
    close: () => session.closeCode(),
    edit: async (edit) => {
      const edited = await session.editCode({ ...edit, snap_step: gridStep() });
      void tellTableCap();
      return edited;
    },
    locate: (target) => session.locateCode(target),
    format: (editorRevision) => session.formatCode(editorRevision),
    wholeText: () => session.wholeCode(),
    types: async () => offeredTypes(await session.typeCatalog(session.dialect as Dialect)),
    listen: (events) => session.listenToCode(events),
  };
}
