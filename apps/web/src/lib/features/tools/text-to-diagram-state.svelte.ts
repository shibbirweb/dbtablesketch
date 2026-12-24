// What a tools page shows of its text while it is entered (IM-12.2): the core reads the text
// (newest-text-answer.ts), and the counts and log or the problem are shown. Each reading is
// discarded at once, since Create diagram makes its own.
import type { Dialect } from "@dbtablesketch/core-protocol";

import {
  hasImportableObjects,
  problemMessage,
} from "#lib/features/canvas-ui/import-dialog/import-flow.svelte.ts";
import type { ImportReading } from "#lib/features/canvas-ui/import-dialog/import-source.ts";
import { readTextForNewDiagram } from "#lib/features/diagrams/new-diagram-from-text.ts";
import type { CoreSession } from "#lib/state/core-session.svelte.ts";

import { NewestTextAnswer, typingPauseMilliseconds } from "./newest-text-answer.ts";
import type { ToolText } from "./tool-pages.ts";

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
  readonly #newestReading: NewestTextAnswer<ImportReading>;

  constructor({ format, startSession, initialText }: TextToDiagramOptions) {
    this.#format = format;
    this.#newestReading = new NewestTextAnswer({
      startSession,
      ask: (session) => this.#read(session),
      onAnswer: (reading) => this.#show(reading, null),
      onProblem: (error) => this.#show(null, problemMessage(error)),
    });
    if (initialText) {
      this.text = initialText.text;
      this.dialect = initialText.dialect;
      this.#readAfter(0);
    }
  }

  changeText(text: string): void {
    this.text = text;
    this.#readAfter(typingPauseMilliseconds);
  }

  chooseDialect(dialect: Dialect | null): void {
    this.dialect = dialect;
    this.#readAfter(0);
  }

  /** Stops reading and ends the core session: the page was left. */
  close(): void {
    this.#newestReading.close();
  }

  #readAfter(milliseconds: number): void {
    if (this.text.trim() === "") {
      this.#newestReading.drop();
      this.#show(null, null);
      return;
    }
    this.isReading = true;
    this.#newestReading.askAfter(milliseconds);
  }

  async #read(session: CoreSession): Promise<ImportReading> {
    const bytes = new TextEncoder().encode(this.text).buffer as ArrayBuffer;
    const { reading } = await readTextForNewDiagram(
      session,
      { diagramName: "", bytes, format: this.#format },
      this.dialect,
    );
    await session.discardImport(reading.import_id);
    return reading;
  }

  #show(reading: ImportReading | null, problem: string | null): void {
    this.reading = reading;
    this.problem = problem;
    this.isReading = false;
  }
}
