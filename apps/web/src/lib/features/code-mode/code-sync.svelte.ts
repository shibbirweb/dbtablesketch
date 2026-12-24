// Keeps the text in the code editor and the core's in step (CM-03.5, CM-04.5, CM-04.6). What is typed
// is collected and sent as one edit once typing stops, or at once when something else needs it; one
// edit is on its way at a time. The core's edits go into the editor without moving the cursor. It
// goes on without an editor while the text has errors, since the canvas waits for them (CM-04.7).
import type {
  DbmlBlock,
  DbmlDiagnostic,
  EventPayload,
  RequestResult,
  TextChange,
} from "@dbtablesketch/core-protocol";
import type { ChangeSet } from "@codemirror/state";

import { CoreRequestError } from "#lib/core";
import { codeModeMessages } from "#lib/i18n/code-mode-messages.ts";

import type { CodeSource } from "./code-source.ts";
import type { OfferedType } from "./dbml-completions.ts";
import type { TypedChanges } from "./typed-changes.ts";

/** Typing that stops for this long changes the diagram (CM-03.5). */
export const typingPauseMilliseconds = 300;
/** Nothing that needs the text (a save) waits longer for the answer to an edit that was sent. */
const longestWaitMilliseconds = 3000;

/** How often a place or a formatting is asked for while the text keeps changing. */
const mostAttempts = 3;

/** The editor on the page. */
export type AttachedEditor = {
  /** Makes an edit of the core, outside the editor's own undo history. */
  applyEdit: (changes: ChangeSet) => void;
  /** Makes changes as one undo step of the editor, as if they were typed. */
  replace: (changes: readonly TextChange[]) => void;
  showDiagnostics: (diagnostics: readonly DbmlDiagnostic[]) => void;
  /** Puts the cursor at a position, scrolls to it and focuses the editor. */
  goTo: (position: number) => void;
  /** The same for a jump from the canvas (CM-07.1), which starts none back. */
  jumpTo: (position: number, options: { isFocused: boolean }) => void;
};

/** The core refused an edit with these before it kept the text. */
const notTakenCodes = ["conflict", "invalid_request", "unsupported", "no_document", "cancelled"];

type EarlyEvent = () => void;

export class CodeSync {
  /** The errors and notices, placed in the text as the editor shows it, in its order. */
  diagnostics = $state.raw<readonly DbmlDiagnostic[]>([]);
  /** Whether something typed is not in the core's text yet. */
  isAhead = $state(false);
  /** Why the text could not be read; the text itself is kept (D4). */
  readProblem = $state<string | null>(null);
  /** Whether an editor shows the text now. */
  hasEditor = $state(false);
  readonly errorCount = $derived(
    this.diagnostics.filter((diagnostic) => diagnostic.severity === "error").length,
  );
  readonly #source: CodeSource;
  readonly #onRewritten: (message: string) => void;
  readonly #loadTypedChanges: () => Promise<{
    TypedChanges: new (text: string, revision: number) => TypedChanges;
  }>;
  #typed: TypedChanges | null = null;
  #editor: AttachedEditor | null = null;
  #isShown = false;
  /** What the core said before its text was there. */
  #earlyEvents: EarlyEvent[] | null = null;
  #timer: ReturnType<typeof setTimeout> | undefined;
  /** Resolves once the edit on its way is answered, and what that led to is sent. */
  #sending: Promise<void> | null = null;
  /** What was typed since goes out with the answer of the edit on its way. */
  #isSendDue = false;
  #closing: Promise<void> | null = null;
  #rereading: Promise<void> | null = null;
  /** Counts documents, so an answer about the last one changes nothing. */
  #documentCount = 0;

  constructor(
    source: CodeSource,
    options: {
      onRewritten?: (message: string) => void;
      loadTypedChanges?: () => Promise<typeof import("./typed-changes.ts")>;
    } = {},
  ) {
    this.#source = source;
    this.#onRewritten = options.onRewritten ?? (() => {});
    this.#loadTypedChanges = options.loadTypedChanges ?? (() => import("./typed-changes.ts"));
    source.listen({
      onEdits: (event) => this.#hear(() => this.#takeEdits(event)),
      onDiagnostics: (event) => this.#hear(() => this.#takeDiagnostics(event)),
      onRewritten: (event) => this.#hear(() => this.#takeRewritten(event)),
    });
  }

  /** Whether the text is there for an editor. */
  get isReady(): boolean {
    return this.#typed !== null;
  }

  /** Reads the text for an editor that shows; false when another document was opened meanwhile. */
  async start(): Promise<boolean> {
    this.#isShown = true;
    const documentCount = this.#documentCount;
    // The last editor's text is sent and closed first, so the core hears both in this order.
    await this.#closing;
    if (documentCount !== this.#documentCount) {
      return false;
    }
    this.#earlyEvents ??= [];
    try {
      const [{ TypedChanges }, opened] = await Promise.all([
        this.#loadTypedChanges(),
        this.#source.open(),
      ]);
      if (documentCount !== this.#documentCount) {
        return false;
      }
      if (this.#typed) {
        this.#applyToEditor(this.#typed.takeText(opened.text, opened.text_revision));
      } else {
        this.#typed = new TypedChanges(opened.text, opened.text_revision);
      }
      this.#showOpened(opened);
    } catch (error) {
      if (documentCount === this.#documentCount) {
        this.#earlyEvents = null;
      }
      throw error;
    }
    const earlyEvents = this.#earlyEvents ?? [];
    this.#earlyEvents = null;
    for (const takeEvent of earlyEvents) {
      takeEvent();
    }
    this.#noteAhead();
    if (!this.#isShown) {
      // The editor left the page before its text was there.
      await this.#closeWhenHidden();
      return false;
    }
    return true;
  }

  /** The editor left the page: what was typed is sent, and then nothing is followed any more. */
  stop(): void {
    this.#isShown = false;
    this.#setEditor(null);
    const documentCount = this.#documentCount;
    const closing = this.whenSent().then(async () => {
      if (documentCount === this.#documentCount) {
        await this.#closeWhenHidden();
      }
    });
    this.#closing = closing;
    void closing.finally(() => {
      if (this.#closing === closing) {
        this.#closing = null;
      }
    });
  }

  /** Another document was opened: nothing of the last one's text is right for it. */
  forget(): void {
    clearTimeout(this.#timer);
    this.#documentCount += 1;
    this.#typed = null;
    this.#setEditor(null);
    this.#earlyEvents = null;
    this.#sending = null;
    this.#closing = null;
    this.#rereading = null;
    this.#isSendDue = false;
    this.diagnostics = [];
    this.isAhead = false;
    this.readProblem = null;
  }

  /** An editor for the text, which it gets as it is now. Returns what lets go of it. */
  attach(editor: AttachedEditor): () => void {
    this.#setEditor(editor);
    return () => {
      if (this.#editor === editor) {
        this.#setEditor(null);
      }
    };
  }

  #setEditor(editor: AttachedEditor | null): void {
    this.#editor = editor;
    this.hasEditor = editor !== null;
  }

  /** The text as it is now, with what was typed. */
  text(): string {
    return this.#typed?.text().toString() ?? "";
  }

  /** The line and column of a position, both counted from 1, in characters as people see them. */
  placeOf(position: number): { line: number; column: number } {
    const text = this.#typed?.text();
    if (!text) {
      return { line: 1, column: 1 };
    }
    const line = text.lineAt(Math.min(position, text.length));
    return {
      line: line.number,
      column: [...line.text.slice(0, position - line.from)].length + 1,
    };
  }

  goTo(position: number): void {
    this.#editor?.goTo(position);
  }

  jumpTo(position: number, options: { isFocused: boolean }): void {
    this.#editor?.jumpTo(position, options);
  }

  /** The types of the diagram's dialect, for autocomplete. */
  types(): Promise<readonly OfferedType[]> {
    return this.#source.types();
  }

  /**
   * The block of a table, or the one at a position, which is asked for again when the text changed
   * meanwhile. Its places are those of the text as the editor shows it. Null when there is none, or
   * the text cannot be searched now.
   */
  async locate(target: { table: string } | { position: () => number }): Promise<DbmlBlock | null> {
    for (let attempt = 0; attempt < mostAttempts; attempt++) {
      await this.whenSent();
      const typed = this.#typed;
      if (!typed || typed.isAhead) {
        return null;
      }
      try {
        const { block, text_revision: revision } = await this.#source.locate(
          "table" in target
            ? target
            : { position: { at: target.position(), editor_revision: typed.revision } },
        );
        if (this.#typed !== typed || block === null) {
          return null;
        }
        if (typed.knowsRevision(revision)) {
          return {
            ...block,
            from: typed.positionInEditor(block.from, 1),
            to: typed.positionInEditor(block.to, -1),
            name_from: typed.positionInEditor(block.name_from, 1),
          };
        }
      } catch (error) {
        if (!(error instanceof CoreRequestError && error.code === "conflict")) {
          return null;
        }
      }
    }
    return null;
  }

  /**
   * Lays the code out in the editor, as one undo step of its own (CM-08.2); what it changes is then
   * sent as anything typed. Returns why it could not, or null.
   */
  async format(): Promise<string | null> {
    for (let attempt = 0; attempt < mostAttempts; attempt++) {
      await this.whenSent();
      const typed = this.#typed;
      if (!typed || !this.#editor) {
        return null;
      }
      if (typed.isAhead) {
        return this.readProblem ?? codeModeMessages.actions.formatNotDone;
      }
      try {
        const { changes, text_revision: revision } = await this.#source.format(typed.revision);
        if (this.#typed !== typed || !this.#editor) {
          return null;
        }
        // The changes are for this text alone.
        if (!typed.isAhead && typed.knowsRevision(revision)) {
          if (changes.length > 0) {
            this.#editor.replace(changes);
          }
          return null;
        }
      } catch (error) {
        if (!(error instanceof CoreRequestError && error.code === "conflict")) {
          return (error as Error).message;
        }
      }
    }
    return codeModeMessages.actions.formatNotDone;
  }

  /** The whole code: as the editor shows it, else as the core has it (CM-10.1). */
  async wholeText(): Promise<string> {
    return this.hasEditor && this.#typed ? this.text() : this.#source.wholeText();
  }

  /** Something was typed in the editor. */
  type(changes: ChangeSet): void {
    if (!this.#typed) {
      return;
    }
    this.#typed.type(changes);
    this.#moveDiagnostics(changes);
    this.isAhead = true;
    clearTimeout(this.#timer);
    this.#timer = setTimeout(() => this.sendNow(), typingPauseMilliseconds);
  }

  /** Sends what was typed without waiting for the pause: before an edit of the canvas. */
  sendNow(): void {
    clearTimeout(this.#timer);
    if (!this.#typed?.isWaiting) {
      return;
    }
    if (this.#typed.isSending) {
      this.#isSendDue = true;
      return;
    }
    const documentCount = this.#documentCount;
    const sending = this.#send(this.#typed, documentCount);
    this.#sending = sending;
    void sending.finally(() => {
      if (this.#sending === sending) {
        this.#sending = null;
      }
    });
  }

  /**
   * Resolves once the core has everything typed so far, for a save, an undo or leaving. It gives up
   * after a while, so a reader that is silent never keeps anybody from saving.
   */
  async whenSent(): Promise<void> {
    if (!this.isAhead) {
      return;
    }
    this.sendNow();
    let limit: ReturnType<typeof setTimeout> | undefined;
    await Promise.race([
      this.#sending,
      new Promise<void>((resolve) => {
        limit = setTimeout(resolve, longestWaitMilliseconds);
      }),
    ]);
    clearTimeout(limit);
  }

  /** Sends edits until nothing is due any more. */
  async #send(typed: TypedChanges, documentCount: number): Promise<void> {
    let isReadAgain = false;
    for (;;) {
      this.#isSendDue = false;
      const edit = typed.send();
      this.#noteAhead();
      if (edit === null) {
        return;
      }
      try {
        await this.#source.edit(edit);
        if (documentCount !== this.#documentCount) {
          return;
        }
        typed.settle();
        this.readProblem = null;
      } catch (error) {
        if (documentCount !== this.#documentCount) {
          return;
        }
        const code = error instanceof CoreRequestError ? error.code : "internal";
        if (code === "conflict" && typed.revision !== edit.editor_revision) {
          // The canvas changed the text first, and what was typed was moved behind that.
          typed.takeBack();
          this.#isSendDue = true;
        } else if (["conflict", "invalid_request"].includes(code) && !isReadAgain) {
          typed.takeBack();
          isReadAgain = true;
          await this.#readAgain();
          if (documentCount !== this.#documentCount) {
            return;
          }
          this.#isSendDue = true;
        } else if (notTakenCodes.includes(code)) {
          typed.takeBack();
          this.#noteAhead();
          this.readProblem = (error as Error).message;
          return;
        } else {
          // The core keeps a text before it reads it, so only the reading failed.
          typed.settle();
          this.readProblem = (error as Error).message;
        }
      }
      this.#noteAhead();
      if (!this.#isSendDue) {
        return;
      }
    }
  }

  /** Runs what the core said, or keeps it until the text it is about is there. */
  #hear(takeEvent: EarlyEvent): void {
    if (this.#earlyEvents) {
      this.#earlyEvents.push(takeEvent);
    } else if (this.#typed) {
      takeEvent();
    }
  }

  #takeEdits(event: EventPayload<"dbml.edits">): void {
    const change = this.#typed?.takeEdits(event.changes, event.text_revision);
    if (change === "missed") {
      void this.#readAgain();
    } else if (change) {
      this.#applyToEditor(change);
    }
    this.#noteAhead();
  }

  #takeDiagnostics(event: EventPayload<"dbml.diagnostics">): void {
    if (this.#typed?.knowsRevision(event.text_revision)) {
      this.readProblem = null;
      this.#showDiagnostics(event.diagnostics);
      this.#noteAhead();
      if (!this.#isShown && !this.#closing) {
        void this.#closeWhenHidden();
      }
    }
  }

  #takeRewritten(event: EventPayload<"dbml.rewritten">): void {
    this.#onRewritten(event.message);
    if (this.#typed && !this.#typed.knowsRevision(event.text_revision)) {
      void this.#readAgain();
    }
  }

  /** Reads the whole text where the edits that led to it are not known. */
  #readAgain(): Promise<void> {
    this.#rereading ??= this.#openAgain().finally(() => (this.#rereading = null));
    return this.#rereading;
  }

  async #openAgain(): Promise<void> {
    const documentCount = this.#documentCount;
    try {
      const opened = await this.#source.open();
      if (this.#typed && documentCount === this.#documentCount) {
        this.#applyToEditor(this.#typed.takeText(opened.text, opened.text_revision));
        this.#showOpened(opened);
        this.sendNow();
      }
    } catch (error) {
      if (documentCount === this.#documentCount) {
        this.readProblem = (error as Error).message;
      }
    }
  }

  #showOpened(opened: RequestResult<"dbml.get">): void {
    this.readProblem = opened.diagnostics ? null : codeModeMessages.notChecked;
    if (opened.diagnostics) {
      this.#showDiagnostics(opened.diagnostics);
    }
  }

  /** Follows no more once no editor shows the text and nothing in it stops the canvas. */
  async #closeWhenHidden(): Promise<void> {
    if (this.#isShown || !this.#typed || this.errorCount > 0 || this.isAhead) {
      return;
    }
    this.#typed = null;
    this.diagnostics = [];
    await this.#source.close().catch(() => undefined);
  }

  #applyToEditor(changes: ChangeSet): void {
    if (!changes.empty) {
      this.#moveDiagnostics(changes);
      this.#editor?.applyEdit(changes);
    }
  }

  #showDiagnostics(diagnostics: readonly DbmlDiagnostic[]): void {
    const typed = this.#typed!;
    this.diagnostics = diagnostics.map((diagnostic) => {
      const from = typed.positionInEditor(diagnostic.from, 1);
      return { ...diagnostic, from, to: Math.max(from, typed.positionInEditor(diagnostic.to, -1)) };
    });
    this.#editor?.showDiagnostics(this.diagnostics);
  }

  /** The editor moves its marks by itself; the list's places move here. */
  #moveDiagnostics(changes: ChangeSet): void {
    if (this.diagnostics.length > 0) {
      this.diagnostics = this.diagnostics.map((diagnostic) => {
        const from = changes.mapPos(diagnostic.from, 1);
        return { ...diagnostic, from, to: Math.max(from, changes.mapPos(diagnostic.to, -1)) };
      });
    }
  }

  #noteAhead(): void {
    this.isAhead = this.#typed?.isAhead ?? false;
  }
}
