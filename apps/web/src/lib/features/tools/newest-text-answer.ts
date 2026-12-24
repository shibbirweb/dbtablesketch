// Asks the core about a text while it is entered (IM-12.2, TL-01.1): after a short pause, in a core
// session the page keeps. Only the answer to the newest text counts, and texts entered while one is
// being answered are not queued: the newest is asked about next.
import { CoreRequestError } from "#lib/core";
import type { CoreSession } from "#lib/state/core-session.svelte.ts";

/** How long typing rests before the text is sent to the core. */
export const typingPauseMilliseconds = 300;

/** The core's answers about the text itself; after any other error the next text gets a new core. */
const textProblemCodes: readonly string[] = ["parse_error", "too_large"];

type NewestTextAnswerOptions<Answer> = {
  startSession: () => Promise<CoreSession>;
  /** Asks about the text as it is when this is called. */
  ask: (session: CoreSession) => Promise<Answer>;
  onAnswer: (answer: Answer) => void;
  onProblem: (error: unknown) => void;
};

export class NewestTextAnswer<Answer> {
  readonly #options: NewestTextAnswerOptions<Answer>;
  #session: CoreSession | null = null;
  #pauseTimer: ReturnType<typeof setTimeout> | undefined;
  /** Counts changes, so an answer to an older text is dropped. */
  #changeNumber = 0;
  #isAskDue = false;
  #isAskRunning = false;
  #isClosed = false;

  constructor(options: NewestTextAnswerOptions<Answer>) {
    this.#options = options;
  }

  /** The text or a choice about it changed: asks after the pause, and drops older answers. */
  askAfter(milliseconds: number): void {
    this.drop();
    this.#pauseTimer = setTimeout(() => void this.#askNewest(), milliseconds);
  }

  /** Drops the answers to come: there is nothing to ask about. */
  drop(): void {
    this.#changeNumber += 1;
    this.#isAskDue = false;
    clearTimeout(this.#pauseTimer);
  }

  /** Stops asking and ends the core session: the page was left. */
  close(): void {
    this.#isClosed = true;
    this.drop();
    this.#endSession();
  }

  async #askNewest(): Promise<void> {
    this.#isAskDue = true;
    if (this.#isAskRunning) {
      return;
    }
    this.#isAskRunning = true;
    while (this.#isAskDue) {
      this.#isAskDue = false;
      await this.#askOnce();
    }
    this.#isAskRunning = false;
  }

  async #askOnce(): Promise<void> {
    const changeNumber = this.#changeNumber;
    let report: () => void;
    try {
      const answer = await this.#options.ask(await this.#openSession());
      report = () => this.#options.onAnswer(answer);
    } catch (error) {
      report = () => this.#options.onProblem(error);
      if (!(error instanceof CoreRequestError) || !textProblemCodes.includes(error.code)) {
        this.#endSession();
      }
    }
    if (changeNumber === this.#changeNumber) {
      report();
    }
  }

  async #openSession(): Promise<CoreSession> {
    if (this.#session === null) {
      const session = await this.#options.startSession();
      if (this.#isClosed) {
        session.close();
        throw new Error("The page was left before the core started.");
      }
      this.#session = session;
    }
    return this.#session;
  }

  #endSession(): void {
    this.#session?.close();
    this.#session = null;
  }
}
