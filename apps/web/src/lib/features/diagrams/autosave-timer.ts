// Autosave timing (PG-17.1): a save about a second after editing stops, and at least every 20
// seconds while editing goes on (in server mode the diagram's `autosave_seconds`, DM-03.3). One
// save runs at a time; changes during it start the timing again.

type AutosaveTimerOptions = {
  /** Writes the diagram; the timer never runs two at once. */
  save: () => Promise<void>;
  /** How long after the last change the save runs. */
  quietMilliseconds?: number;
  /** The longest a change waits while changes keep coming. */
  longestWaitMilliseconds?: number;
};

export class AutosaveTimer {
  readonly #save: () => Promise<void>;
  readonly #quietMilliseconds: number;
  #longestWaitMilliseconds: number;
  #quietTimer: ReturnType<typeof setTimeout> | null = null;
  #longestWaitTimer: ReturnType<typeof setTimeout> | null = null;
  #isSaving = false;
  /** A timer fired while a save ran: save again once it ends. */
  #isRerunWaiting = false;

  constructor(options: AutosaveTimerOptions) {
    this.#save = options.save;
    this.#quietMilliseconds = options.quietMilliseconds ?? 1000;
    this.#longestWaitMilliseconds = options.longestWaitMilliseconds ?? 20_000;
  }

  /** Call after every change: restarts the quiet wait, and starts the longest wait when none runs. */
  noteChange(): void {
    if (this.#quietTimer !== null) {
      clearTimeout(this.#quietTimer);
    }
    this.#quietTimer = setTimeout(() => void this.#fire(), this.#quietMilliseconds);
    if (this.#longestWaitTimer === null) {
      this.#longestWaitTimer = setTimeout(() => void this.#fire(), this.#longestWaitMilliseconds);
    }
  }

  /**
   * Changes the longest wait (DM-05.6: the diagram's autosave interval changed). A longest wait
   * that runs starts again from now with the new length; the quiet wait is kept.
   */
  setLongestWaitMilliseconds(longestWaitMilliseconds: number): void {
    if (longestWaitMilliseconds === this.#longestWaitMilliseconds) {
      return;
    }
    this.#longestWaitMilliseconds = longestWaitMilliseconds;
    if (this.#longestWaitTimer !== null) {
      clearTimeout(this.#longestWaitTimer);
      this.#longestWaitTimer = setTimeout(() => void this.#fire(), longestWaitMilliseconds);
    }
  }

  /**
   * Saves at once, without waiting for the quiet time (the tab is being hidden, SV-06.9). A save
   * that is running finishes first, and this one runs right after it.
   */
  saveNow(): Promise<void> {
    return this.#fire();
  }

  /**
   * Tries again after the longest wait, also when nothing changes (a failed server save,
   * SV-06.11). A wait that already runs is kept, and a change still saves after the quiet time.
   */
  retryLater(): void {
    if (this.#longestWaitTimer === null) {
      this.#longestWaitTimer = setTimeout(() => void this.#fire(), this.#longestWaitMilliseconds);
    }
  }

  /** Stops a waiting save, for example when autosave is turned off. A running save finishes. */
  cancel(): void {
    this.#clearTimers();
    this.#isRerunWaiting = false;
  }

  #clearTimers(): void {
    if (this.#quietTimer !== null) {
      clearTimeout(this.#quietTimer);
      this.#quietTimer = null;
    }
    if (this.#longestWaitTimer !== null) {
      clearTimeout(this.#longestWaitTimer);
      this.#longestWaitTimer = null;
    }
  }

  async #fire(): Promise<void> {
    this.#clearTimers();
    if (this.#isSaving) {
      this.#isRerunWaiting = true;
      return;
    }
    this.#isSaving = true;
    try {
      await this.#save();
    } catch {
      // The save reports its own problems; the next change tries again.
    } finally {
      this.#isSaving = false;
    }
    if (this.#isRerunWaiting) {
      this.#isRerunWaiting = false;
      await this.#fire();
    }
  }
}
