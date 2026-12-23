// Saving before a version is tagged (VH-01.2), so a version is always a saved document. A diagram
// never saved asks Save as over the Tag a version dialog, which waits for its answer. A changed
// file and a revision conflict show their own questions, and nothing is tagged.
import type {
  DiagramStorageController,
  SaveResult,
} from "#lib/features/diagrams/diagram-storage-controller.svelte.ts";
import { describeStorageProblem } from "#lib/features/diagrams/save-places.ts";
import { editorMessages } from "#lib/i18n/editor-messages.ts";
import { messages } from "#lib/i18n/en.ts";

type SaveBeforeTaggingOptions = {
  controller: Pick<
    DiagramStorageController,
    "saveForVersion" | "waitForSaves" | "savedAt" | "storageProblemReason"
  >;
  /** Opens Save as and resolves once it closed, saved or cancelled. */
  askSaveAs: () => Promise<void>;
  /** The toast of a save whose file needs a word: not written, or downloaded alone. */
  reportSaveResult: (result: SaveResult) => void;
  isOnServer: boolean;
};

/** Null once the diagram is saved, otherwise why it is not, in words for the dialog. */
export async function saveBeforeTagging(options: SaveBeforeTaggingOptions): Promise<string | null> {
  const { controller, askSaveAs, reportSaveResult, isOnServer } = options;
  const labels = editorMessages.versionHistory;
  const result = await controller.saveForVersion();
  if (result.ok) {
    if (result.fileProblem !== null) {
      reportSaveResult(result);
    }
    return null;
  }
  if (result.reason === "never_saved") {
    await askSaveAs();
    // Save as closed while it still wrote.
    await controller.waitForSaves();
    return controller.savedAt === null
      ? (controller.storageProblemReason ?? labels.saveFirst)
      : null;
  }
  if (result.reason === "file_changed") {
    return labels.fileChanged(result.fileName);
  }
  if (result.reason === "read_only") {
    return messages.saving.readOnly;
  }
  if (result.downloadedAs !== undefined) {
    reportSaveResult(result);
  }
  return controller.storageProblemReason ?? describeStorageProblem(result.problem, isOnServer);
}
