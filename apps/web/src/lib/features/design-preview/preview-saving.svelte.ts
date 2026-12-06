// The design preview's pretend saving (D3 of the saving plan): Save, Save as and the save status
// behave as they will on the real editor, so the owner can try every state on /d/online-shop,
// but nothing is written anywhere. Part 7 puts the same dialog and status on the real editor.
// Autosave and Unlink file (PG-17, PG-09.8) are simulated too; parts 6 and 9 build them for real.
// A linked file changed on disk (PG-09.7) is pretended with `?show=file-changed`; part 6 checks it.
import {
  diagramFileName,
  savePlacesFor,
  type SavePlace,
  type SaveStatus,
} from "#lib/features/diagrams/save-places.ts";
import { currentTimeIso, timeIsoBefore } from "#lib/features/diagrams/saved-time.ts";

const twoMinutes = 2 * 60 * 1000;

export class PreviewSaving {
  /** Null until the first Save as; the sample starts saved in the browser 2 minutes ago. */
  place = $state<SavePlace | null>("browser");
  fileName = $state<string | null>(null);
  savedAt = $state<string | null>(null);
  hasUnsavedChanges = $state(false);
  isSaving = $state(false);
  /** The place Save as used last, selected next time (PG-11.2). */
  lastPlace = $state<SavePlace | null>(null);
  isSaveAsOpen = $state(false);
  /** Autosave (PG-17.2): on by default; the preview does not remember it. */
  isAutosaveOn = $state(true);
  /** The pretend linked file was changed outside the app; Save asks first (PG-09.7). */
  isFileChangedOnDisk = $state(false);
  isFileChangedOpen = $state(false);
  readonly places: SavePlace[];

  readonly #now: () => string;
  readonly #saveDelayMilliseconds: number;
  readonly #autosaveDelayMilliseconds: number;
  #autosaveTimer: ReturnType<typeof setTimeout> | null = null;

  constructor(options: {
    canWriteFiles: boolean;
    /** The current time as ISO 8601. */
    now?: () => string;
    saveDelayMilliseconds?: number;
    /** How long after the last change autosave saves (PG-17.1). */
    autosaveDelayMilliseconds?: number;
    /** Pretends the linked file changed on disk, so its Save asks first (PG-09.7). */
    isFileChangedOnDisk?: boolean;
  }) {
    this.places = savePlacesFor(options.canWriteFiles);
    this.#now = options.now ?? currentTimeIso;
    this.#saveDelayMilliseconds = options.saveDelayMilliseconds ?? 400;
    this.#autosaveDelayMilliseconds = options.autosaveDelayMilliseconds ?? 1000;
    this.isFileChangedOnDisk = options.isFileChangedOnDisk ?? false;
    this.savedAt = timeIsoBefore(this.#now(), twoMinutes);
  }

  status: SaveStatus = $derived.by((): SaveStatus => {
    if (this.place === null) {
      return { kind: "never_saved" };
    }
    if (this.isSaving) {
      return { kind: "saving", place: this.place, fileName: this.fileName };
    }
    if (this.hasUnsavedChanges || this.savedAt === null) {
      return { kind: "unsaved", place: this.place, fileName: this.fileName };
    }
    return { kind: "saved", place: this.place, fileName: this.fileName, savedAt: this.savedAt };
  });

  /** A diagram saved to a file on this device that Save writes too (PG-09.5). */
  isLinked = $derived(this.place === "device" && this.fileName !== null);

  /** An edit: unsaved changes, and with autosave on a save a moment after the last edit. */
  noteChange(): void {
    this.hasUnsavedChanges = true;
    if (!this.isAutosaveOn || this.place === null) {
      return;
    }
    this.#clearAutosaveTimer();
    this.#autosaveTimer = setTimeout(() => {
      this.#autosaveTimer = null;
      // Autosave never overwrites a file changed on disk (PG-17.4); Save asks instead.
      const isBlockedByChangedFile = this.isLinked && this.isFileChangedOnDisk;
      if (
        this.isAutosaveOn &&
        this.hasUnsavedChanges &&
        !this.isSaving &&
        this.place !== null &&
        !isBlockedByChangedFile
      ) {
        void this.#pretendWrite();
      }
    }, this.#autosaveDelayMilliseconds);
  }

  /** File > Autosave: turning it off leaves the changes for Save (PG-17.2). */
  toggleAutosave(): void {
    this.isAutosaveOn = !this.isAutosaveOn;
    if (!this.isAutosaveOn) {
      this.#clearAutosaveTimer();
    }
  }

  /**
   * File > Unlink file (PG-09.8): Save stops writing the file and keeps the diagram in this
   * browser. Returns the file's name, or null when the diagram was not linked.
   */
  unlinkFile(): string | null {
    if (!this.isLinked) {
      return null;
    }
    const fileName = this.fileName;
    this.place = "browser";
    this.fileName = null;
    return fileName;
  }

  #clearAutosaveTimer(): void {
    if (this.#autosaveTimer !== null) {
      clearTimeout(this.#autosaveTimer);
      this.#autosaveTimer = null;
    }
  }

  /** The status click and Save: saves to the place, or opens Save as when never saved. */
  async save(): Promise<SavePlace | null> {
    const place = this.place;
    if (place === null) {
      this.openSaveAs();
      return null;
    }
    if (this.isLinked && this.isFileChangedOnDisk) {
      this.isFileChangedOpen = true;
      return null;
    }
    await this.#pretendWrite();
    return place;
  }

  /** Overwrite in the changed file question: the file takes this version. */
  async overwriteChangedFile(): Promise<void> {
    this.isFileChangedOpen = false;
    this.isFileChangedOnDisk = false;
    await this.#pretendWrite();
  }

  /** Open the file's version: the changes here are dropped for the file's (pretend) content. */
  openFileVersion(): void {
    this.isFileChangedOpen = false;
    this.isFileChangedOnDisk = false;
    this.hasUnsavedChanges = false;
    this.savedAt = this.#now();
  }

  cancelFileChanged(): void {
    this.isFileChangedOpen = false;
  }

  openSaveAs(): void {
    this.isSaveAsOpen = true;
  }

  /** Save in the dialog: place and file name become the diagram's (PG-11.2). */
  async saveAs(choice: { place: SavePlace; fileName: string }): Promise<void> {
    this.place = choice.place;
    this.fileName = choice.place === "browser" ? null : diagramFileName(choice.fileName);
    this.lastPlace = choice.place;
    this.isSaveAsOpen = false;
    await this.#pretendWrite();
  }

  async #pretendWrite(): Promise<void> {
    this.isSaving = true;
    // Long enough for "saving..." to show, as a real write would.
    await new Promise((resolve) => setTimeout(resolve, this.#saveDelayMilliseconds));
    this.savedAt = this.#now();
    this.hasUnsavedChanges = false;
    this.isSaving = false;
  }
}
