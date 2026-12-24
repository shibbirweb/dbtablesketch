// The code editor's text and place on one page (CM-01.1, CM-01.3): the text is read each time the
// editor shows, and the cursor, folds and scroll position are kept while it is hidden. It loads
// nothing of CodeMirror itself, which comes with the editor (CM-01.4).
import type { EditorState, StateEffect } from "@codemirror/state";

/** Where the DBML text comes from: the open document's core, or the design preview's own. */
export type CodeSource = {
  /** The diagram as DBML; from now on an editor shows it. */
  read: () => Promise<string>;
  /** No editor shows the text any more. */
  release: () => void;
};

/** What an editor that left the page had: its text with the cursor and folds, and its scroll. */
export type EditorPlace = { state: EditorState; scroll: StateEffect<unknown> };

export class CodePaneState {
  /** The text to show, null until it has been read. */
  text = $state.raw<string | null>(null);
  /** Why the text could not be read. */
  problem = $state<string | null>(null);
  /** Kept for the next editor of the same document. */
  #place: EditorPlace | null = null;
  /** Counts the documents, so an editor that still shows the last one keeps nothing. */
  #documentCount = 0;
  readonly #source: CodeSource;
  /** Counts readings, so one that was overtaken changes nothing. */
  #lastReading = 0;

  constructor(source: CodeSource) {
    this.#source = source;
  }

  /** Reads the text for an editor that shows; the text before it stays until then. */
  async show(): Promise<void> {
    this.#lastReading += 1;
    const reading = this.#lastReading;
    this.problem = null;
    try {
      const text = await this.#source.read();
      if (reading === this.#lastReading) {
        this.text = text;
      }
    } catch (error) {
      if (reading === this.#lastReading) {
        this.problem = (error as Error).message;
      }
    }
  }

  /** The editor left the page. */
  hide(): void {
    this.#lastReading += 1;
    this.text = null;
    this.#source.release();
  }

  get place(): EditorPlace | null {
    return this.#place;
  }

  /** For one editor: keeps its place when it leaves, unless another document was opened since. */
  placeKeeper(): (place: EditorPlace) => void {
    const documentCount = this.#documentCount;
    return (place) => {
      if (documentCount === this.#documentCount) {
        this.#place = place;
      }
    };
  }

  /** Another document was opened: nothing of the last one's place is right for it. */
  forgetPlace(): void {
    this.#documentCount += 1;
    this.#lastReading += 1;
    this.#place = null;
    this.text = null;
  }
}
