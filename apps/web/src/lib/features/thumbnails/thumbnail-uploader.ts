// The thumbnail after a server save (DM-01.6): rendered and uploaded at most once every 60
// seconds while editing goes on, and once more for the last save before the editor is left. The
// save request has always answered before `saved` is called, and nothing here ever throws or
// touches the save status: a failed render or upload is dropped, and the next save tries again.

type TimerHandle = ReturnType<typeof setTimeout>;

export type ThumbnailUploaderOptions = {
  /** The diagram as it is now as an image, or null when there is nothing to upload. */
  render: () => Promise<Blob | null>;
  /** Stores the image as the thumbnail of a saved revision (SV-06.13). */
  upload: (revision: number, image: Blob) => Promise<void>;
  /** The current time in milliseconds; replaced in tests. */
  now?: () => number;
  setTimer?: (run: () => void, delayMilliseconds: number) => TimerHandle;
  clearTimer?: (timer: TimerHandle) => void;
};

/** The shortest time between two thumbnail uploads while editing goes on. */
export const thumbnailIntervalMilliseconds = 60_000;

export class ThumbnailUploader {
  readonly #render: () => Promise<Blob | null>;
  readonly #upload: (revision: number, image: Blob) => Promise<void>;
  readonly #now: () => number;
  readonly #setTimer: (run: () => void, delayMilliseconds: number) => TimerHandle;
  readonly #clearTimer: (timer: TimerHandle) => void;
  /** When the last render and upload started, or null before the first. */
  #lastUploadStartedAt: number | null = null;
  /** The newest saved revision whose thumbnail waits for the end of the 60 seconds. */
  #waitingRevision: number | null = null;
  #timer: TimerHandle | null = null;
  /** The render that runs, so leaving can wait for it while the session is still open. */
  #rendering: Promise<unknown> | null = null;
  #isStopped = false;

  constructor(options: ThumbnailUploaderOptions) {
    this.#render = options.render;
    this.#upload = options.upload;
    this.#now = options.now ?? (() => Date.now());
    this.#setTimer =
      options.setTimer ?? ((run, delayMilliseconds) => setTimeout(run, delayMilliseconds));
    this.#clearTimer = options.clearTimer ?? ((timer) => clearTimeout(timer));
  }

  /** Whether a thumbnail waits or renders, so leaving the editor should `flush` first. */
  get hasPendingWork(): boolean {
    return this.#waitingRevision !== null || this.#rendering !== null;
  }

  /**
   * Called after each successful server save with the revision the server answered. Uploads at
   * once when nothing was uploaded in the last 60 seconds; otherwise the newest revision waits
   * for the end of them.
   */
  saved(revision: number): void {
    if (this.#isStopped) {
      return;
    }
    const lastUploadStartedAt = this.#lastUploadStartedAt;
    const elapsed = lastUploadStartedAt === null ? null : this.#now() - lastUploadStartedAt;
    if (this.#timer === null && (elapsed === null || elapsed >= thumbnailIntervalMilliseconds)) {
      void this.#renderAndUpload(revision);
      return;
    }
    this.#waitingRevision = Math.max(this.#waitingRevision ?? revision, revision);
    if (this.#timer === null) {
      this.#timer = this.#setTimer(
        () => this.#uploadWaitingRevision(),
        thumbnailIntervalMilliseconds - (elapsed ?? 0),
      );
    }
  }

  /**
   * Before leaving the editor: renders a waiting revision now, and resolves once every render has
   * finished, so the session can close. The upload itself runs on without being waited for.
   */
  async flush(): Promise<void> {
    this.#stopTimer();
    if (this.#waitingRevision !== null && !this.#isStopped) {
      const revision = this.#waitingRevision;
      this.#waitingRevision = null;
      void this.#renderAndUpload(revision);
    }
    await this.#rendering;
  }

  /** The editor closes: a waiting thumbnail is dropped and later saves upload nothing. */
  stop(): void {
    this.#isStopped = true;
    this.#stopTimer();
    this.#waitingRevision = null;
  }

  #uploadWaitingRevision(): void {
    this.#timer = null;
    const revision = this.#waitingRevision;
    if (revision === null || this.#isStopped) {
      return;
    }
    this.#waitingRevision = null;
    void this.#renderAndUpload(revision);
  }

  async #renderAndUpload(revision: number): Promise<void> {
    this.#lastUploadStartedAt = this.#now();
    // Called inside an async function, so a render that throws at once is caught as well.
    const rendering = (async () => this.#render())().catch(() => null);
    this.#rendering = rendering;
    const image = await rendering;
    if (this.#rendering === rendering) {
      this.#rendering = null;
    }
    if (!image) {
      return;
    }
    try {
      await this.#upload(revision, image);
    } catch {
      // Dropped: the next save uploads a newer thumbnail (DM-01.6).
    }
  }

  #stopTimer(): void {
    if (this.#timer !== null) {
      this.#clearTimer(this.#timer);
      this.#timer = null;
    }
  }
}
