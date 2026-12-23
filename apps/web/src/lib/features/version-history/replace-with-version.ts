// Restoring's last steps (VH-04.2, VH-04.3): the version's document takes the open one's place as
// one undo step, and is saved at once as Save does, with its linked file and its questions.
import type {
  DiagramStorageController,
  SaveResult,
} from "#lib/features/diagrams/diagram-storage-controller.svelte.ts";
import { editorMessages } from "#lib/i18n/editor-messages.ts";
import type { CoreSession } from "#lib/state/core-session.svelte.ts";
import { storageProblemOf } from "#lib/storage/storage-adapter.ts";

type ReplaceWithVersionOptions = {
  session: Pick<CoreSession, "apply">;
  controller: Pick<DiagramStorageController, "save" | "waitForSaves">;
  /** Forgets what the editor knows only about the replaced document. */
  onReplaced: () => void;
  /** The toast of a save that needs a word: it failed, or its linked file was not written. */
  reportSaveResult: (result: SaveResult) => void;
};

/**
 * Rejects when the core refuses the document, which then stays as it was. A save that fails leaves
 * the restored document open and unsaved, as after any edit.
 */
export async function replaceWithVersion(
  options: ReplaceWithVersionOptions,
  documentText: string,
): Promise<void> {
  const { session, controller, onReplaced, reportSaveResult } = options;
  await session.apply(editorMessages.versionHistory.restoreStep, [
    { op: "document.replace", json: documentText },
  ]);
  onReplaced();
  let result: SaveResult;
  try {
    // An autosave still writing the linked file would look like a file changed on disk.
    await controller.waitForSaves();
    result = await controller.save();
  } catch (error) {
    result = { ok: false, reason: "storage", problem: storageProblemOf(error) };
  }
  if (!result.ok || result.fileProblem !== null) {
    reportSaveResult(result);
  }
}
