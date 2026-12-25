// Where the open diagram comes from and where it is saved (PG-08, PG-09, PG-11), on top of
// CoreSession: open from browser storage or a file, Save (serialize, then BrowserStorage and the
// linked file, PG-09.6, or a download while Download is the save place, D4), Save as (This device,
// Browser or Download, which moves the save place), and recovery drafts shortly after every
// change (PG-08.3). CoreSession only knows the core; this controller knows storage.
import { isDiagramFileName, readDiagramFile } from "@dbtablesketch/file-format";
import type { Dialect, RelationshipStyle, TypeCatalog } from "@dbtablesketch/core-protocol";
import { getContext, setContext } from "svelte";

import {
  describeStorageProblem,
  diagramFileName,
  linkedFilePath,
  type LinkedFile,
  type SavePlace,
  type SaveStatus,
  type SaveStatusPlace,
} from "./save-places.ts";
import { AutosaveTimer } from "./autosave-timer.ts";
import type { FileChangedNotice } from "./file-changed-notice.ts";
import {
  settingsChangesOf,
  settingsOperationsOf,
  settingsValuesOf,
} from "./diagram-settings-values.ts";
import { currentTimeIso } from "./saved-time.ts";

import type { DiagramSettingsValues } from "#lib/features/canvas-ui/diagram-settings.ts";
import { parseTypeText, typeText } from "#lib/features/tables-panel/column-type-text.ts";
import { messages } from "#lib/i18n/en.ts";
import type { CoreSession } from "#lib/state/core-session.svelte.ts";
import {
  isSameStamp,
  type FileLink,
  type FileLinks,
  type FileStamp,
} from "#lib/storage/file-links.ts";
import {
  askWritePermission,
  hasFileNamed,
  hasReadPermission,
  hasWritePermission,
  linkedFileProblemOf,
  readFileStamp,
  readLinkedFile,
  writeLinkedFile,
  type FileStorage,
  type LinkedFileProblem,
  type OpenedFile,
} from "#lib/storage/file-storage.ts";
import { importedDiagramName } from "#lib/storage/imported-files.ts";
import {
  DraftWriter,
  type RecoveryDraft,
  type RecoveryDrafts,
} from "#lib/storage/recovery-drafts.ts";
import {
  StorageError,
  storageProblemOf,
  type DiagramSummary,
  type StorageAdapter,
  type StorageProblem,
} from "#lib/storage/storage-adapter.ts";
import type { StoragePersistence } from "#lib/storage/storage-persistence.svelte.ts";

export type DiagramLoadStatus = "loading" | "ready" | "not_found" | "failed";

export type SaveResult =
  | { ok: true; fileProblem: LinkedFileProblem | null }
  | { ok: false; reason: "read_only" }
  /** The diagram was never saved: nothing is written and the editor opens Save as (PG-11.3). */
  | { ok: false; reason: "never_saved" }
  | { ok: false; reason: "file_changed"; fileName: string }
  | {
      ok: false;
      reason: "storage";
      problem: StorageProblem;
      /**
       * The file downloaded anyway while Download is the save place, so the work still leaves a
       * browser that keeps nothing (private windows); absent otherwise.
       */
      downloadedAs?: string;
    };

/** Save as > Save: saved, stopped to ask Replace (D9), or the folder window was cancelled. */
export type SaveAsOutcome =
  { outcome: "saved"; result: SaveResult } | { outcome: "asking" } | { outcome: "cancelled" };

/** What Save as was given: the place and the typed file name (PG-11.1). */
export type SaveAsChoice = { place: SavePlace; fileName: string };

type ControllerOptions = {
  session: CoreSession;
  storage: StorageAdapter;
  files: FileStorage;
  /** Each diagram's linked file (PG-09.5), kept in browser storage. */
  fileLinks: FileLinks;
  recoveryDrafts: RecoveryDrafts;
  /** How long after the last change a recovery draft is written. */
  draftDelayMilliseconds?: number;
  /** The current time as ISO 8601. */
  now?: () => string;
  /** Asked to keep the app's storage after the first browser save of the page (PG-08.8). */
  persistence?: StoragePersistence;
  /**
   * Whether autosave is on in static mode (PG-17.2); off when not given, so tests opt in. Server
   * mode reads the diagram's `autosave_seconds` instead (DM-03.4) and ignores this.
   */
  isAutosaveOn?: () => boolean;
  /** How long after the last change autosave runs (PG-17.1). */
  autosaveQuietMilliseconds?: number;
  /**
   * The longest a change waits for autosave while changes keep coming in static mode (PG-17.1).
   * Server mode waits the diagram's `autosave_seconds` (DM-03.3).
   */
  autosaveLongestWaitMilliseconds?: number;
  /**
   * How long one second of `autosave_seconds` lasts in server mode: 1000, unless a test shortens
   * the waits.
   */
  autosaveSecondMilliseconds?: number;
  /**
   * Whether `storage` is the server's (server mode, SV-06.9): a saved diagram's place is then
   * `server`, and hiding the tab with unsaved changes autosaves at once.
   */
  isServerStorage?: boolean;
  /**
   * Server mode (DM-01.6): called after each successful server write (Save, autosave, saving
   * before leaving), once the save has answered, so the save request always goes before any
   * thumbnail work. What it does never changes the save's result or status.
   */
  afterServerSave?: (diagramId: string) => void;
  /**
   * Called when autosave, or opening the diagram from the list, finds the linked file changed on
   * disk: once for each change of the file, and not for one that Save already asked about.
   */
  onFileChanged?: (notice: FileChangedNotice) => void;
};

export class DiagramStorageController {
  readonly #session: CoreSession;
  readonly #storage: StorageAdapter;
  readonly #files: FileStorage;
  readonly #fileLinks: FileLinks;
  readonly #recoveryDrafts: RecoveryDrafts;
  readonly #draftWriter: DraftWriter;
  readonly #now: () => string;
  readonly #persistence: StoragePersistence | null;
  readonly #isAutosaveOn: () => boolean;
  readonly #autosaveTimer: AutosaveTimer;
  readonly #isServerStorage: boolean;
  readonly #autosaveSecondMilliseconds: number;
  readonly #afterServerSave: ((diagramId: string) => void) | null;
  readonly #onFileChanged: ((notice: FileChangedNotice) => void) | null;
  /** The changed file the user was last told or asked about, by its stamp on disk. */
  #toldFileStamp: FileStamp | null = null;
  /** The `autosave_seconds` the timer was last set to follow (server mode, DM-05.6). */
  #followedAutosaveSeconds: number | null | undefined = undefined;

  status = $state<DiagramLoadStatus>("loading");
  /** Why the diagram could not be opened, when status is `failed`. */
  loadProblem = $state<string | null>(null);
  /** When the diagram was last saved in this browser; null when it never was. */
  savedAt = $state<string | null>(null);
  /**
   * The file the diagram is linked to (PG-09.5): Save writes it too. Null when the diagram has no
   * link or the browser cannot write files.
   */
  link = $state.raw<FileLink | null>(null);
  /**
   * The file Save downloads again while Download is the diagram's save place (D4); null for a
   * linked diagram or one kept only in the browser.
   */
  downloadFileName = $state<string | null>(null);
  /** Asked when the name chosen in Save as > This device is already in the folder (D9). */
  replaceQuestion = $state<{ fileName: string; folderName: string } | null>(null);
  /** Why the last Save to browser storage failed (PG-08.5); null after a successful one. */
  storageProblem = $state<StorageProblem | null>(null);
  /**
   * Server mode (SV-06.10): the last save answered 409 `revision_conflict`, so the diagram was
   * saved in another tab or browser. Autosave and Save wait until Reload or Save as a copy
   * answers it; closing the dialog keeps it. Null when not asking.
   */
  conflictQuestion = $state<{ storedRevision: number | null } | null>(null);
  /** Whether the conflict dialog is on screen; closed, the question still waits. */
  isConflictDialogOpen = $state(false);
  isSaving = $state(false);
  /**
   * The linked file changed on disk since the app last read or wrote it (PG-09.7): Save stopped
   * and the editor asks to Overwrite, Open the file's version or Cancel. Null when not asking.
   */
  fileChangedQuestion = $state<{ fileName: string } | null>(null);
  /**
   * An autosave could not write the linked file because the browser has not given permission
   * since the page loaded (PG-17.3): the file waits for a click on the save status or Save.
   * Cleared by any write of the file.
   */
  isWaitingForFilePermission = $state(false);
  /**
   * Unsaved changes from an earlier visit (a crash or a closed tab), newer than the saved
   * diagram; the editor offers to restore or discard them (PG-08.3).
   */
  recoveryDraft = $state.raw<RecoveryDraft | null>(null);
  /**
   * Serialize marks the document saved in the core even when writing it then fails or the user
   * cancels the file picker, so the controller remembers that the changes are still unsaved.
   */
  #hasUnwrittenChanges = $state(false);
  /**
   * The newest bytes this visit knows of, from the last open or save, and when they were known:
   * a crashed core cannot be serialized, so they reopen the diagram (CR-02.4).
   */
  #lastKnownBytes: ArrayBuffer | null = null;
  #lastKnownAt = "";
  #lastKnownDiagramId: string | null = null;
  /** The server's own sentence for the last failed save (server mode, `failed`); null otherwise. */
  #storageProblemMessage = $state<string | null>(null);
  /** Whether the diagram had unsaved changes when the core crashed (the restart clears isDirty). */
  #wasDirtyAtCrash = false;
  /**
   * Settles once every save started so far has answered: a server save waits for it (DM-03.7), and
   * so does tagging a version (VH-01.2).
   */
  #saveQueue: Promise<void> = Promise.resolve();
  /** Server mode: the saves started and not yet answered or skipped, this one included. */
  #unfinishedServerSaveCount = 0;
  /** Whether the diagram was opened from a link (PG-04.4): only Save stores it the first time. */
  #isLinkDraft = false;
  /** The Save as > This device choice waiting for the Replace answer (D9). */
  #choiceToReplace: { folder: FileSystemDirectoryHandle; fileName: string } | null = null;

  constructor(options: ControllerOptions) {
    this.#session = options.session;
    this.#storage = options.storage;
    this.#files = options.files;
    this.#fileLinks = options.fileLinks;
    this.#recoveryDrafts = options.recoveryDrafts;
    this.#now = options.now ?? currentTimeIso;
    this.#persistence = options.persistence ?? null;
    this.#isServerStorage = options.isServerStorage ?? false;
    this.#afterServerSave = options.afterServerSave ?? null;
    this.#onFileChanged = options.onFileChanged ?? null;
    // Server mode: autosave is a setting of the diagram, the same in every browser (DM-03.4).
    this.#isAutosaveOn = this.#isServerStorage
      ? () => this.#session.autosaveSeconds !== null
      : (options.isAutosaveOn ?? (() => false));
    this.#autosaveSecondMilliseconds = options.autosaveSecondMilliseconds ?? 1000;
    this.#autosaveTimer = new AutosaveTimer({
      save: () => this.#autosave(),
      quietMilliseconds: options.autosaveQuietMilliseconds,
      longestWaitMilliseconds: options.autosaveLongestWaitMilliseconds,
    });
    this.#draftWriter = new DraftWriter({
      diagramId: "",
      drafts: this.#recoveryDrafts,
      readDocument: () => this.#session.serialize({ markSaved: false }),
      delayMilliseconds: options.draftDelayMilliseconds,
      now: () => this.#now(),
      // A draft that cannot be written is not reported: Save says what is wrong with storage.
      onProblem: () => undefined,
    });
  }

  /** The open diagram's name, from the core (it follows renames, undo and redo). */
  /** The diagram's line notation (RL-10), a diagram setting. */
  get relationshipStyle(): RelationshipStyle {
    return this.#session.relationshipStyle;
  }

  get diagramName(): string {
    return this.#session.diagramName;
  }

  get dialect(): string {
    return this.#session.dialect;
  }

  /** The linked folder and file name for the top bar (D9, D10); null without a link. */
  get linkedFile(): LinkedFile | null {
    const link = this.link;
    if (!link) {
      return null;
    }
    return { folderName: link.folderHandle?.name ?? null, fileName: link.fileName };
  }

  /**
   * Where Save writes now (PG-11.2): the linked file (and the browser), the browser and a
   * download (D4), or the browser alone. Null for a diagram never saved: Save then opens Save as.
   * In server mode always the server (DM-03.1, D2 of the server-saving plan): a diagram the server
   * does not have yet is created there by its first save, so Save never asks where.
   */
  get savePlace(): SaveStatusPlace | null {
    if (this.#isServerStorage) {
      return "server";
    }
    if (this.link) {
      return "device";
    }
    if (this.downloadFileName !== null) {
      return "download";
    }
    if (this.savedAt === null) {
      return null;
    }
    return this.#isServerStorage ? "server" : "browser";
  }

  /** What the top bar's save status says (PG-11.3), as on the design preview. */
  get saveStatus(): SaveStatus {
    const place = this.savePlace;
    if (place === null) {
      return { kind: "never_saved" };
    }
    const fileName = this.link?.fileName ?? this.downloadFileName;
    if (this.isSaving) {
      return { kind: "saving", place, fileName };
    }
    // SV-06.11: static mode keeps its words (the save's toast says what went wrong).
    const reason = this.storageProblemReason;
    if (this.#isServerStorage && reason !== null) {
      return { kind: "not_saved", place, fileName, reason };
    }
    if (this.hasUnsavedChanges || this.savedAt === null) {
      return { kind: "unsaved", place, fileName };
    }
    return { kind: "saved", place, fileName, savedAt: this.savedAt };
  }

  /**
   * Why the last save failed, in words for the user: the server's own message for a failed server
   * save (SV-06.11), otherwise the sentence for the storage problem; null after a successful save.
   */
  get storageProblemReason(): string | null {
    if (this.storageProblem === null) {
      return null;
    }
    return (
      this.#storageProblemMessage ??
      describeStorageProblem(this.storageProblem, this.#isServerStorage)
    );
  }

  /** Whether there are changes that are neither in browser storage nor in a file. */
  get hasUnsavedChanges(): boolean {
    return this.#session.isDirty || this.#hasUnwrittenChanges;
  }

  /**
   * Server mode (DM-03.1): whether Save has nothing to send, so it sends no request. A diagram the
   * server never saved always has something to send.
   */
  get #hasNothingToSaveOnServer(): boolean {
    return this.#isServerStorage && !this.hasUnsavedChanges && this.savedAt !== null;
  }

  /** Opens a diagram saved in this browser, and finds unsaved changes from an earlier visit. */
  async openSaved(diagramId: string): Promise<void> {
    await this.#open(async () => {
      const bytes = await this.#storage.load(diagramId);
      await this.#openBytes(bytes);
      const summary = await this.#savedSummaryOf(diagramId);
      this.savedAt = summary?.savedAt ?? null;
      // Blocked storage opens the diagram without its link; Save then writes browser storage only.
      this.link = await this.#fileLinks.read(diagramId).catch(() => null);
      this.downloadFileName = this.link ? null : (summary?.downloadFileName ?? null);
    });
    await this.#findRecoveryDraft(diagramId);
  }

  /**
   * Opens a file from the computer; it joins the list when it is saved (D10). A `.dbts.json` file
   * with a handle becomes the diagram's linked file (PG-09.5). An SQL, DBML or schema.rb
   * file becomes a new diagram named after it, and is never linked, so Save never writes over it.
   * `isLinkDraft` says it was made from a link that holds a schema: autosave leaves it alone until
   * Save has stored it, in server mode too (PG-04.4, PG-17.4).
   */
  async openFile(file: OpenedFile, { isLinkDraft = false } = {}): Promise<void> {
    this.#isLinkDraft = isLinkDraft;
    const importedName = importedDiagramName(file.name);
    await this.#open(async () => {
      await this.#openBytes(file.bytes, importedName);
      const documentId = this.#session.documentId ?? "";
      // In server mode the diagram's only save place is the server (D2), so a file is never linked.
      if (!this.#isServerStorage && file.handle && isDiagramFileName(file.name)) {
        await this.#keepLink({
          diagramId: documentId,
          fileHandle: file.handle,
          // The open picker gives no folder (D10).
          folderHandle: null,
          fileName: file.name,
          stamp: file.stamp,
        });
      } else {
        this.link = null;
      }
      const summary = await this.#savedSummaryOf(documentId);
      this.savedAt = summary?.savedAt ?? null;
      this.downloadFileName = this.link ? null : (summary?.downloadFileName ?? null);
    });
  }

  /**
   * Call after every change to the document: a recovery draft is written shortly after the
   * last of a burst of changes (PG-08.3).
   */
  noteChange(): void {
    if (this.#session.documentId && !this.#session.isReadOnly) {
      this.#draftWriter.diagramId = this.#session.documentId;
      this.#draftWriter.schedule();
    }
    this.followAutosaveSetting();
    if (this.canAutosave) {
      this.#autosaveTimer.noteChange();
    }
  }

  /** The diagram's autosave interval in seconds (DM-05.6); null when autosave is off. */
  get autosaveSeconds(): number | null {
    return this.#session.autosaveSeconds;
  }

  /**
   * Server mode (DM-03.3, DM-05.6): sets the autosave timer to the diagram's `autosave_seconds`
   * once it changed (Diagram settings, undo, another diagram opened), so the change takes effect
   * at once: off drops a waiting autosave, a new interval restarts the longest wait, and turning
   * it on with unsaved changes starts the timing. Static mode keeps its File menu switch.
   */
  followAutosaveSetting(): void {
    if (!this.#isServerStorage) {
      return;
    }
    const autosaveSeconds = this.#session.autosaveSeconds;
    if (autosaveSeconds === this.#followedAutosaveSeconds) {
      return;
    }
    this.#followedAutosaveSeconds = autosaveSeconds;
    if (autosaveSeconds === null) {
      this.#autosaveTimer.cancel();
      return;
    }
    this.#autosaveTimer.setLongestWaitMilliseconds(
      autosaveSeconds * this.#autosaveSecondMilliseconds,
    );
    if (this.canAutosave && this.hasUnsavedChanges) {
      this.#autosaveTimer.noteChange();
    }
  }

  /**
   * Whether autosave may run now (PG-17.2, PG-17.4, SV-06.10): it is on, the diagram is editable,
   * has been saved somewhere (a diagram from a link by its first Save), is open, and no file changed or revision conflict question is waiting.
   */
  get canAutosave(): boolean {
    return (
      this.#isAutosaveOn() &&
      !this.#session.isReadOnly &&
      this.savePlace !== null &&
      !(this.#isLinkDraft && this.savedAt === null) &&
      this.fileChangedQuestion === null &&
      this.conflictQuestion === null &&
      this.status === "ready"
    );
  }

  /** Drops a waiting autosave: when Autosave is turned off, and when the editor closes. */
  stopAutosave(): void {
    this.#autosaveTimer.cancel();
  }

  /** The autosave timer's save: writes the diagram's changes without asking anything (PG-17.3). */
  async #autosave(): Promise<void> {
    if (!this.canAutosave || !this.hasUnsavedChanges) {
      return;
    }
    await this.#write({ isAutosave: true });
  }

  /**
   * Server mode, when the tab is being hidden (SV-06.9): autosaves at once when it may run and
   * there are unsaved changes, since a hidden tab may be closed or frozen before the timer fires.
   * Static mode leaves this to the timer, as before. Never two saves at once (the timer's rule).
   */
  saveWhenHidden(): Promise<void> {
    if (!this.#isServerStorage || !this.canAutosave || !this.hasUnsavedChanges) {
      return Promise.resolve();
    }
    return this.#autosaveTimer.saveNow();
  }

  /** Writes a waiting draft now, for example when the page is being hidden. */
  flushDraft(): Promise<void> {
    return this.#draftWriter.flush();
  }

  /** Call when the core crashed, before it restarts: remembers whether changes were unsaved. */
  noteCrash(): void {
    this.#wasDirtyAtCrash ||= this.#session.isDirty;
  }

  /**
   * After the core restarted (CR-02.4): opens this visit's recovery draft when one was written
   * after the last open or save, otherwise the bytes last opened or saved. A draft's changes stay
   * unsaved; otherwise the unsaved state stays as it was. Changes in the last second before the
   * crash, not yet in a draft, are lost.
   */
  async reopenAfterCrash(): Promise<void> {
    this.#draftWriter.cancel();
    const diagramId = this.#lastKnownDiagramId;
    const knownBytes = this.#lastKnownBytes;
    const hadUnwrittenChanges = this.#hasUnwrittenChanges || this.#wasDirtyAtCrash;
    const writtenAt = this.#draftWriter.lastWrittenAt;
    let draft: RecoveryDraft | null = null;
    if (diagramId && writtenAt && writtenAt > this.#lastKnownAt) {
      draft = await this.#recoveryDrafts.read(diagramId).catch(() => null);
    }
    await this.#open(async () => {
      if (draft) {
        await this.#openBytes(draft.bytes);
        this.#hasUnwrittenChanges = true;
        return;
      }
      if (!knownBytes) {
        throw new Error(messages.coreCrash.nothingToReopen);
      }
      await this.#openBytes(knownBytes);
      this.#hasUnwrittenChanges = hadUnwrittenChanges;
    });
    if (this.status === "ready") {
      this.#wasDirtyAtCrash = false;
    }
  }

  /** The core crashed too often to restart again: the editor shows its failure screen. */
  reportCoreStopped(): void {
    this.status = "failed";
    this.loadProblem = messages.coreCrash.stoppedTooOften;
  }

  /**
   * The open diagram's bytes with its unsaved changes, which stay unsaved (VH-05.4). A newer app's
   * file is read-only and cannot be serialized, so its bytes are the ones that were opened.
   * `waitsForCode: false` does not wait for what is still being typed in the code.
   */
  async readOpenDocument({ waitsForCode = true } = {}): Promise<ArrayBuffer> {
    return this.#session.isReadOnly && this.#lastKnownBytes
      ? this.#lastKnownBytes
      : this.#session.serialize({ markSaved: false, waitsForCode });
  }

  /**
   * Before the open diagram is moved to an account, or its page is left for signing in (PG-03): the
   * recovery draft holds what is not saved, also of a diagram never saved here. Fails when the
   * browser does not store it.
   */
  async keepUnsavedChanges(): Promise<void> {
    await this.stopWriting();
    const diagramId = this.#session.documentId;
    if (!diagramId || (!this.hasUnsavedChanges && this.savedAt !== null)) {
      return;
    }
    const bytes = await this.readOpenDocument();
    await this.#recoveryDrafts.write({ diagramId, bytes, writtenAt: this.#now() });
  }

  /**
   * Drops the autosave and the draft that wait, and resolves once nothing is being written, so
   * nothing of the diagram is stored after it is removed (PG-03.2).
   */
  async stopWriting(): Promise<void> {
    await this.#session.whenEditsSettle();
    this.#autosaveTimer.cancel();
    this.#draftWriter.cancel();
    await this.#draftWriter.flush();
    await this.waitForSaves();
  }

  /** After `stopWriting`, when the diagram stays: its unsaved changes are kept as before. */
  resumeWriting(): void {
    if (this.hasUnsavedChanges) {
      this.noteChange();
    }
  }

  /** Opens the recovered changes; they stay unsaved until Save. */
  async restoreRecoveryDraft(): Promise<void> {
    const draft = this.recoveryDraft;
    if (!draft) {
      return;
    }
    await this.#open(async () => {
      await this.#openBytes(draft.bytes);
      this.#hasUnwrittenChanges = true;
    });
    this.recoveryDraft = null;
  }

  /**
   * Throws the recovered changes away. The offer hides once the draft is removed, so a reload
   * right after Discard does not offer it again.
   */
  async discardRecoveryDraft(): Promise<void> {
    const draft = this.recoveryDraft;
    if (draft) {
      await this.#recoveryDrafts.remove(draft.diagramId).catch(() => undefined);
    }
    this.recoveryDraft = null;
  }

  /**
   * Save (PG-08.1, PG-09.6, PG-11.3): writes the diagram to browser storage, and to its linked
   * file when it has one, or downloads it again while Download is its save place (D4). A diagram
   * never saved writes nothing and reports `never_saved`, so the editor opens Save as. A file
   * problem never stops the browser save: it is reported in the result, the changes stay unsaved
   * and the recovery draft stays (PG-09.9). A linked file changed on disk stops the save before
   * anything is written and asks first (PG-09.7), unless `isOverwriteAllowed` says the user chose
   * Overwrite. While a revision conflict waits for its answer (SV-06.10), Save writes nothing and
   * shows the question again. In server mode (DM-03.1) Save always writes to the server, and sends
   * nothing when there are no unsaved changes.
   */
  async save(options: { isOverwriteAllowed?: boolean } = {}): Promise<SaveResult> {
    if (this.#session.isReadOnly) {
      return { ok: false, reason: "read_only" };
    }
    if (this.savePlace === null) {
      return { ok: false, reason: "never_saved" };
    }
    if (this.conflictQuestion !== null) {
      this.isConflictDialogOpen = true;
      return { ok: false, reason: "storage", problem: "conflict" };
    }
    if (this.#hasNothingToSaveOnServer) {
      return { ok: true, fileProblem: null };
    }
    return this.#write(options);
  }

  /**
   * Server mode (DM-03.7): one save at a time. Save, autosave and saving before leaving wait for
   * the save that runs, so the next one sends the revision the server answered and never gets a
   * 409 from this tab. Static mode writes at once, as before.
   */
  async #write(options: {
    isOverwriteAllowed?: boolean;
    isAutosave?: boolean;
  }): Promise<SaveResult> {
    if (!this.#isServerStorage) {
      const write = this.#writeNow(options);
      this.#saveQueue = Promise.allSettled([this.#saveQueue, write]).then(() => undefined);
      return write;
    }
    // The status reads "Saving..." from the click, also while this save waits its turn (DM-03.2).
    this.#unfinishedServerSaveCount += 1;
    this.isSaving = true;
    const previousSave = this.#saveQueue;
    let releaseQueue!: () => void;
    this.#saveQueue = new Promise<void>((resolve) => {
      releaseQueue = resolve;
    });
    try {
      await previousSave;
      // Checked again after waiting, as save() checks before: the save before may have sent
      // every change, or answered with a conflict.
      if (this.conflictQuestion !== null) {
        return { ok: false, reason: "storage", problem: "conflict" };
      }
      if (this.#hasNothingToSaveOnServer) {
        return { ok: true, fileProblem: null };
      }
      if (options.isAutosave && !this.canAutosave) {
        return { ok: true, fileProblem: null };
      }
      return await this.#writeNow(options);
    } finally {
      this.#unfinishedServerSaveCount -= 1;
      if (this.#unfinishedServerSaveCount === 0) {
        this.isSaving = false;
      }
      releaseQueue();
    }
  }

  /** Resolves once every save started so far has answered (DM-03.6, DM-03.7, VH-01.2). */
  waitForSaves(): Promise<void> {
    return this.#saveQueue;
  }

  /**
   * Before a version is tagged (VH-01.2): waits for the save that runs and for edits on their way
   * to the core, then saves as Save does when anything is unsaved, or nothing is saved yet.
   */
  async saveForVersion(): Promise<SaveResult> {
    await this.#session.whenEditsSettle();
    await this.waitForSaves();
    const isSaved = this.savedAt !== null && !this.hasUnsavedChanges;
    if (isSaved && this.conflictQuestion === null && !this.#session.isReadOnly) {
      return { ok: true, fileProblem: null };
    }
    return this.save();
  }

  /**
   * Server mode: tagging answered 409, so the diagram was saved elsewhere. It asks the same
   * question as a save that found it (SV-06.10).
   */
  reportVersionConflict(error: unknown): void {
    this.#keepStorageProblem(error);
  }

  /**
   * Server mode with autosave on (DM-03.6): leaving the editor inside the app saves first. Leaving
   * does not ask when this is true and the editor is not saving.
   */
  get savesBeforeLeaving(): boolean {
    return this.#isServerStorage && this.canAutosave;
  }

  /**
   * Server mode with autosave on (DM-03.6): saves what is unsaved before the editor is left, after
   * the save that runs. True when nothing unsaved is left, false when the save failed or a
   * conflict question waits, so the editor asks Save, Don't save or Cancel.
   */
  async saveBeforeLeaving(): Promise<boolean> {
    this.#autosaveTimer.cancel();
    await this.waitForSaves();
    if (this.hasUnsavedChanges) {
      await this.#write({ isAutosave: true });
    }
    return !this.hasUnsavedChanges;
  }

  /**
   * Writes the diagram to its save place; Save, Save as and autosave share it. An autosave never
   * asks for permission (PG-17.3), never asks about a file changed on disk and never downloads
   * (D4): the file it cannot write then waits for Save, while browser storage is still written.
   */
  async #writeNow(options: {
    isOverwriteAllowed?: boolean;
    isAutosave?: boolean;
  }): Promise<SaveResult> {
    const link = this.link;
    const isAutosave = options.isAutosave === true;
    // PG-09.9: the browser shows its permission prompt only during the click, so Save asks first;
    // autosave runs outside a click and only checks (PG-17.3).
    let mayWriteFile = false;
    if (link) {
      mayWriteFile = isAutosave ? await hasWritePermission(link) : await askWritePermission(link);
    }
    if (isAutosave) {
      this.isWaitingForFilePermission = link !== null && !mayWriteFile;
    }
    // Autosave that finds the linked file changed on disk writes only browser storage (PG-17.4).
    let changedStamp: FileStamp | null = null;
    if (link && mayWriteFile && !options.isOverwriteAllowed) {
      // A missing file goes on to the write, which reports it as file_missing.
      changedStamp = await this.#changedStampOf(link);
      if (changedStamp !== null && !isAutosave) {
        const fileName = this.#linkedPathOf(link);
        this.#toldFileStamp = changedStamp;
        this.fileChangedQuestion = { fileName };
        // Nothing was serialized or written: the recovery draft keeps the work.
        this.#hasUnwrittenChanges = true;
        return { ok: false, reason: "file_changed", fileName };
      }
    }
    const isFileChangedOnDisk = changedStamp !== null;
    this.isSaving = true;
    try {
      const bytes = await this.#session.serialize();
      const summary = await this.#summary(this.#now());
      try {
        await this.#storage.save(summary.id, bytes, summary);
      } catch (error) {
        this.#hasUnwrittenChanges = true;
        const problem = this.#keepStorageProblem(error);
        if (!link && this.downloadFileName !== null && !isAutosave) {
          this.#files.download(bytes, this.downloadFileName);
          return {
            ok: false,
            reason: "storage",
            problem,
            downloadedAs: this.downloadFileName,
          };
        }
        return { ok: false, reason: "storage", problem };
      }
      this.#clearStorageProblem();
      this.savedAt = summary.savedAt;
      if (this.#isServerStorage) {
        this.#tellServerSaved(summary.id);
      }
      // PG-08.8: the first browser save of the page asks the browser to keep the app's storage.
      void this.#persistence?.askOnce();
      let fileProblem: LinkedFileProblem | null = null;
      // Autosave leaves a file changed on disk as it is, so the changes are not in it yet.
      if (link && !isFileChangedOnDisk) {
        fileProblem = mayWriteFile ? await this.#writeLinkedFile(link, bytes) : "permission_denied";
      } else if (!link && this.downloadFileName !== null && !isAutosave) {
        this.#files.download(bytes, this.downloadFileName);
      }
      this.#hasUnwrittenChanges = fileProblem !== null || isFileChangedOnDisk;
      this.#rememberBytes(bytes, summary.id);
      if (link && changedStamp !== null) {
        this.#tellFileChanged(link, changedStamp, "autosave");
      }
      if (fileProblem === null && !isFileChangedOnDisk) {
        // Every change is in browser storage and the file: the draft is no longer needed.
        this.#draftWriter.cancel();
        this.recoveryDraft = null;
        await this.#recoveryDrafts.remove(summary.id).catch(() => undefined);
      }
      return { ok: true, fileProblem };
    } finally {
      // Server mode: a save waiting its turn keeps the status at "Saving..." (DM-03.7).
      this.isSaving = this.#unfinishedServerSaveCount > 1;
    }
  }

  /** Runs `afterServerSave`; anything it throws is dropped, so the save stays saved (DM-01.6). */
  #tellServerSaved(diagramId: string): void {
    try {
      this.#afterServerSave?.(diagramId);
    } catch {
      // The thumbnail is extra: a failure never reaches the save status.
    }
  }

  /**
   * Keeps why a save failed. In server mode (SV-06.10, SV-06.11) a revision conflict asks Reload or
   * Save as a copy and pauses autosave; any other failure keeps the server's message and, while
   * autosave may run, tries again after the timer's longest wait even when nothing else changes.
   * Returns the problem.
   */
  #keepStorageProblem(error: unknown): StorageProblem {
    const problem = storageProblemOf(error);
    this.storageProblem = problem;
    this.#storageProblemMessage =
      this.#isServerStorage &&
      (problem === "failed" || problem === "exists") &&
      error instanceof Error &&
      error.message
        ? error.message
        : null;
    if (!this.#isServerStorage) {
      return problem;
    }
    if (problem === "conflict") {
      const storedRevision = error instanceof StorageError ? error.storedRevision : null;
      this.conflictQuestion = { storedRevision };
      this.isConflictDialogOpen = true;
      this.#autosaveTimer.cancel();
    } else if (this.canAutosave) {
      this.followAutosaveSetting();
      this.#autosaveTimer.retryLater();
    }
    return problem;
  }

  #clearStorageProblem(): void {
    this.storageProblem = null;
    this.#storageProblemMessage = null;
  }

  /** Closes the conflict dialog without an answer: the question waits (SV-06.10). */
  closeConflictDialog(): void {
    this.isConflictDialogOpen = false;
  }

  /**
   * Reload in the conflict question (SV-06.10): opens the version the server holds, with its
   * revision, and drops this tab's changes and their recovery draft once it opened. A reload that
   * fails shows the editor's failure screen and keeps the draft, so the changes are offered when
   * the diagram opens again.
   */
  async reloadStoredVersion(): Promise<void> {
    const diagramId = this.#session.documentId;
    this.conflictQuestion = null;
    this.isConflictDialogOpen = false;
    this.#autosaveTimer.cancel();
    this.#draftWriter.cancel();
    if (!diagramId) {
      return;
    }
    await this.#open(async () => {
      await this.#openBytes(await this.#storage.load(diagramId));
      const summary = await this.#savedSummaryOf(diagramId);
      this.savedAt = summary?.savedAt ?? null;
    });
    if (this.status !== "ready") {
      return;
    }
    this.#clearStorageProblem();
    this.recoveryDraft = null;
    await this.#recoveryDrafts.remove(diagramId).catch(() => undefined);
  }

  /**
   * Save as a copy in the conflict question (SV-06.10), once the copy is saved: this tab's changes
   * live on in the copy, so the question, autosave and the recovery draft of this diagram are
   * dropped, and the editor opens the copy without asking about leaving unsaved changes. The saved
   * diagram keeps the other tab's version.
   */
  async dropChangesKeptInCopy(): Promise<void> {
    const diagramId = this.#session.documentId;
    this.conflictQuestion = null;
    this.isConflictDialogOpen = false;
    this.#autosaveTimer.cancel();
    this.#draftWriter.cancel();
    this.#clearStorageProblem();
    this.recoveryDraft = null;
    if (diagramId) {
      await this.#recoveryDrafts.remove(diagramId).catch(() => undefined);
    }
  }

  /** Overwrite in the file changed question (PG-09.7): saves without checking the file again. */
  async overwriteChangedFile(): Promise<SaveResult> {
    this.fileChangedQuestion = null;
    return this.save({ isOverwriteAllowed: true });
  }

  /**
   * Open the file's version in the file changed question (PG-09.7): shows the diagram from the
   * file and keeps it in browser storage too, so the file and the browser hold the same version
   * and nothing is unsaved, as on the design preview.
   */
  async openFileVersion(): Promise<void> {
    this.fileChangedQuestion = null;
    const link = this.link;
    if (!link) {
      return;
    }
    const fileVersion: { bytes: ArrayBuffer | null; stamp: FileStamp | null } = {
      bytes: null,
      stamp: null,
    };
    await this.#open(async () => {
      const { bytes, stamp } = await readLinkedFile(link.fileHandle);
      await this.#openBytes(bytes);
      fileVersion.bytes = bytes;
      fileVersion.stamp = stamp;
    });
    const { bytes, stamp } = fileVersion;
    if (bytes === null || stamp === null || this.status !== "ready") {
      return;
    }
    this.link = { ...link, stamp };
    await this.#fileLinks.updateStamp(link.diagramId, stamp).catch(() => undefined);
    const summary = await this.#summary(this.#now());
    try {
      await this.#storage.save(summary.id, bytes, summary);
    } catch (error) {
      // Browser storage still holds the older version: the next Save writes it.
      this.#hasUnwrittenChanges = true;
      this.#keepStorageProblem(error);
      return;
    }
    this.#clearStorageProblem();
    this.savedAt = summary.savedAt;
    this.#draftWriter.cancel();
    this.recoveryDraft = null;
    await this.#recoveryDrafts.remove(summary.id).catch(() => undefined);
  }

  /**
   * After the diagram was opened from the list, which shows this browser's copy: tells when the
   * linked file changed on disk since the app last read or wrote it. It never asks for permission,
   * so without it nothing is said.
   */
  async tellWhenFileChanged(): Promise<void> {
    const link = this.link;
    if (!link || this.status !== "ready" || this.#session.isReadOnly) {
      return;
    }
    if (!(await hasReadPermission(link))) {
      return;
    }
    const changedStamp = await this.#changedStampOf(link);
    // The diagram may have been saved or unlinked meanwhile.
    if (changedStamp !== null && this.link === link) {
      this.#tellFileChanged(link, changedStamp, "opening");
    }
  }

  /** The notice's Decide: asks what Save asks (PG-09.7), when the file still differs. */
  async askAboutChangedFile(): Promise<void> {
    const link = this.link;
    if (link && (await this.#changedStampOf(link)) !== null) {
      this.fileChangedQuestion = { fileName: this.#linkedPathOf(link) };
    }
  }

  /**
   * Whether this browser may hold changes that are not in the linked file, so that opening the
   * file's version would drop them: unsaved ones, a draft that waits, or a save in the browser
   * after the file was last read or written.
   */
  get hasChangesMissingFromFile(): boolean {
    const stamp = this.link?.stamp ?? null;
    return (
      this.hasUnsavedChanges ||
      this.recoveryDraft !== null ||
      stamp === null ||
      (this.savedAt !== null && Date.parse(this.savedAt) > stamp.lastModified)
    );
  }

  /** The linked file's stamp on disk when it changed since the app last read or wrote it. */
  async #changedStampOf(link: FileLink): Promise<FileStamp | null> {
    if (!link.stamp) {
      return null;
    }
    const currentStamp = await readFileStamp(link.fileHandle).catch(() => null);
    return currentStamp !== null && !isSameStamp(currentStamp, link.stamp) ? currentStamp : null;
  }

  #tellFileChanged(
    link: FileLink,
    changedStamp: FileStamp,
    foundBy: FileChangedNotice["foundBy"],
  ): void {
    if (this.#toldFileStamp !== null && isSameStamp(this.#toldFileStamp, changedStamp)) {
      return;
    }
    this.#toldFileStamp = changedStamp;
    this.#onFileChanged?.({ foundBy, fileName: this.#linkedPathOf(link) });
  }

  #linkedPathOf(link: FileLink): string {
    return linkedFilePath({
      folderName: link.folderHandle?.name ?? null,
      fileName: link.fileName,
    });
  }

  /** Cancel in the file changed question (PG-09.7): nothing is written. */
  cancelFileChanged(): void {
    this.fileChangedQuestion = null;
  }

  /**
   * File > Unlink file (PG-09.8): Save stops writing to the file, which stays on disk. Returns the
   * linked path for the message, or null when the diagram had no link.
   */
  async unlinkFile(): Promise<string | null> {
    const link = this.link;
    const linkedFile = this.linkedFile;
    if (!link || !linkedFile) {
      return null;
    }
    this.link = null;
    await this.#fileLinks.remove(link.diagramId).catch(() => undefined);
    return linkedFilePath(linkedFile);
  }

  /**
   * Save as (PG-11.1, PG-11.2, D4, D9): the chosen place becomes the diagram's save place. This
   * device asks for a folder first (the dialog's Save click is the gesture the browser needs), then
   * asks Replace when the name is already there; Browser drops the link; Download drops the link
   * and downloads the file now and on every Save. "cancelled" leaves everything as it was.
   */
  async saveAs(choice: SaveAsChoice): Promise<SaveAsOutcome> {
    if (this.#session.isReadOnly) {
      return { outcome: "saved", result: { ok: false, reason: "read_only" } };
    }
    if (choice.place === "device") {
      const folder = await this.#files.chooseFolder();
      if (folder === null) {
        return { outcome: "cancelled" };
      }
      const fileName = diagramFileName(choice.fileName);
      if (await hasFileNamed(folder, fileName)) {
        this.#choiceToReplace = { folder, fileName };
        this.replaceQuestion = { fileName, folderName: folder.name };
        return { outcome: "asking" };
      }
      return this.#linkToFolder(folder, fileName);
    }
    await this.#dropLink();
    this.downloadFileName = choice.place === "download" ? diagramFileName(choice.fileName) : null;
    return { outcome: "saved", result: await this.#write({}) };
  }

  /** Replace in the question (D9): the kept Save as choice writes over the file in the folder. */
  async replaceFile(): Promise<SaveAsOutcome> {
    const waiting = this.#choiceToReplace;
    this.#choiceToReplace = null;
    this.replaceQuestion = null;
    if (waiting === null) {
      return { outcome: "cancelled" };
    }
    return this.#linkToFolder(waiting.folder, waiting.fileName);
  }

  /** Cancel in the Replace question: nothing changes and Save as stays open. */
  cancelReplace(): void {
    this.#choiceToReplace = null;
    this.replaceQuestion = null;
  }

  /** Links the diagram to the named file in the folder and saves it there (D9). */
  async #linkToFolder(folder: FileSystemDirectoryHandle, fileName: string): Promise<SaveAsOutcome> {
    const fileHandle = await folder.getFileHandle(fileName, { create: true });
    await this.#keepLink({
      diagramId: this.#session.documentId ?? "",
      fileHandle,
      folderHandle: folder,
      fileName,
      stamp: null,
    });
    this.downloadFileName = null;
    // The file is new or the user chose Replace, so nothing on disk is checked first.
    return { outcome: "saved", result: await this.#write({ isOverwriteAllowed: true }) };
  }

  /** Save stops writing the linked file (Save as > Browser or Download); the file stays on disk. */
  async #dropLink(): Promise<void> {
    const link = this.link;
    if (!link) {
      return;
    }
    this.link = null;
    await this.#fileLinks.remove(link.diagramId).catch(() => undefined);
  }

  /** Renames the diagram through the core, as one undo step; the change is unsaved until Save. */
  async rename(diagramName: string): Promise<void> {
    const trimmedName = diagramName.trim();
    if (trimmedName === "" || trimmedName === this.diagramName) {
      return;
    }
    await this.#session.apply("Rename diagram", [
      { op: "diagram.update", set: { name: trimmedName } },
    ]);
  }

  /**
   * The Diagram settings dialog's values (DM-05.1): the name, description and every setting, read
   * from the document as it is now (unsaved changes too) without marking it saved.
   */
  async readSettingsValues(): Promise<DiagramSettingsValues> {
    const bytes = await this.#session.serialize({ markSaved: false });
    const read = readDiagramFile(bytes);
    if (!read.ok) {
      throw new Error(read.problem.message);
    }
    return settingsValuesOf(read.diagram, (columnType) => typeText(columnType));
  }

  /**
   * Applies the Diagram settings dialog as one undo step (DM-05.2): only the fields that changed
   * between the values it opened with and the chosen ones, autosave only on the server (DM-05.6).
   * Does nothing when none changed. Autosave follows the new setting at once.
   */
  async applySettings(before: DiagramSettingsValues, after: DiagramSettingsValues): Promise<void> {
    const catalog =
      after.defaultColumnType.trim() === before.defaultColumnType.trim()
        ? null
        : await this.#session
            .typeCatalog(this.#session.dialect as Dialect)
            .catch((): TypeCatalog | null => null);
    const changes = settingsChangesOf(
      before,
      after,
      (columnTypeText) => parseTypeText(columnTypeText, catalog),
      this.#isServerStorage,
    );
    const operations = settingsOperationsOf(changes);
    if (operations.length === 0) {
      return;
    }
    await this.#session.apply(messages.diagramSettings.settingsLabel, operations);
    this.followAutosaveSetting();
  }

  /** Writes the linked file and keeps its new stamp; the problem when it was not written. */
  async #writeLinkedFile(link: FileLink, bytes: ArrayBuffer): Promise<LinkedFileProblem | null> {
    try {
      const stamp = await writeLinkedFile(link.fileHandle, bytes);
      this.link = { ...link, stamp };
      this.isWaitingForFilePermission = false;
      await this.#fileLinks.updateStamp(link.diagramId, stamp).catch(() => undefined);
      return null;
    } catch (error) {
      return linkedFileProblemOf(error);
    }
  }

  /** Links the diagram to the file and keeps the link in browser storage (PG-09.5). */
  async #keepLink(link: FileLink): Promise<void> {
    this.link = link;
    this.#toldFileStamp = null;
    // Blocked storage keeps the link for this visit only.
    await this.#fileLinks.write(link).catch(() => undefined);
  }

  async #open(load: () => Promise<void>): Promise<void> {
    this.status = "loading";
    this.loadProblem = null;
    try {
      await load();
      this.status = "ready";
    } catch (error) {
      if (error instanceof StorageError && error.problem === "not_found") {
        this.status = "not_found";
        return;
      }
      this.status = "failed";
      // Core refusals (CoreRequestError) and storage errors both carry a sentence for the user.
      this.loadProblem = error instanceof Error ? error.message : String(error);
    }
  }

  async #openBytes(bytes: ArrayBuffer, diagramName?: string): Promise<void> {
    await this.#session.open(bytes, undefined, diagramName);
    this.#hasUnwrittenChanges = false;
    // An imported file becomes a new diagram with a new id: keep the diagram, not the file's text.
    const knownBytes =
      diagramName === undefined ? bytes : await this.#session.serialize({ markSaved: false });
    this.#rememberBytes(knownBytes, this.#session.documentId);
  }

  #rememberBytes(bytes: ArrayBuffer, diagramId: string | null): void {
    this.#lastKnownBytes = bytes;
    this.#lastKnownAt = this.#now();
    this.#lastKnownDiagramId = diagramId;
  }

  /** The list summary of the open diagram, from the core (`diagram.summary`). */
  async #summary(savedAt: string): Promise<DiagramSummary> {
    const summary = await this.#session.summary();
    return {
      id: summary.document_id,
      name: summary.name,
      dialect: summary.dialect,
      tableCount: summary.tables,
      savedAt,
      // Only while Download is the save place, so other summaries keep their shape.
      ...(this.downloadFileName !== null ? { downloadFileName: this.downloadFileName } : {}),
    };
  }

  /** A draft newer than the saved diagram (or of a diagram never saved here) is offered. */
  async #findRecoveryDraft(diagramId: string): Promise<void> {
    if (this.status !== "ready" && this.status !== "not_found") {
      return;
    }
    let draft: RecoveryDraft | null;
    try {
      draft = await this.#recoveryDrafts.read(diagramId);
    } catch {
      return;
    }
    if (draft && (this.savedAt === null || draft.writtenAt > this.savedAt)) {
      this.recoveryDraft = draft;
    }
  }

  /** The diagram's summary in this browser; null when it was never saved here. */
  async #savedSummaryOf(diagramId: string): Promise<DiagramSummary | null> {
    try {
      const summaries = await this.#storage.list();
      return summaries.find((summary) => summary.id === diagramId) ?? null;
    } catch {
      // Blocked storage: the diagram still opens; Save says what is wrong.
      return null;
    }
  }
}

const contextKey = Symbol("diagram-storage-controller");

export function provideDiagramStorageController(
  controller: DiagramStorageController,
): DiagramStorageController {
  return setContext(contextKey, controller);
}

/** The controller of the open diagram; undefined in the sample diagram's design preview. */
export function useDiagramStorageController(): DiagramStorageController | undefined {
  return getContext<DiagramStorageController | undefined>(contextKey);
}
