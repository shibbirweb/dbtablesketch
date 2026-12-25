// The editor's diagram commands (Open, Save, Save as, Make a copy, Diagram settings, and
// undo and redo of the real document). The editor registers them in its CommandRegistry, so the
// menu bar and the shortcuts run the same code (11-ui-architecture.md, Commands, menus and
// shortcuts).

import type { SaveAsChoice, SaveResult } from "./diagram-storage-controller.svelte.ts";
import type { FileChangedNotice } from "./file-changed-notice.ts";
import type { MakeCopyChoice } from "./make-copy-dialog.svelte";
import type { OpenFilePlace } from "./open-file-command.ts";

export type DiagramCommands = {
  /** File > Open > This device... (PG-09.1, PG-09.10): the file picker, then this window or a new tab. */
  open: (options?: { where?: OpenFilePlace }) => Promise<void>;
  /** Save (PG-08.1, PG-11.3); opens Save as for a diagram never saved. */
  save: () => Promise<void>;
  /** The toast that says how a save went; used by tagging, which saves first (VH-01.2). */
  reportSaveResult: (result: SaveResult) => void;
  /** File > Save as (PG-11.1): opens the Save as dialog. */
  openSaveAs: () => void;
  /** Save in the Save as dialog (PG-11.1, PG-11.2): closes it and reports once saved. */
  saveAs: (choice: SaveAsChoice) => Promise<void>;
  /** Replace in the question Save as > This device asks for a name already in the folder (D9). */
  replaceFile: () => Promise<void>;
  /** Cancel in that question: nothing changes and Save as stays open. */
  cancelReplace: () => void;
  openSettings: () => void;
  /** File > Make a copy (DM-04.1, DM-04.2): opens the Make a copy dialog. */
  makeCopy: () => void;
  /**
   * Make a copy in the dialog: a new local diagram with the same content and new ids, opened
   * (DM-04.1), or the content added into another saved diagram, staying here (DM-04.2).
   */
  makeCopyAs: (choice: MakeCopyChoice) => Promise<void>;
  /** False for the sample and while another tab edits the diagram. */
  canMakeCopy: () => boolean;
  /**
   * Undo and redo of the real document through the core; null for the sample diagram, whose
   * design preview keeps its own history.
   */
  history: DocumentHistory | null;
  /** False while the diagram is read-only or still opening; Save and Save as are disabled then. */
  canSave: () => boolean;
  /** Overwrite in the file changed on disk question (PG-09.7): saves without asking again. */
  overwriteChangedFile: () => Promise<void>;
  /** Open the file's version in the file changed on disk question (PG-09.7). */
  openFileVersion: () => Promise<void>;
  /** Says that the linked file changed on disk, with the way to decide. */
  tellFileChanged: (notice: FileChangedNotice) => void;
  /** Cancel in the file changed on disk question (PG-09.7): nothing is written. */
  cancelFileChanged: () => void;
  /** Reload in the revision conflict question (SV-06.10): opens the version the server holds. */
  reloadStoredVersion: () => Promise<void>;
  /** Save as a copy in the revision conflict question (SV-06.10): a new diagram, opened. */
  saveConflictAsCopy: () => Promise<void>;
  /** Closes the revision conflict question without an answer; Save shows it again (SV-06.10). */
  closeConflictQuestion: () => void;
  /** File > Unlink file (PG-09.8): Save stops writing to the file, which stays on disk. */
  unlinkFile: () => Promise<void>;
  /** Whether the diagram is linked to a file (PG-09.5); false for the sample. */
  isLinked: () => boolean;
  /** The linked folder and file name for the File menu (PG-09.8); null without a link. */
  linkedFilePath: () => string | null;
};

export type DocumentHistory = {
  undo: () => Promise<void>;
  redo: () => Promise<void>;
  /** Whether an edit is still on its way to the core (undo then waits for it). */
  hasPendingEdits: () => boolean;
  /** What the next undo and redo change, for the Edit menu (SE-04.3). */
  undoLabel: () => string | null;
  redoLabel: () => string | null;
  canUndo: () => boolean;
  canRedo: () => boolean;
};
