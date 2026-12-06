// Where the open diagram comes from and where it is saved (PG-08, PG-09), on top of CoreSession:
// open from browser storage or a file, Save (serialize, then BrowserStorage), Save to file
// (serialize, then FileStorage), and recovery drafts shortly after every change (PG-08.3). CoreSession only knows the core; this controller knows storage.
import type { Operation, RelationshipStyle } from "@dbtablesketch/core-protocol";
import { getContext, setContext } from "svelte";

import { currentTimeIso } from "./saved-time.ts";

import { messages } from "#lib/i18n/en.ts";
import type { CoreSession } from "#lib/state/core-session.svelte.ts";
import type { FileStorage, OpenedFile, SavedFile } from "#lib/storage/file-storage.ts";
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

export type DiagramLoadStatus = "loading" | "ready" | "not_found" | "failed";

export type SaveResult =
  | { ok: true }
  | { ok: false; reason: "read_only" }
  | { ok: false; reason: "storage"; problem: StorageProblem };

type ControllerOptions = {
  session: CoreSession;
  storage: StorageAdapter;
  files: FileStorage;
  recoveryDrafts: RecoveryDrafts;
  /** How long after the last change a recovery draft is written. */
  draftDelayMilliseconds?: number;
  /** The current time as ISO 8601. */
  now?: () => string;
};

export class DiagramStorageController {
  readonly #session: CoreSession;
  readonly #storage: StorageAdapter;
  readonly #files: FileStorage;
  readonly #recoveryDrafts: RecoveryDrafts;
  readonly #draftWriter: DraftWriter;
  readonly #now: () => string;

  status = $state<DiagramLoadStatus>("loading");
  /** Why the diagram could not be opened, when status is `failed`. */
  loadProblem = $state<string | null>(null);
  /** When the diagram was last saved in this browser; null when it never was. */
  savedAt = $state<string | null>(null);
  /** The opened or last saved file, where the browser lets Save to file write back to it. */
  fileHandle = $state.raw<FileSystemFileHandle | null>(null);
  /** Why the last Save to browser storage failed (PG-08.5); null after a successful one. */
  storageProblem = $state<StorageProblem | null>(null);
  isSaving = $state(false);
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
  /** Whether the diagram had unsaved changes when the core crashed (the restart clears isDirty). */
  #wasDirtyAtCrash = false;

  constructor(options: ControllerOptions) {
    this.#session = options.session;
    this.#storage = options.storage;
    this.#files = options.files;
    this.#recoveryDrafts = options.recoveryDrafts;
    this.#now = options.now ?? currentTimeIso;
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

  /** Whether there are changes that are neither in browser storage nor in a file. */
  get hasUnsavedChanges(): boolean {
    return this.#session.isDirty || this.#hasUnwrittenChanges;
  }

  /** Opens a diagram saved in this browser, and finds unsaved changes from an earlier visit. */
  async openSaved(diagramId: string): Promise<void> {
    await this.#open(async () => {
      const bytes = await this.#storage.load(diagramId);
      await this.#openBytes(bytes);
      this.savedAt = await this.#savedTimeOf(diagramId);
    });
    await this.#findRecoveryDraft(diagramId);
  }

  /**
   * Opens a file from the computer; it joins the list when it is saved (D10). An SQL file becomes
   * a new diagram named after the file, and Save to file never writes the diagram back over it.
   */
  async openFile(file: OpenedFile): Promise<void> {
    const isSqlFile = file.name.toLowerCase().endsWith(".sql");
    await this.#open(async () => {
      await this.#openBytes(file.bytes, isSqlFile ? file.name.slice(0, -".sql".length) : undefined);
      this.fileHandle = isSqlFile ? null : file.handle;
      this.savedAt = await this.#savedTimeOf(this.#session.documentId ?? "");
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

  /** Save (PG-08.1): writes the diagram to browser storage. */
  async save(): Promise<SaveResult> {
    if (this.#session.isReadOnly) {
      return { ok: false, reason: "read_only" };
    }
    this.isSaving = true;
    try {
      const bytes = await this.#session.serialize();
      const summary = await this.#summary(this.#now());
      try {
        await this.#storage.save(summary.id, bytes, summary);
      } catch (error) {
        this.#hasUnwrittenChanges = true;
        this.storageProblem = storageProblemOf(error);
        return { ok: false, reason: "storage", problem: this.storageProblem };
      }
      this.#hasUnwrittenChanges = false;
      this.#rememberBytes(bytes, summary.id);
      this.storageProblem = null;
      this.savedAt = summary.savedAt;
      // The saved diagram now holds every change: the draft is no longer needed.
      this.#draftWriter.cancel();
      this.recoveryDraft = null;
      await this.#recoveryDrafts.remove(summary.id).catch(() => undefined);
      return { ok: true };
    } finally {
      this.isSaving = false;
    }
  }

  /** Save to file (PG-09.2): back to the opened file, to a picked file, or as a download. */
  async saveToFile(): Promise<SavedFile | null | { readOnly: true }> {
    if (this.#session.isReadOnly) {
      return { readOnly: true };
    }
    this.isSaving = true;
    try {
      const bytes = await this.#session.serialize();
      let saved: SavedFile | null;
      try {
        saved = await this.#files.save({
          bytes,
          diagramName: this.diagramName,
          handle: this.fileHandle,
        });
      } catch (error) {
        this.#hasUnwrittenChanges = true;
        throw error;
      }
      if (!saved) {
        this.#hasUnwrittenChanges = true;
        return null;
      }
      this.#hasUnwrittenChanges = false;
      this.#rememberBytes(bytes, this.#session.documentId);
      if (saved.method === "file") {
        this.fileHandle = saved.handle;
      }
      return saved;
    } finally {
      this.isSaving = false;
    }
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
   * Applies the Diagram settings dialog: the name and the line notation, as one undo step. Does
   * nothing when neither changed.
   */
  async updateSettings(diagramName: string, relationshipStyle: RelationshipStyle): Promise<void> {
    const trimmedName = diagramName.trim();
    const operations: Operation[] = [];
    if (trimmedName !== "" && trimmedName !== this.diagramName) {
      operations.push({ op: "diagram.update", set: { name: trimmedName } });
    }
    if (relationshipStyle !== this.relationshipStyle) {
      operations.push({ op: "settings.update", set: { relationship_style: relationshipStyle } });
    }
    if (operations.length > 0) {
      await this.#session.apply(messages.diagramSettings.settingsLabel, operations);
    }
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
    // An SQL file becomes a new diagram with a new id: keep the diagram, not the SQL.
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

  async #savedTimeOf(diagramId: string): Promise<string | null> {
    try {
      const summaries = await this.#storage.list();
      return summaries.find((summary) => summary.id === diagramId)?.savedAt ?? null;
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
