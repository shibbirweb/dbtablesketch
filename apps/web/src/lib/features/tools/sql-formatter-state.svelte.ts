// What the SQL formatter shows (TL-01): the output follows the text, the database and the options,
// formatted by the core (newest-text-answer.ts). The last output stays until the newest is there.
import type { Dialect, SqlFormatOptions } from "@dbtablesketch/core-protocol";

import { CoreRequestError } from "#lib/core";
import { toolsMessages } from "#lib/i18n/tools-messages.ts";
import type { CoreSession } from "#lib/state/core-session.svelte.ts";

import { NewestTextAnswer, typingPauseMilliseconds } from "./newest-text-answer.ts";
import type { SqlFormatterPreferences } from "./sql-formatter-preferences.svelte.ts";

/** A place in a text; both count from 1, the column in characters. */
export type TextPlace = { line: number; column: number };

export type SqlFormatProblem = {
  message: string;
  /** Where the text cannot be read; null when the problem is not at a place. */
  place: TextPlace | null;
};

type SqlFormatterOptions = {
  startSession: () => Promise<CoreSession>;
  preferences: SqlFormatterPreferences;
  /** The text the page opens with. */
  initialText?: string | null;
};

export class SqlFormatterState {
  text = $state("");
  /** The last output; the one of an older text or option stays until the newest is there. */
  output = $state<string | null>(null);
  /** Why there is no output (TL-01.5). */
  problem = $state.raw<SqlFormatProblem | null>(null);
  /** From a change until its answer. */
  isFormatting = $state(false);
  /** The output of the text, database and options as they are now; null when there is none. */
  readonly newestOutput = $derived(this.isFormatting ? null : this.output);

  readonly preferences: SqlFormatterPreferences;
  readonly #newestAnswer: NewestTextAnswer<string>;

  constructor({ startSession, preferences, initialText }: SqlFormatterOptions) {
    this.preferences = preferences;
    this.#newestAnswer = new NewestTextAnswer({
      startSession,
      ask: (session) =>
        session.formatSql(this.text, this.preferences.dialect, this.preferences.options),
      onAnswer: (output) => this.#show(output, null),
      onProblem: (error) => this.#show(null, problemOf(error)),
    });
    if (initialText) {
      this.text = initialText;
      this.#formatAfter(0);
    }
  }

  changeText(text: string): void {
    this.text = text;
    this.#formatAfter(typingPauseMilliseconds);
  }

  chooseDialect(dialect: Dialect): void {
    this.preferences.chooseDialect(dialect);
    this.#formatAfter(0);
  }

  changeOptions(changes: SqlFormatOptions): void {
    this.preferences.changeOptions(changes);
    this.#formatAfter(0);
  }

  resetOptions(): void {
    this.preferences.resetOptions();
    this.#formatAfter(0);
  }

  /** Stops formatting and ends the core session: the page was left. */
  close(): void {
    this.#newestAnswer.close();
  }

  #formatAfter(milliseconds: number): void {
    if (this.text.trim() === "") {
      this.#newestAnswer.drop();
      this.#show(null, null);
      return;
    }
    this.isFormatting = true;
    this.#newestAnswer.askAfter(milliseconds);
  }

  #show(output: string | null, problem: SqlFormatProblem | null): void {
    this.output = output;
    this.problem = problem;
    this.isFormatting = false;
  }
}

function problemOf(error: unknown): SqlFormatProblem {
  if (error instanceof CoreRequestError && error.code === "too_large") {
    return { message: toolsMessages.sqlFormatter.tooLarge, place: null };
  }
  const message = error instanceof Error ? error.message : String(error);
  const { line, column } = error instanceof CoreRequestError ? error.details : {};
  const hasPlace = typeof line === "number" && typeof column === "number";
  return { message, place: hasPlace ? { line, column } : null };
}

/** Where a place is in the text, as text fields count: a character can be two units long. */
export function offsetOfPlace(text: string, { line, column }: TextPlace): number {
  let offset = 0;
  for (let lineNumber = 1; lineNumber < line; lineNumber += 1) {
    const lineEnd = text.indexOf("\n", offset);
    if (lineEnd === -1) {
      return text.length;
    }
    offset = lineEnd + 1;
  }
  for (let columnNumber = 1; columnNumber < column && offset < text.length; columnNumber += 1) {
    offset += (text.codePointAt(offset) ?? 0) > 0xffff ? 2 : 1;
  }
  return offset;
}
