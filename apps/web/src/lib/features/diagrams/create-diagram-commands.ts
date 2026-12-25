// Open, Save, Save as, Make a copy, Diagram settings, and undo and redo of the real document for
// the editor, with the toasts that report how each went (PG-08.1, PG-08.5, PG-09.1, PG-11.1 to
// PG-11.3, DM-04.1, DM-04.2, PG-09.6, PG-09.7, PG-09.8). When browser storage is full or blocked, or a
// linked file was not written, the message offers Save as instead (PG-08.5).
import { toast } from "@dbtablesketch/ui/components/ui/sonner/index.js";

import { showUndoMessage } from "#lib/features/canvas-ui/undo-message.ts";
import { messages } from "#lib/i18n/en.ts";
import type { CoreSession } from "#lib/state/core-session.svelte.ts";
import type { DiagramPlace } from "#lib/storage/diagram-place.ts";
import type { FileStorage } from "#lib/storage/file-storage.ts";
import type { StorageAdapter } from "#lib/storage/storage-adapter.ts";

import type { DiagramCommands, DocumentHistory } from "./diagram-commands.ts";
import type {
  DiagramStorageController,
  SaveAsChoice,
  SaveAsOutcome,
  SaveResult,
} from "./diagram-storage-controller.svelte.ts";
import {
  dismissFileChangedNotice,
  showFileChangedNotice,
  type FileChangedNotice,
} from "./file-changed-notice.ts";
import type { MakeCopyChoice } from "./make-copy-dialog.svelte";
import { copyIntoDiagram, makeDiagramCopy } from "./make-diagram-copy.ts";
import { openFileInEditor, type OpenFilePlace } from "./open-file-command.ts";
import type { OpenedFileHandOff } from "./opened-files.ts";
import { describeStorageProblem, linkedFilePath } from "./save-places.ts";

type CommandOptions = {
  /** Null for the sample diagram, which is never saved. */
  controller: DiagramStorageController | null;
  /** The open document's core session; null for the sample diagram. */
  session: CoreSession | null;
  /** Starts a second core session, for Make a copy and for reading an SQL file. */
  startSession: () => Promise<CoreSession>;
  /** The snap grid's step; null when snapping is off. */
  gridStep: () => number | null;
  diagrams: StorageAdapter;
  files: FileStorage;
  handOff: OpenedFileHandOff;
  diagramId: string;
  /** True for a file from a newer format version, or while another tab edits the diagram. */
  isReadOnly: () => boolean;
  /** Opens the Diagram settings dialog. */
  openSettings: () => void;
  /**
   * Opens the Save as dialog (PG-11.1). The three Save as options are left out only for the
   * sample diagram (no controller), whose design preview has its own Save as.
   */
  openSaveAs?: () => void;
  /** Closes the Save as dialog once Save as saved. */
  closeSaveAs?: () => void;
  /**
   * Opens the Make a copy dialog (DM-04.1, DM-04.2); left out only for the sample diagram (no
   * controller), whose design preview has its own.
   */
  openMakeCopy?: () => void;
  /** Where an opened file's diagram opens (diagram-place.ts). */
  place: DiagramPlace;
  /** Called with the place once Save as saved, so the dialog selects it next time (PG-11.2). */
  rememberSavePlace?: (choice: SaveAsChoice) => void;
  /**
   * Opens another saved diagram's editor page. `isLeavingChanges` opens it without asking about
   * this diagram's unsaved changes, which the other diagram already holds (SV-06.10).
   */
  openDiagram: (diagramId: string, openOptions?: { isLeavingChanges?: boolean }) => Promise<void>;
  /** The current time as ISO 8601. */
  now: () => string;
  /**
   * The diagrams are kept on the server (DM-03.1, D2 of the server-saving plan): it is the only save place, so the
   * toasts name no place and offer no Save as. False when not given.
   */
  isOnServer?: boolean;
};

/** How long a storage problem stays on screen, so there is time to choose Save as. */
const storageProblemToastMilliseconds = 20_000;

export function createDiagramCommands(options: CommandOptions): DiagramCommands {
  const { controller, session, files, handOff, diagramId, isReadOnly, openSettings } = options;
  const isOnServer = options.isOnServer ?? false;

  const openSaveAsDialog = options.openSaveAs ?? (() => undefined);
  /**
   * Save as on the problem toasts (PG-08.5, PG-09.6), in place of the save that failed; none in
   * server mode, which has no Save as (D2 of the server-saving plan).
   */
  const saveAsInstead = isOnServer
    ? {}
    : { action: { label: messages.saving.saveAsInstead, onClick: openSaveAsDialog } };

  function openSaveAs(): void {
    if (!controller) {
      toast(messages.saving.sampleNotSaved);
      return;
    }
    openSaveAsDialog();
  }

  async function save(): Promise<void> {
    if (!controller) {
      toast(messages.saving.sampleNotSaved);
      return;
    }
    reportSaveResult(controller, await controller.save());
  }

  async function saveAs(choice: SaveAsChoice): Promise<void> {
    if (!controller) {
      toast(messages.saving.sampleNotSaved);
      return;
    }
    try {
      reportSaveAsOutcome(controller, choice, await controller.saveAs(choice));
    } catch (error) {
      toast.error(messages.saving.notSaved, { description: (error as Error).message });
    }
  }

  async function replaceFile(): Promise<void> {
    if (!controller) {
      return;
    }
    try {
      reportSaveAsOutcome(
        controller,
        { place: "device", fileName: "" },
        await controller.replaceFile(),
      );
    } catch (error) {
      toast.error(messages.saving.notSaved, { description: (error as Error).message });
    }
  }

  /**
   * A cancelled folder window or the Replace question leaves Save as open with nothing reported;
   * once saved the dialog closes, the place is remembered and the save is reported.
   */
  function reportSaveAsOutcome(
    controller: DiagramStorageController,
    choice: SaveAsChoice,
    outcome: SaveAsOutcome,
  ): void {
    if (outcome.outcome !== "saved") {
      return;
    }
    options.closeSaveAs?.();
    if (outcome.result.ok) {
      options.rememberSavePlace?.(choice);
    }
    reportSaveResult(controller, outcome.result);
  }

  /**
   * The toast for a Save, by the place it wrote (as the design preview's), and none for a changed
   * file, whose question the editor shows (PG-09.7), a revision conflict, whose question the editor
   * shows too (SV-06.10), or a diagram never saved, which opens Save as. A failed server save says
   * the server's reason (SV-06.11).
   */
  function reportSaveResult(controller: DiagramStorageController, result: SaveResult): void {
    const linkedFile = controller.linkedFile;
    if (!result.ok && result.reason === "file_changed") {
      return;
    }
    if (!result.ok && result.reason === "storage" && result.problem === "conflict") {
      return;
    }
    if (!result.ok && result.reason === "never_saved") {
      openSaveAsDialog();
      return;
    }
    if (result.ok && result.fileProblem !== null) {
      // PG-09.6: browser storage is saved, the linked file is not.
      toast.error(messages.saving.fileNotWritten(linkedFile?.fileName ?? ""), {
        description: messages.linkedFileProblems[result.fileProblem],
        duration: storageProblemToastMilliseconds,
        ...saveAsInstead,
      });
    } else if (result.ok && linkedFile) {
      toast.success(messages.saving.savedToFile(linkedFilePath(linkedFile)));
    } else if (result.ok && controller.downloadFileName !== null) {
      toast.success(messages.saving.downloaded(controller.downloadFileName));
    } else if (result.ok) {
      toast.success(isOnServer ? messages.saving.saved : messages.saving.savedInBrowser);
    } else if (result.reason === "read_only") {
      toast.error(messages.saving.notSaved, { description: messages.saving.readOnly });
    } else if (result.downloadedAs !== undefined) {
      // Download still gave the user the file; only the browser's copy is missing.
      toast.warning(messages.saving.downloadedWithoutBrowserCopy(result.downloadedAs), {
        description: messages.storageProblems[result.problem],
        duration: storageProblemToastMilliseconds,
      });
    } else {
      toast.error(messages.saving.notSaved, {
        description:
          controller.storageProblemReason ?? describeStorageProblem(result.problem, isOnServer),
        duration: storageProblemToastMilliseconds,
        ...saveAsInstead,
      });
    }
  }

  /** Reload in the revision conflict question (SV-06.10): the saved version replaces this tab's. */
  async function reloadStoredVersion(): Promise<void> {
    if (!controller) {
      return;
    }
    await controller.reloadStoredVersion();
    if (controller.status === "ready") {
      toast(messages.revisionConflict.reloaded);
    }
  }

  /**
   * Save as a copy in the revision conflict question (SV-06.10): this tab's version becomes a new
   * diagram with new ids, saved and opened; the diagram the other tab saved is not written. A copy
   * that could not be saved leaves the question waiting.
   */
  async function saveConflictAsCopy(): Promise<void> {
    if (!controller || !session) {
      return;
    }
    let copyId: string;
    try {
      copyId = await makeDiagramCopy({
        source: session,
        startSession: options.startSession,
        storage: options.diagrams,
        copyName: messages.makeCopy.copyName,
        now: options.now,
      });
    } catch (error) {
      toast.error(messages.makeCopy.notMade, { description: (error as Error).message });
      return;
    }
    await controller.dropChangesKeptInCopy();
    await options.openDiagram(copyId, { isLeavingChanges: true });
    toast.success(messages.revisionConflict.copySaved);
  }

  async function overwriteChangedFile(): Promise<void> {
    if (!controller) {
      return;
    }
    dismissFileChangedNotice();
    reportSaveResult(controller, await controller.overwriteChangedFile());
  }

  async function openFileVersion(): Promise<void> {
    const linkedFile = controller?.linkedFile;
    if (!controller || !linkedFile) {
      return;
    }
    dismissFileChangedNotice();
    await controller.openFileVersion();
    if (controller.status === "ready") {
      toast.success(messages.fileChanged.opened(linkedFilePath(linkedFile)));
    }
  }

  /**
   * The notice about a linked file changed on disk. Its button asks what Save asks; after opening
   * from the list it opens the file's version at once, when that drops nothing.
   */
  function tellFileChanged(notice: FileChangedNotice): void {
    showFileChangedNotice(notice, () => {
      if (!controller || isReadOnly()) {
        return;
      }
      if (notice.foundBy === "opening" && !controller.hasChangesMissingFromFile) {
        void openFileVersion();
      } else {
        void controller.askAboutChangedFile();
      }
    });
  }

  async function unlinkFile(): Promise<void> {
    dismissFileChangedNotice();
    const path = await controller?.unlinkFile();
    if (path) {
      toast(messages.saving.unlinked(path));
    }
  }

  async function open(openOptions: { where?: OpenFilePlace } = {}): Promise<void> {
    try {
      const file = await files.chooseFile();
      await openFileInEditor(file, {
        where: openOptions.where,
        handOff,
        currentDiagramId: diagramId,
        openHere: controller ? (chosen) => controller.openFile(chosen) : undefined,
        startSession: options.startSession,
        place: options.place,
      });
    } catch (error) {
      toast.error(messages.fileOpening.couldNotOpen, { description: (error as Error).message });
    }
  }

  function makeCopy(): void {
    if (!controller || !session) {
      toast(messages.makeCopy.sampleNotCopied);
      return;
    }
    options.openMakeCopy?.();
  }

  /**
   * Make a copy in the dialog: a new diagram, opened (DM-04.1), or added into a saved diagram
   * while this one stays open (DM-04.2).
   */
  async function makeCopyAs(choice: MakeCopyChoice): Promise<void> {
    if (!controller || !session) {
      toast(messages.makeCopy.sampleNotCopied);
      return;
    }
    if (choice.target === "existing") {
      try {
        const target = await copyIntoDiagram({
          source: session,
          startSession: options.startSession,
          storage: options.diagrams,
          targetDiagramId: choice.diagramId,
          onConflict: choice.onConflict,
          gridStep: options.gridStep(),
          now: options.now,
        });
        toast.success(messages.makeCopyDialog.addedTo(target.name));
      } catch (error) {
        toast.error(messages.makeCopy.notMade, { description: (error as Error).message });
      }
      return;
    }
    try {
      const copyId = await makeDiagramCopy({
        source: session,
        startSession: options.startSession,
        storage: options.diagrams,
        copyName: messages.makeCopy.copyName,
        now: options.now,
      });
      await options.openDiagram(copyId);
      toast.success(isOnServer ? messages.makeCopy.madeOnServer : messages.makeCopy.made);
    } catch (error) {
      toast.error(messages.makeCopy.notMade, { description: (error as Error).message });
    }
  }

  // Undo and redo go to the core for a real document; edits are refused while another tab edits.
  // Each says what it changed with the opposite action as its button (SE-04.4).
  const undo = async () => {
    await session?.whenEditsSettle();
    const label = session?.history.undoLabel;
    await session?.undo();
    if (label) {
      showUndoMessage("undo", label, () => void redo());
    }
  };
  const redo = async () => {
    await session?.whenEditsSettle();
    const label = session?.history.redoLabel;
    await session?.redo();
    if (label) {
      showUndoMessage("redo", label, () => void undo());
    }
  };
  const history: DocumentHistory | null = session
    ? {
        undo,
        redo,
        hasPendingEdits: () => session.hasPendingEdits(),
        undoLabel: () => session.history.undoLabel,
        redoLabel: () => session.history.redoLabel,
        canUndo: () => session.history.canUndo && !isReadOnly(),
        canRedo: () => session.history.canRedo && !isReadOnly(),
      }
    : null;

  return {
    open,
    save,
    reportSaveResult: (result) => {
      if (controller) {
        reportSaveResult(controller, result);
      }
    },
    openSaveAs,
    saveAs,
    replaceFile,
    cancelReplace: () => controller?.cancelReplace(),
    makeCopy,
    makeCopyAs,
    canMakeCopy: () => controller?.status === "ready" && !isReadOnly(),
    history,
    openSettings: () => {
      if (!controller) {
        toast(messages.diagramSettings.sampleNotEditable);
        return;
      }
      openSettings();
    },
    // The sample's Save explains that it is not saved, so it stays available there.
    canSave: () => controller === null || (controller.status === "ready" && !isReadOnly()),
    overwriteChangedFile,
    openFileVersion,
    tellFileChanged,
    cancelFileChanged: () => controller?.cancelFileChanged(),
    reloadStoredVersion,
    saveConflictAsCopy,
    closeConflictQuestion: () => controller?.closeConflictDialog(),
    unlinkFile,
    isLinked: () => (controller?.link ?? null) !== null,
    linkedFilePath: () => (controller?.linkedFile ? linkedFilePath(controller.linkedFile) : null),
  };
}
