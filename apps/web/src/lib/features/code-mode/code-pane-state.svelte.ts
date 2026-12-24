// The code editor's text and place on one page (CM-01.1, CM-01.3): the text is read each time the
// editor shows and kept in step with the diagram while it does (CodeSync), and the cursor, folds and
// scroll position are kept while it is hidden. It loads nothing of CodeMirror itself, which comes
// with the editor (CM-01.4).
import type { EditorState, StateEffect } from "@codemirror/state";

import type { CodeSource } from "./code-source.ts";
import { CodeSync } from "./code-sync.svelte.ts";

/** What an editor that left the page had: its text with the cursor and folds, and its scroll. */
export type EditorPlace = { state: EditorState; scroll: StateEffect<unknown> };

export class CodePaneState {
  /** The text, in step with the diagram. */
  readonly sync: CodeSync;
  /** Whether the text has been read, so an editor can show it. */
  isTextReady = $state(false);
  /** Why the text could not be read. */
  problem = $state<string | null>(null);
  /** Kept for the next editor of the same document. */
  #place: EditorPlace | null = null;
  /** Counts the documents, so an editor that still shows the last one keeps nothing. */
  #documentCount = 0;
  /** Counts readings, so one that was overtaken changes nothing. */
  #lastReading = 0;

  constructor(source: CodeSource, options?: ConstructorParameters<typeof CodeSync>[1]) {
    this.sync = new CodeSync(source, options);
  }

  /** Reads the text for an editor that shows; the text before it stays until then. */
  async show(): Promise<void> {
    this.#lastReading += 1;
    const reading = this.#lastReading;
    this.problem = null;
    try {
      const isRead = await this.sync.start();
      if (isRead && reading === this.#lastReading) {
        this.isTextReady = true;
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
    this.isTextReady = false;
    this.sync.stop();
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
    this.isTextReady = false;
    this.sync.forget();
  }
}
