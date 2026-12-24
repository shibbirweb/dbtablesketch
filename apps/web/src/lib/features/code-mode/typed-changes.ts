// What was typed in the code editor and is not in the core yet, kept in step with the edits the core
// makes in the text (CM-04.6; 09-core-interface.md, Code mode). The core counts the revisions of its
// text: one more for each edit it takes and for each `dbml.edits` it sends. Whatever comes first,
// both sides end with the same text. Part of the code editor's own chunk (CM-01.4).
import { ChangeSet, Text } from "@codemirror/state";
import type { TextChange } from "@dbtablesketch/core-protocol";

import type { CodeEdit } from "./code-source.ts";
import { changeBetween } from "./code-text-change.ts";

/** Only this ends a line, so Windows line ends stay and positions are the core's. */
export const lineSeparator = "\n";

function textOf(text: string): Text {
  return Text.of(text.split(lineSeparator));
}

function changeList(changes: ChangeSet): TextChange[] {
  const list: TextChange[] = [];
  changes.iterChanges((from, to, _fromAfter, _toAfter, inserted) => {
    list.push({ from, to, insert: inserted.toString() });
  });
  return list;
}

export class TypedChanges {
  /** The core's text at `#revision`. */
  #known: Text;
  #revision: number;
  /** The edit that is on its way, until its answer. */
  #sent: ChangeSet | null = null;
  /** Whether the core has taken the edit that is on its way, so `#known` has it too. */
  #isSentKnown = false;
  /** What was typed on top of both. */
  #waiting: ChangeSet | null = null;

  constructor(text: string, revision: number) {
    this.#known = textOf(text);
    this.#revision = revision;
  }

  get revision(): number {
    return this.#revision;
  }

  /** Whether an edit has not been answered yet. */
  get isSending(): boolean {
    return this.#sent !== null;
  }

  /** Whether something typed was not sent yet. */
  get isWaiting(): boolean {
    return this.#waiting !== null;
  }

  /** Whether the core's text lacks something that was typed. */
  get isAhead(): boolean {
    return this.#waiting !== null || (this.#sent !== null && !this.#isSentKnown);
  }

  /** The text as the editor shows it. */
  text(): Text {
    const sent = this.#sentAhead();
    const withSent = sent ? sent.apply(this.#known) : this.#known;
    return this.#waiting ? this.#waiting.apply(withSent) : withSent;
  }

  type(changes: ChangeSet): void {
    if (!changes.empty) {
      this.#waiting = this.#waiting ? this.#waiting.compose(changes) : changes;
    }
  }

  /** The next edit for the core, or null when there is none or another is on its way. */
  send(): CodeEdit | null {
    if (this.#sent !== null || this.#waiting === null) {
      return null;
    }
    const waiting = this.#waiting;
    this.#waiting = null;
    // Typed and taken away again: the core would count no revision for it.
    if (waiting.apply(this.#known).eq(this.#known)) {
      return null;
    }
    this.#sent = waiting;
    this.#isSentKnown = false;
    return { changes: changeList(waiting), editor_revision: this.#revision };
  }

  /** The core answered the edit, so it has it. */
  settle(): void {
    this.#knowSent();
    this.#sent = null;
  }

  /** The core did not take the edit: it waits again, before what was typed since. */
  takeBack(): void {
    const sent = this.#sentAhead();
    this.#sent = null;
    if (sent) {
      this.#waiting = this.#waiting ? sent.compose(this.#waiting) : sent;
    }
  }

  /**
   * An edit the core made in its text, as the change to make in the editor. Null when the text has
   * it already; "missed" when an edit before it did not come.
   */
  takeEdits(changes: readonly TextChange[], revision: number): ChangeSet | "missed" | null {
    if (revision <= this.#revision) {
      return null;
    }
    if (revision === this.#revision + 2) {
      // The one between them is the edit on its way, whose answer comes later.
      this.#knowSent();
    }
    if (revision !== this.#revision + 1) {
      return "missed";
    }
    return this.#follow(changes, revision);
  }

  /** The core's whole text, where its edits are not known: the change to make in the editor. */
  takeText(text: string, revision: number): ChangeSet {
    this.takeBack();
    const change = changeBetween(this.#known.toString(), text);
    return this.#follow(change ? [change] : [], revision);
  }

  /** Whether positions in the core's text at `revision` can be found in the editor's. */
  knowsRevision(revision: number): boolean {
    if (revision === this.#revision + 1) {
      this.#knowSent();
    }
    return revision === this.#revision;
  }

  /** A position in the core's text as one in the editor's. */
  positionInEditor(position: number, side: -1 | 1): number {
    const known = Math.min(position, this.#known.length);
    const withSent = this.#sentAhead()?.mapPos(known, side) ?? known;
    return this.#waiting?.mapPos(withSent, side) ?? withSent;
  }

  #sentAhead(): ChangeSet | null {
    return this.#isSentKnown ? null : this.#sent;
  }

  #knowSent(): void {
    const sent = this.#sentAhead();
    if (sent) {
      this.#known = sent.apply(this.#known);
      this.#revision += 1;
      this.#isSentKnown = true;
    }
  }

  #follow(changes: readonly TextChange[], revision: number): ChangeSet {
    let edit = ChangeSet.of([...changes], this.#known.length, lineSeparator);
    this.#known = edit.apply(this.#known);
    this.#revision = revision;
    const sent = this.#sentAhead();
    if (sent) {
      this.#sent = sent.map(edit);
      edit = edit.map(sent, true);
    }
    const waiting = this.#waiting;
    if (waiting) {
      this.#waiting = waiting.map(edit);
      edit = edit.map(waiting, true);
    }
    return edit;
  }
}
