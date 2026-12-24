// When the image of a public diagram is sent (SH-04.2): after a save, after going public and after
// New link, once the page is idle. One image is made at a time, and one that is no longer the
// newest when it is ready is not sent. Nothing here ever throws or touches the save status: a
// failed image is dropped, and the next save sends another (SH-04.5).

export type ShareImageSenderOptions = {
  /** Whether the diagram is public as far as this tab knows; a private one sends nothing. */
  isPublic: () => boolean;
  /** The saved diagram as an image with its revision; null when it turns out to be private. */
  draw: () => Promise<{ revision: number; image: Blob } | null>;
  upload: (revision: number, image: Blob) => Promise<void>;
  /** Never fails. */
  waitForIdle: () => Promise<void>;
};

export class ShareImageSender {
  readonly #options: ShareImageSenderOptions;
  /** Whether something changed since the last image was begun. */
  #isWanted = false;
  #isRunning = false;

  constructor(options: ShareImageSenderOptions) {
    this.#options = options;
  }

  /** The image on the server is missing or old: makes and sends one soon. */
  request(): void {
    this.#isWanted = true;
    if (!this.#isRunning) {
      void this.#run();
    }
  }

  async #run(): Promise<void> {
    this.#isRunning = true;
    while (this.#isWanted) {
      await this.#options.waitForIdle();
      this.#isWanted = false;
      try {
        await this.#sendOne();
      } catch {
        // Dropped: the next save sends a newer one (SH-04.5).
      }
    }
    this.#isRunning = false;
  }

  async #sendOne(): Promise<void> {
    const { isPublic, draw, upload } = this.#options;
    if (!isPublic()) {
      return;
    }
    const drawn = await draw();
    if (drawn !== null && !this.#isWanted && isPublic()) {
      await upload(drawn.revision, drawn.image);
    }
  }
}
