// Open, Save, Save to file, Make a copy, Diagram settings, and undo and redo of the real document
// for the editor, with the toasts that report how each went (PG-08.1, PG-08.5, PG-09.1, PG-09.2,
// DM-04.1, PG-09.6, PG-09.7, PG-09.8). When browser storage is full or blocked, or a linked file was not written,
// the message offers Save to file instead (PG-08.5).
import { toast } from "@dbtablesketch/ui/components/ui/sonner/index.js";

import { showUndoMessage } from "#lib/features/canvas-ui/undo-message.ts";
import { messages } from "#lib/i18n/en.ts";
import type { CoreSession } from "#lib/state/core-session.svelte.ts";
import type { FileStorage } from "#lib/storage/file-storage.ts";
import type { StorageAdapter } from "#lib/storage/storage-adapter.ts";

import type { DiagramCommands, DocumentHistory } from "./diagram-commands.ts";
import type { DiagramStorageController, SaveResult } from "./diagram-storage-controller.svelte.ts";
import { makeDiagramCopy } from "./make-diagram-copy.ts";
import { openFileInEditor } from "./open-file-command.ts";
import type { OpenedFileHandOff } from "./opened-files.ts";
import { linkedFilePath } from "./save-places.ts";

type CommandOptions = {
  /** Null for the sample diagram, which is never saved. */
  controller: DiagramStorageController | null;
  /** The open document's core session; null for the sample diagram. */
  session: CoreSession | null;
  /** Starts a second core session, for Make a copy and for reading an SQL file. */
  startSession: () => Promise<CoreSession>;
  diagrams: StorageAdapter;
  files: FileStorage;
  handOff: OpenedFileHandOff;
  diagramId: string;
  /** True for a file from a newer format version, or while another tab edits the diagram. */
  isReadOnly: () => boolean;
  /** Opens the Diagram settings dialog. */
  openSettings: () => void;
  /** Opens another saved diagram's editor page. */
  openDiagram: (diagramId: string) => Promise<void>;
  /** The current time as ISO 8601. */
  now: () => string;
};

/** How long a storage problem stays on screen, so there is time to choose Save to file. */
const storageProblemToastMilliseconds = 20_000;

export function createDiagramCommands(options: CommandOptions): DiagramCommands {
  const { controller, session, files, handOff, diagramId, isReadOnly, openSettings } = options;

  async function saveToFile(): Promise<void> {
    if (!controller) {
      toast(messages.saving.sampleNotSaved);
      return;
    }
    try {
      const saved = await controller.saveToFile();
      if (saved === null) {
        return;
      }
      if ("readOnly" in saved) {
        toast.error(messages.saving.notSaved, { description: messages.saving.readOnly });
      } else if (saved.method === "file") {
        toast.success(messages.saving.savedToFile(saved.name));
      } else {
        toast.success(messages.saving.downloaded(saved.name));
      }
    } catch (error) {
      toast.error(messages.saving.notSaved, { description: (error as Error).message });
    }
  }

  async function save(): Promise<void> {
    if (!controller) {
      toast(messages.saving.sampleNotSaved);
      return;
    }
    reportSaveResult(controller, await controller.save());
  }

  /** The toast for a Save; none for a changed file, whose question the editor shows (PG-09.7). */
  function reportSaveResult(controller: DiagramStorageController, result: SaveResult): void {
    const linkedFile = controller.linkedFile;
    if (!result.ok && result.reason === "file_changed") {
      return;
    }
    if (result.ok && result.fileProblem !== null) {
      // PG-09.6: browser storage is saved, the linked file is not.
      toast.error(messages.saving.fileNotWritten(linkedFile?.fileName ?? ""), {
        description: messages.linkedFileProblems[result.fileProblem],
        duration: storageProblemToastMilliseconds,
        action: { label: messages.saving.saveToFileInstead, onClick: () => void saveToFile() },
      });
    } else if (result.ok && linkedFile) {
      toast.success(messages.saving.savedToFile(linkedFilePath(linkedFile)));
    } else if (result.ok) {
      toast.success(messages.saving.savedInBrowser);
    } else if (result.reason === "read_only") {
      toast.error(messages.saving.notSaved, { description: messages.saving.readOnly });
    } else {
      toast.error(messages.saving.notSaved, {
        description: messages.storageProblems[result.problem],
        duration: storageProblemToastMilliseconds,
        action: { label: messages.saving.saveToFileInstead, onClick: () => void saveToFile() },
      });
    }
  }

  async function overwriteChangedFile(): Promise<void> {
    if (!controller) {
      return;
    }
    reportSaveResult(controller, await controller.overwriteChangedFile());
  }

  async function openFileVersion(): Promise<void> {
    const linkedFile = controller?.linkedFile;
    if (!controller || !linkedFile) {
      return;
    }
    await controller.openFileVersion();
    if (controller.status === "ready") {
      toast.success(messages.fileChanged.opened(linkedFilePath(linkedFile)));
    }
  }

  async function unlinkFile(): Promise<void> {
    const path = await controller?.unlinkFile();
    if (path) {
      toast(messages.saving.unlinked(path));
    }
  }

  async function open(): Promise<void> {
    try {
      const file = await files.chooseFile();
      await openFileInEditor(file, {
        handOff,
        currentDiagramId: diagramId,
        openHere: controller ? (chosen) => controller.openFile(chosen) : undefined,
        startSession: options.startSession,
      });
    } catch (error) {
      toast.error(messages.fileOpening.couldNotOpen, { description: (error as Error).message });
    }
  }

  async function makeCopy(): Promise<void> {
    if (!controller || !session) {
      toast(messages.makeCopy.sampleNotCopied);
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
      toast.success(messages.makeCopy.made);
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
    saveToFile,
    makeCopy,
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
    cancelFileChanged: () => controller?.cancelFileChanged(),
    unlinkFile,
    isLinked: () => (controller?.link ?? null) !== null,
    linkedFilePath: () => (controller?.linkedFile ? linkedFilePath(controller.linkedFile) : null),
  };
}
