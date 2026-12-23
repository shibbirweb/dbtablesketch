// A Rails `schema.rb` as the list of calls it makes (IM-10): each with its arguments, its block and
// its lines. The file is never run: a value that is not written out is `unknown` with its source,
// Ruby that is no plain call (a constant, an `if` with its `end`) is one call named by its first
// word, and text whose shape cannot be followed is refused with its place (IM-10.7). The Rust
// core's `ruby_calls.rs` gives the same calls for the shared cases in
// `packages/core-protocol/fixtures/rails-calls/`.
import { RubyPlaceCursor, rubyFailure, RubyTokenReader, type RubyToken } from "./ruby-tokens";

export type RubyValue =
  | { kind: "text"; value: string }
  | { kind: "symbol"; value: string }
  /** A number as written: `1.50` stays `1.50`. */
  | { kind: "number"; value: string }
  | { kind: "boolean"; value: boolean }
  | { kind: "nil" }
  | { kind: "list"; values: RubyValue[] }
  | { kind: "pairs"; pairs: RubyPair[] }
  /** `-> { "now()" }`: the text it gives. */
  | { kind: "lambda"; text: string }
  /** Anything else, as written. */
  | { kind: "unknown"; source: string };

export type RubyPair = { key: string; value: RubyValue };

export type RubyBlock = {
  /** The first name between the `|`, such as `t`. */
  parameter: string | null;
  calls: RubyCall[];
};

export type RubyCall = {
  /** The word before the dot. */
  receiver: string | null;
  name: string;
  /** The values without a key. */
  arguments: RubyValue[];
  /** The values with a key, in order. */
  options: RubyPair[];
  block: RubyBlock | null;
  /** Where its first word is, from 1; the column in UTF-16 units. */
  line: number;
  column: number;
  /** The line it ends on, its block and its heredocs included. */
  last_line: number;
};

/** How deep blocks and brackets may stand in each other before the input is refused. */
const deepestNesting = 100;

/** Words that open something an `end` closes wherever they stand. */
const wordsWithEnd = ["begin", "case", "class", "def", "module", "for"];
/** Words that take an `end` where a value or a statement starts, and none after one. */
const conditionWords = ["if", "unless", "while", "until"];
/** Of all these, the ones whose line can have a `do` that takes no `end` of its own. */
const loopWords = ["while", "until", "for"];
/** Words after which a new value or statement starts. */
const wordsBeforeValue = ["and", "do", "else", "ensure", "not", "or", "return", "then"];
/** Words that follow a finished value or call, so none is an argument. */
const wordsAfterValue = [...conditionWords, "and", "do", "end", "or", "rescue", "then"];
const closingMarks = [")", "]", "}"];
const closingOf: Record<string, string> = { "(": ")", "[": "]", "{": "}" };

type Opening = {
  /** The word or bracket as written. */
  text: string;
  start: number;
  /** What closes it: `end` or a bracket. */
  closing: string;
  /** Whether a `do` on its line belongs to it (`while x do`). */
  awaitsDo: boolean;
};

/** Where a value ends, besides at a closing bracket or an `end` that is not its own. */
type ValueEnd = {
  /** In brackets a value goes on over line ends and nothing follows it but a comma. */
  isInBrackets: boolean;
  /** Whether `=>` ends it, being a key. */
  endsAtArrow: boolean;
};

const isMark = (token: RubyToken, mark: string) => token.kind === "mark" && token.value === mark;
const isWord = (token: RubyToken, word: string) => token.kind === "name" && token.value === word;
const isOneOf = (token: RubyToken, kind: "mark" | "name", values: string[]) =>
  token.kind === kind && values.includes(token.value!);
const isLineEnd = (token: RubyToken) => token.kind === "lineEnd" || token.kind === "inputEnd";
const isClosing = (token: RubyToken) =>
  isOneOf(token, "mark", closingMarks) || isWord(token, "end");

/** Whether the token can end a value, so an `if` after it is a condition on it. */
const endsValue = (token: RubyToken | null) =>
  token !== null &&
  (token.kind === "mark"
    ? closingMarks.includes(token.value!)
    : token.kind === "name"
      ? !wordsBeforeValue.includes(token.value!)
      : token.kind !== "key" && token.kind !== "lineEnd");

/** Reads the calls of the input; fails with `parse_error` (`line` and `column` in its details). */
export function readRubyCalls(input: string): RubyCall[] {
  return new RubyCallReader(input.replace(/^\uFEFF/, "")).readAll();
}

class RubyCallReader {
  private readonly tokens: RubyTokenReader;
  /** The next token, once looked at. */
  private upcoming: RubyToken | null = null;
  /** The last token taken, line ends included. */
  private previous: RubyToken | null = null;
  /** Where the last token taken ends, line ends left out. */
  private lastEnd = 0;
  private depth = 0;
  private readonly starts: RubyPlaceCursor;
  private readonly ends: RubyPlaceCursor;
  /**
   * The first `do` whose `end` stands further left than its own line: that `end` was meant for a
   * block around it, so this is the `do` that lacks one.
   */
  private misalignedDo: number | null = null;

  constructor(private readonly text: string) {
    this.tokens = new RubyTokenReader(text);
    this.starts = new RubyPlaceCursor(text);
    this.ends = new RubyPlaceCursor(text);
  }

  readAll(): RubyCall[] {
    const calls = this.readStatements();
    const after = this.peek();
    if (after.kind !== "inputEnd") {
      throw rubyFailure(this.text, after.start, `The \`${after.value}\``, "closes nothing");
    }
    return calls;
  }

  private peek(): RubyToken {
    this.upcoming ??= this.tokens.next();
    return this.upcoming;
  }

  private take(): RubyToken {
    const token = this.peek();
    this.upcoming = null;
    this.previous = token;
    if (!isLineEnd(token)) {
      this.lastEnd = token.end;
    }
    return token;
  }

  private takeMark(mark: string): boolean {
    const isNext = isMark(this.peek(), mark);
    if (isNext) {
      this.take();
    }
    return isNext;
  }

  private skipLineEnds(): void {
    while (this.peek().kind === "lineEnd") {
      this.take();
    }
  }

  private checkDepth(depth: number, start: number): void {
    if (depth > deepestNesting) {
      throw rubyFailure(
        this.text,
        start,
        "The code",
        `is nested more than ${deepestNesting} levels deep`,
      );
    }
  }

  private unclosed({ text, start, closing }: Omit<Opening, "awaitsDo">) {
    return closing === "end"
      ? rubyFailure(
          this.text,
          this.misalignedDo ?? start,
          `The \`${this.misalignedDo === null ? text : "do"}\``,
          "has no `end`",
        )
      : rubyFailure(this.text, start, `The \`${text}\``, "is never closed");
  }

  /** Reads statements up to the input's end or whatever closes the block around them. */
  private readStatements(): RubyCall[] {
    const calls: RubyCall[] = [];
    for (;;) {
      this.skipLineEnds();
      const token = this.peek();
      if (token.kind === "inputEnd" || isClosing(token)) {
        return calls;
      }
      calls.push(this.readStatement(token));
    }
  }

  private readStatement(first: RubyToken): RubyCall {
    const { line, column, indentation } = this.starts.placeOf(first.start);
    const parts = this.readCallParts(first, indentation);
    if (parts !== null && isOneOf(this.peek(), "name", [...conditionWords, "rescue"])) {
      this.skipRuby();
    }
    const isWholeCall = parts !== null && (isLineEnd(this.peek()) || isClosing(this.peek()));
    if (!isWholeCall) {
      this.skipRuby();
    }
    const lastLine = this.ends.placeOf(Math.max(this.lastEnd, this.tokens.lastHeredocEnd)).line;
    return {
      ...(isWholeCall
        ? parts
        : {
            receiver: null,
            name: this.text.slice(first.start, first.end),
            arguments: [],
            options: [],
            block: null,
          }),
      line,
      column,
      last_line: lastLine,
    };
  }

  /** Reads a call up to the end of its block; null at the first thing no plain call has. */
  private readCallParts(
    first: RubyToken,
    indentation: number,
  ): Omit<RubyCall, "line" | "column" | "last_line"> | null {
    if (
      first.kind !== "name" ||
      [...wordsWithEnd, ...wordsAfterValue, ...wordsBeforeValue].includes(first.value!)
    ) {
      return null;
    }
    let name = this.take();
    let receiver: string | null = null;
    // The version of `ActiveRecord::Schema[8.1]` says nothing the schema needs.
    const hasIndex = this.isAdjacentMark("[");
    if (hasIndex) {
      this.readBrackets(this.take());
    }
    if (this.takeMark(".") || this.takeMark("&.")) {
      if (this.peek().kind !== "name") {
        return null;
      }
      receiver = first.value;
      name = this.take();
    } else if (hasIndex) {
      return null;
    }
    const isInParentheses = this.isAdjacentMark("(");
    const values = isInParentheses
      ? this.readBrackets(this.take())
      : this.startsArgument(this.peek())
        ? this.readArguments()
        : { arguments: [], options: [] };
    const hasBareArguments =
      !isInParentheses && values.arguments.length + values.options.length > 0;
    const opening = this.peek();
    const hasBlock = isWord(opening, "do") || (isMark(opening, "{") && !hasBareArguments);
    return {
      receiver,
      name: name.value!,
      ...values,
      block: hasBlock ? this.readBlock(this.take(), indentation) : null,
    };
  }

  /** Whether the mark comes next without a space, as an index or a call's parentheses do. */
  private isAdjacentMark(mark: string): boolean {
    const token = this.peek();
    return isMark(token, mark) && token.start === this.lastEnd;
  }

  private startsArgument(token: RubyToken): boolean {
    switch (token.kind) {
      case "lineEnd":
      case "inputEnd":
        return false;
      case "name":
        return !wordsAfterValue.includes(token.value!);
      case "mark":
        return (
          ["->", "("].includes(token.value!) || (token.value === "[" && !this.isAdjacentMark("["))
        );
      default:
        return true;
    }
  }

  private readBlock(opening: RubyToken, indentation: number): RubyBlock {
    this.depth += 1;
    this.checkDepth(this.depth, opening.start);
    let parameter: string | null = null;
    if (!this.takeMark("||") && this.takeMark("|")) {
      while (!isLineEnd(this.peek()) && !this.takeMark("|")) {
        const token = this.take();
        if (token.kind === "name") {
          parameter ??= token.value;
        }
      }
    }
    const calls = this.readStatements();
    const closing = this.peek();
    const isDo = opening.value === "do";
    if (isDo ? !isWord(closing, "end") : !isMark(closing, "}")) {
      throw this.unclosed({
        text: opening.value!,
        start: opening.start,
        closing: isDo ? "end" : "}",
      });
    }
    if (isDo && this.starts.placeOf(closing.start).indentation < indentation) {
      this.misalignedDo ??= opening.start;
    }
    this.take();
    this.depth -= 1;
    return { parameter, calls };
  }

  /** Reads values between commas up to the end of the statement. */
  private readArguments(): Pick<RubyCall, "arguments" | "options"> {
    const values: Pick<RubyCall, "arguments" | "options"> = { arguments: [], options: [] };
    do {
      this.readArgument(values, false);
    } while (this.takeMark(","));
    return values;
  }

  /** Reads values between commas up to the bracket that closes the one just taken. */
  private readBrackets(opening: RubyToken): Pick<RubyCall, "arguments" | "options"> {
    this.depth += 1;
    this.checkDepth(this.depth, opening.start);
    const closing = closingOf[opening.value!]!;
    const values: Pick<RubyCall, "arguments" | "options"> = { arguments: [], options: [] };
    this.skipLineEnds();
    while (!this.takeMark(closing)) {
      this.readArgument(values, true);
      this.skipLineEnds();
      if (this.takeMark(",")) {
        this.skipLineEnds();
      } else if (!isMark(this.peek(), closing)) {
        throw this.unclosed({ text: opening.value!, start: opening.start, closing });
      }
    }
    this.depth -= 1;
    return values;
  }

  /** Reads one value, or one `key: value` or `:key => value`, into the values. */
  private readArgument(
    values: Pick<RubyCall, "arguments" | "options">,
    isInBrackets: boolean,
  ): void {
    const first = this.peek();
    if (first.kind === "key") {
      this.take();
      const key = first.value ?? this.text.slice(first.start, first.end - 1);
      values.options.push({ key, value: this.readValue({ isInBrackets, endsAtArrow: false }) });
      return;
    }
    const value = this.readValue({ isInBrackets, endsAtArrow: true });
    if (!isMark(this.peek(), "=>")) {
      values.arguments.push(value);
      return;
    }
    const key =
      value.kind === "text" || value.kind === "symbol"
        ? value.value
        : this.text.slice(first.start, Math.max(first.start, this.lastEnd));
    this.take();
    values.options.push({ key, value: this.readValue({ isInBrackets, endsAtArrow: false }) });
  }

  private readValue(end: ValueEnd): RubyValue {
    const { start } = this.peek();
    const openings: Opening[] = [];
    const value = this.readWrittenValue(openings);
    if (value !== null && openings.length === 0) {
      if (end.isInBrackets) {
        this.skipLineEnds();
      }
      if (this.isValueEnd(this.peek(), end)) {
        return value;
      }
    }
    this.skipRuby(end, openings);
    return { kind: "unknown", source: this.text.slice(start, Math.max(start, this.lastEnd)) };
  }

  /**
   * Reads a value that is written out; null when what comes next is none. Brackets it took and
   * could not finish are left in `openings`.
   */
  private readWrittenValue(openings: Opening[]): RubyValue | null {
    const token = this.peek();
    const { kind, value, words } = token;
    switch (kind) {
      case "text":
      case "symbol":
      case "number":
        this.take();
        return value === null ? null : { kind, value };
      case "words":
      case "symbolWords": {
        this.take();
        const wordKind = kind === "words" ? "text" : "symbol";
        return value === null
          ? null
          : { kind: "list", values: words.map((word) => ({ kind: wordKind, value: word })) };
      }
      case "name":
        if (value === "true" || value === "false") {
          this.take();
          return { kind: "boolean", value: value === "true" };
        }
        if (value === "nil") {
          this.take();
          return { kind: "nil" };
        }
        return null;
      case "mark":
        break;
      default:
        return null;
    }
    if (value === "->") {
      this.take();
      return this.readLambda(openings);
    }
    if (value === "[") {
      const { arguments: values, options } = this.readBrackets(this.take());
      return {
        kind: "list",
        values: options.length === 0 ? values : [...values, { kind: "pairs", pairs: options }],
      };
    }
    if (value === "{") {
      const { arguments: values, options } = this.readBrackets(this.take());
      return values.length === 0 ? { kind: "pairs", pairs: options } : null;
    }
    if (value === "(") {
      const { arguments: values, options } = this.readBrackets(this.take());
      return values.length === 1 && options.length === 0 ? values[0]! : null;
    }
    return null;
  }

  private readLambda(openings: Opening[]): RubyValue | null {
    if (!isMark(this.peek(), "{")) {
      return null;
    }
    this.open(this.take(), openings);
    this.skipLineEnds();
    const { kind, value } = this.peek();
    if (kind !== "text") {
      return null;
    }
    this.take();
    this.skipLineEnds();
    if (value === null || !this.takeMark("}")) {
      return null;
    }
    openings.pop();
    return { kind: "lambda", text: value };
  }

  private isValueEnd(token: RubyToken, { isInBrackets, endsAtArrow }: ValueEnd): boolean {
    if (isMark(token, ",") || isClosing(token) || token.kind === "inputEnd") {
      return true;
    }
    if (isMark(token, "=>")) {
      return endsAtArrow;
    }
    if (isInBrackets) {
      return false;
    }
    return (
      token.kind === "lineEnd" ||
      (isWord(token, "do") && !(this.previous !== null && isMark(this.previous, "->"))) ||
      (isOneOf(token, "name", [...conditionWords, "rescue"]) && endsValue(this.previous))
    );
  }

  private open(token: RubyToken, openings: Opening[]): void {
    const text = token.value!;
    openings.push({
      text,
      start: token.start,
      closing: token.kind === "mark" ? closingOf[text]! : "end",
      awaitsDo: token.kind === "name" && loopWords.includes(text),
    });
    this.checkDepth(this.depth + openings.length, token.start);
  }

  /** Whether the token opens something here, where `openings` are open. */
  private opens(token: RubyToken, openings: Opening[]): boolean {
    if (token.kind === "mark") {
      return token.value! in closingOf;
    }
    if (token.kind !== "name" || this.followsDot()) {
      return false;
    }
    const innermost = openings.at(-1);
    if (token.value === "do" && innermost?.awaitsDo === true) {
      innermost.awaitsDo = false;
      return false;
    }
    return (
      token.value === "do" ||
      wordsWithEnd.includes(token.value!) ||
      (conditionWords.includes(token.value!) && !endsValue(this.previous))
    );
  }

  private followsDot(): boolean {
    return this.previous !== null && isOneOf(this.previous, "mark", [".", "&."]);
  }

  /**
   * Passes over Ruby that is not read, everything it opens with its end: up to where a value ends,
   * or to the end of the statement when no `end` is given.
   */
  private skipRuby(end: ValueEnd | null = null, openings: Opening[] = []): void {
    for (;;) {
      const token = this.peek();
      const innermost = openings.at(-1);
      if (innermost === undefined) {
        const isEnd =
          end === null
            ? isLineEnd(token) || (isClosing(token) && !this.followsDot())
            : this.isValueEnd(token, end) && !(token.kind === "name" && this.followsDot());
        if (isEnd) {
          return;
        }
      } else if (token.kind === "inputEnd") {
        throw this.unclosed(innermost);
      } else if (isClosing(token) && !(token.kind === "name" && this.followsDot())) {
        if (token.value !== innermost.closing) {
          throw this.unclosed(innermost);
        }
        openings.pop();
        this.take();
        continue;
      } else if (token.kind === "lineEnd") {
        innermost.awaitsDo = false;
      }
      if (this.opens(token, openings)) {
        this.open(token, openings);
      }
      this.take();
    }
  }
}
