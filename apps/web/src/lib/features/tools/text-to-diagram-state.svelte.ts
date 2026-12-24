// What a tools page shows of its text while it is entered (IM-12.2): after a short pause the text
// is read by a core session the page keeps, and the counts and log or the problem are shown. Only
// the newest text's answer counts, and texts entered while one is being read are not queued: the
// newest is read next. Each reading is discarded at once, since Create diagram makes its own.
import type { Dialect } from "@dbtablesketch/core-protocol";

import { CoreRequestError } from "#lib/core";
import {
  hasImportableObjects,
  problemMessage,
} from "#lib/features/canvas-ui/import-dialog/import-flow.svelte.ts";
import type { ImportReading } from "#lib/features/canvas-ui/import-dialog/import-source.ts";
import { readTextForNewDiagram } from "#lib/features/diagrams/new-diagram-from-text.ts";
import type { CoreSession } from "#lib/state/core-session.svelte.ts";

import type { ToolText } from "./tool-pages.ts";

/** How long typing rests before the text is read. */
const pauseMilliseconds = 300;

/** The core's answers about the text itself; after any other error the next text gets a new core. */
const textProblemCodes: readonly string[] = ["parse_error", "too_large"];

type TextToDiagramOptions = {
  format: "sql" | "dbml";
  startSession: () => Promise<CoreSession>;
  /** The text the page opens with. */
  initialText?: ToolText | null;
};

export class TextToDiagramState {
  text = $state("");
  /** The chosen dialect; null detects it. */
  dialect = $state<Dialect | null>(null);
  /** The last reading; the one of an older text stays until the newest is read. */
  reading = $state.raw<ImportReading | null>(null);
  /** Why the text cannot be read, with its line and column. */
  problem = $state<string | null>(null);
  /** From a change until its answer, so Create diagram never goes by an older text's reading. */
  isReading = $state(false);
  readonly hasContent = $derived(this.reading !== null && hasImportableObjects(this.reading.stats));
  readonly canCreate = $derived(this.hasContent && !this.isReading);

  readonly #format: "sql" | "dbml";
  readonly #startSession: () => Promise<CoreSession>;
  #session: CoreSession | null = null;
  #pauseTimer: ReturnType<typeof setTimeout> | undefined;
  /** Counts changes, so an answer to an older text is dropped. */
  #changeNumber = 0;
  #isReadDue = false;
  #isReadRunning = false;
  #isClosed = false;

  constructor({ format, startSession, initialText }: TextToDiagramOptions) {
    this.#format = format;
    this.#startSession = startSession;
    if (initialText) {
      this.text = initialText.text;
      this.dialect = initialText.dialect;
      this.#readAfter(0);
    }
  }

  changeText(text: string): void {
    this.text = text;
    this.#readAfter(pauseMilliseconds);
  }

  chooseDialect(dialect: Dialect | null): void {
    this.dialect = dialect;
    this.#readAfter(0);
  }

  /** Stops reading and ends the core session: the page was left. */
  close(): void {
    this.#isClosed = true;
    this.#changeNumber += 1;
    this.#isReadDue = false;
    clearTimeout(this.#pauseTimer);
    this.#endSession();
  }

  #readAfter(milliseconds: number): void {
    this.#changeNumber += 1;
    this.#isReadDue = false;
    clearTimeout(this.#pauseTimer);
    if (this.text.trim() === "") {
      this.reading = null;
      this.problem = null;
      this.isReading = false;
      return;
    }
    this.isReading = true;
    this.#pauseTimer = setTimeout(() => void this.#readNewest(), milliseconds);
  }

  async #readNewest(): Promise<void> {
    this.#isReadDue = true;
    if (this.#isReadRunning) {
      return;
    }
    this.#isReadRunning = true;
    while (this.#isReadDue) {
      this.#isReadDue = false;
      await this.#readOnce();
    }
    this.#isReadRunning = false;
  }

  async #readOnce(): Promise<void> {
    const changeNumber = this.#changeNumber;
    const bytes = new TextEncoder().encode(this.text).buffer as ArrayBuffer;
    const { dialect } = this;
    let reading: ImportReading | null = null;
    let problem: string | null = null;
    try {
      const session = await this.#openSession();
      const newDiagram = await readTextForNewDiagram(
        session,
        { diagramName: "", bytes, format: this.#format },
        dialect,
      );
      await session.discardImport(newDiagram.reading.import_id);
      reading = newDiagram.reading;
    } catch (error) {
      problem = problemMessage(error);
      if (!(error instanceof CoreRequestError) || !textProblemCodes.includes(error.code)) {
        this.#endSession();
      }
    }
    if (changeNumber !== this.#changeNumber) {
      return;
    }
    this.reading = reading;
    this.problem = problem;
    this.isReading = false;
  }

  async #openSession(): Promise<CoreSession> {
    if (this.#session === null) {
      const session = await this.#startSession();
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
