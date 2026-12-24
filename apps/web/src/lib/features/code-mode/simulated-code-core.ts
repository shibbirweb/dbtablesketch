// The core's side of code mode for the tests of the editor's side: it keeps the text and its
// revision, refuses an edit of another revision, and sends the edits made outside the editor, as
// 09-core-interface.md (Code mode) says.
import type { DbmlDiagnostic, TextChange } from "@dbtablesketch/core-protocol";

import { CoreRequestError } from "#lib/core";

import type { CodeEdit, CodeEvents, CodeSource } from "./code-source.ts";

export function applyChanges(text: string, changes: readonly TextChange[]): string {
  let result = "";
  let position = 0;
  for (const { from, to, insert } of changes) {
    result += text.slice(position, from) + insert;
    position = to;
  }
  return result + text.slice(position);
}

type WaitingEdit = { edit: CodeEdit; answer: () => void };

export class SimulatedCodeCore implements CodeSource {
  text: string;
  revision = 1;
  /** What the next reading of the text finds. */
  diagnostics: DbmlDiagnostic[] = [];
  readonly editsReceived: CodeEdit[] = [];
  openCount = 0;
  closeCount = 0;
  formatCount = 0;
  /** Runs while a formatting is on its way. */
  onFormat: (() => void) | null = null;
  /** Edits wait for `answerNext` when set. */
  isSlow = false;
  /** The next edit is kept and fails while it is read. */
  isReaderBroken = false;
  #events: CodeEvents | null = null;
  #waiting: WaitingEdit[] = [];

  constructor(text: string) {
    this.text = text;
  }

  listen(events: CodeEvents): void {
    this.#events = events;
  }

  async open() {
    this.openCount += 1;
    return { text: this.text, text_revision: this.revision, diagnostics: this.diagnostics };
  }

  async close(): Promise<void> {
    this.closeCount += 1;
  }

  edit(edit: CodeEdit): ReturnType<CodeSource["edit"]> {
    this.editsReceived.push(edit);
    return new Promise((resolve, reject) => {
      const answer = () => {
        if (edit.editor_revision !== this.revision) {
          reject(new CoreRequestError("conflict", "The code changed", "dbml.edit"));
          return;
        }
        this.text = applyChanges(this.text, edit.changes);
        this.revision += 1;
        if (this.isReaderBroken) {
          reject(new CoreRequestError("internal", "The reader did not load", "dbml.edit"));
          return;
        }
        this.tellDiagnostics();
        resolve({ revision: 1, text_revision: this.revision, errors: [] });
      };
      if (this.isSlow) {
        this.#waiting.push({ edit, answer });
      } else {
        answer();
      }
    });
  }

  /** Finds nothing: what stands where is the reader's to tell. */
  async locate() {
    return { block: null, text_revision: this.revision };
  }

  /** Takes the spaces in front of every line away, as a stand-in for the core's formatter. */
  async format(editorRevision: number) {
    this.formatCount += 1;
    this.onFormat?.();
    if (editorRevision !== this.revision) {
      throw new CoreRequestError("conflict", "The code changed", "dbml.format");
    }
    if (this.diagnostics.some(({ severity }) => severity === "error")) {
      throw new CoreRequestError(
        "parse_error",
        "Fix the errors to format the code.",
        "dbml.format",
      );
    }
    const changes = [...this.text.matchAll(/^ +/gm)].map((spaces) => ({
      from: spaces.index,
      to: spaces.index + spaces[0].length,
      insert: "",
    }));
    return { changes, text_revision: this.revision };
  }

  async wholeText() {
    return this.text;
  }

  async types() {
    return [];
  }

  answerNext(): void {
    this.#waiting.shift()?.answer();
  }

  tellDiagnostics(): void {
    this.#events?.onDiagnostics({
      diagnostics: this.diagnostics,
      text_revision: this.revision,
    });
  }

  /** The canvas changes the text. */
  changeOutside(changes: TextChange[], { isTold = true } = {}): void {
    this.text = applyChanges(this.text, changes);
    this.revision += 1;
    if (isTold) {
      this.#events?.onEdits({ changes, text_revision: this.revision });
    }
  }
}
