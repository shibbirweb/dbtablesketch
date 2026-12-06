// The design preview's pretend saving (D3 of the saving plan): Save, Save as and the save status
// behave as they will on the real editor, so the owner can try every state on /d/online-shop,
// but nothing is written anywhere. Part 7 puts the same dialog and status on the real editor.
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
  readonly places: SavePlace[];

  readonly #now: () => string;
  readonly #saveDelayMilliseconds: number;

  constructor(options: {
    canWriteFiles: boolean;
    /** The current time as ISO 8601. */
    now?: () => string;
    saveDelayMilliseconds?: number;
  }) {
    this.places = savePlacesFor(options.canWriteFiles);
    this.#now = options.now ?? currentTimeIso;
    this.#saveDelayMilliseconds = options.saveDelayMilliseconds ?? 400;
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

  noteChange(): void {
    this.hasUnsavedChanges = true;
  }

  /** The status click and Save: saves to the place, or opens Save as when never saved. */
  async save(): Promise<SavePlace | null> {
    const place = this.place;
    if (place === null) {
      this.openSaveAs();
      return null;
    }
    await this.#pretendWrite();
    return place;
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
