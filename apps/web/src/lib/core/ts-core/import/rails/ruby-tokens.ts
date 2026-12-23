// The words, texts and marks of a Rails `schema.rb` (IM-10), read one at a time and never run. It
// knows the Ruby such a file holds: comments, texts in every form with their escapes, heredocs,
// `%w[]` lists, hash keys, symbols and numbers. What a text with `#{...}` says nobody can know
// without running it, so its value is null. The Rust core's `ruby_tokens.rs` reads the same tokens.
//
// The escapes, percent literals and heredocs are the ones of Ruby's own documentation:
// https://docs.ruby-lang.org/en/master/syntax/literals_rdoc.html
import { CoreFailure } from "../../core-failure";

export type RubyTokenKind =
  /** A word: `create_table`, `ActiveRecord::Schema`, `do`, `true`, `table_exists?`. */
  | "name"
  /** A hash key with its colon: `null:` or `"my key":`. */
  | "key"
  /** `:uuid` or `:"a b"`. */
  | "symbol"
  | "number"
  | "text"
  /** `%w[a b]`: a list of texts. */
  | "words"
  /** `%i[a b]`: a list of symbols. */
  | "symbolWords"
  /** A bracket, an operator or any other character. */
  | "mark"
  /** The end of a line that does not go on, or a `;`. */
  | "lineEnd"
  /** The end of the input. */
  | "inputEnd";

export type RubyToken = {
  kind: RubyTokenKind;
  /** What the token says, without quotes, colons and escapes; null when only running it tells. */
  value: string | null;
  /** The words of `words` and `symbolWords`. */
  words: string[];
  /** Offsets in the whole input. */
  start: number;
  end: number;
};

/** A place in the input: line and column from 1, the column in UTF-16 units, as the editor counts. */
export type RubyPlace = {
  line: number;
  column: number;
  /** How many blanks the line starts with, up to the place. */
  indentation: number;
};

/** Finds the places of offsets that only grow, going over the text once. */
export class RubyPlaceCursor {
  private offset = 0;
  private line = 1;
  private column = 1;
  private indentation = 0;
  private isInIndentation = true;

  constructor(private readonly text: string) {}

  placeOf(offset: number): RubyPlace {
    while (this.offset < offset) {
      const character = this.text[this.offset];
      this.offset += 1;
      if (character === "\n") {
        this.line += 1;
        this.column = 1;
        this.indentation = 0;
        this.isInIndentation = true;
        continue;
      }
      this.column += 1;
      this.isInIndentation &&= character === " " || character === "\t";
      if (this.isInIndentation) {
        this.indentation += 1;
      }
    }
    return { line: this.line, column: this.column, indentation: this.indentation };
  }
}

/** Refuses the input (IM-10.7): `problem` says in words what is wrong with `subject`, which is at `offset`. */
export function rubyFailure(
  text: string,
  offset: number,
  subject: string,
  problem: string,
): CoreFailure {
  const { line, column } = new RubyPlaceCursor(text).placeOf(offset);
  return new CoreFailure(
    "parse_error",
    `${subject} at line ${line}, column ${column} ${problem}, so the Rails schema could not be read`,
    { line, column },
  );
}

const namePattern = /(?:@{1,2}|\$)?[A-Za-z_\u0080-\uffff][\w\u0080-\uffff]*/y;
const nameStart = /[A-Za-z_\u0080-\uffff]/;
const numberPattern =
  /-?(?:0[xXbBoOdD][0-9a-fA-F_]+|[0-9][0-9_]*(?:\.[0-9][0-9_]*)?(?:[eE][+-]?[0-9][0-9_]*)?)/y;
const heredocPattern =
  /<<([-~]?)(?:"([^"\r\n]+)"|'([^'\r\n]+)'|([A-Za-z_\u0080-\uffff][\w\u0080-\uffff]*))/y;
const percentPattern = /%([qQwWiIrxs]?)([^\w\s=\u0080-\uffff])/y;
const longMarks = ["=>", "->", "::", "&.", "&&", "||"];
const closingMarkOf: Record<string, string> = { "(": ")", "[": "]", "{": "}", "<": ">" };
/** Marks a line can end with; after every other mark it goes on. */
const lineEndingMarks = [")", "]", "}", "|"];

const isBlank = (character: string | undefined) =>
  character === " " ||
  character === "\t" ||
  character === "\r" ||
  character === "\f" ||
  character === "\v";

const isDigit = (character: string | undefined) =>
  character !== undefined && character >= "0" && character <= "9";

/** A text or the code of a `#{...}` in it, while its end is looked for. */
type OpenText = {
  /** The bracket that nests in it, or null when it ends as it begins. */
  opening: string | null;
  closing: string;
  isCode: boolean;
  isInterpolated: boolean;
  nestedCount: number;
};

export class RubyTokenReader {
  private position = 0;
  private previous: RubyToken | null = null;
  /** Where the line after the current line's heredocs starts, once it has one. */
  private afterHeredocs = 0;
  /** Where the last heredoc read so far ends, its closing word included. */
  lastHeredocEnd = 0;

  constructor(private readonly text: string) {
    this.skipSpecialLines();
  }

  /** The next token; an inputEnd again and again once the input is read. */
  next(): RubyToken {
    const spaceStart = this.position;
    const lineEnd = this.skipSpace();
    this.previous =
      lineEnd !== null && !this.lineGoesOn()
        ? { kind: "lineEnd", value: null, words: [], start: lineEnd, end: lineEnd }
        : this.readToken(this.position > spaceStart);
    return this.previous;
  }

  /** Passes over blanks, comments and line ends; the offset of the first line end, if any. */
  private skipSpace(): number | null {
    let firstLineEnd: number | null = null;
    while (this.position < this.text.length) {
      const character = this.text[this.position];
      if (isBlank(character)) {
        this.position += 1;
      } else if (character === "\n") {
        firstLineEnd ??= this.position;
        this.startNextLine();
      } else if (character === "#") {
        this.position = this.lineEndFrom(this.position);
      } else if (character === "\\" && this.isLineEnd(this.position + 1)) {
        this.position = this.lineEndFrom(this.position);
        this.startNextLine();
      } else {
        break;
      }
    }
    return firstLineEnd;
  }

  /** Goes from a line end to the next line, past the heredocs that stand between. */
  private startNextLine(): void {
    this.position = Math.max(this.position + 1, this.afterHeredocs);
    this.skipSpecialLines();
  }

  /** At a line's start: passes over =begin comment blocks, and over all that follows __END__. */
  private skipSpecialLines(): void {
    while (
      this.text.startsWith("=begin", this.position) &&
      (isBlank(this.text[this.position + 6]) || this.isLineEnd(this.position + 6))
    ) {
      const lastLine = this.text.indexOf("\n=end", this.position);
      this.position =
        lastLine === -1
          ? this.text.length
          : Math.min(this.lineEndFrom(lastLine + 1) + 1, this.text.length);
    }
    if (this.text.startsWith("__END__", this.position) && this.isLineEnd(this.position + 7)) {
      this.position = this.text.length;
    }
  }

  /** Whether a line, or the input, ends at the offset. */
  private isLineEnd(offset: number): boolean {
    return offset >= this.text.length || /^\r?\n/.test(this.text.slice(offset, offset + 2));
  }

  private lineEndFrom(offset: number): number {
    const lineEnd = this.text.indexOf("\n", offset);
    return lineEnd === -1 ? this.text.length : lineEnd;
  }

  /** Whether the statement goes on after a line end: what stands before or after it says so. */
  private lineGoesOn(): boolean {
    const { previous, text, position } = this;
    if (previous === null || previous.kind === "lineEnd" || previous.kind === "key") {
      return true;
    }
    if (previous.kind === "mark" && !lineEndingMarks.includes(previous.value!)) {
      return true;
    }
    return (
      (text[position] === "." && text[position + 1] !== ".") || text.startsWith("&.", position)
    );
  }

  /**
   * Whether a mark that means two things (a minus, a percent sign, a slash) starts a value here:
   * after a word, only when it stands apart from the word and not from what follows.
   */
  private startsValue(hasSpaceBefore: boolean, markLength: number): boolean {
    const { previous } = this;
    if (previous === null) {
      return true;
    }
    if (previous.kind === "name") {
      const after = this.text[this.position + markLength];
      return hasSpaceBefore && !isBlank(after) && after !== "\n";
    }
    return (
      previous.kind === "lineEnd" ||
      previous.kind === "key" ||
      (previous.kind === "mark" && ![")", "]", "}"].includes(previous.value!))
    );
  }

  private match(pattern: RegExp): RegExpExecArray | null {
    pattern.lastIndex = this.position;
    return pattern.exec(this.text);
  }

  private readToken(hasSpaceBefore: boolean): RubyToken {
    const start = this.position;
    const token = (kind: RubyTokenKind, value: string | null, words: string[] = []): RubyToken => ({
      kind,
      value,
      words,
      start,
      end: this.position,
    });
    const character = this.text[start];
    if (character === undefined) {
      return token("inputEnd", null);
    }
    if (character === '"' || character === "'") {
      const value = this.readQuoted(start);
      return token(this.passesKeyColon() ? "key" : "text", value);
    }
    const name = this.match(namePattern);
    if (name !== null) {
      return this.readName(name[0], token);
    }
    if (isDigit(character) || (character === "-" && this.startsValue(hasSpaceBefore, 1))) {
      const number = this.match(numberPattern);
      if (number !== null) {
        this.position += number[0].length;
        return token("number", number[0]);
      }
    }
    if (character === ":") {
      const after = this.text[start + 1] ?? "";
      if (after === '"' || after === "'") {
        this.position += 1;
        return token("symbol", this.readQuoted(start));
      }
      if (nameStart.test(after)) {
        this.position += 1;
        this.position += this.match(namePattern)![0].length;
        this.passesNameEnding();
        return token("symbol", this.text.slice(start + 1, this.position));
      }
    }
    if (character === "<" && this.startsValue(hasSpaceBefore, 2)) {
      const heredoc = this.match(heredocPattern);
      if (heredoc !== null) {
        this.position += heredoc[0].length;
        return token("text", this.readHeredoc(start, heredoc));
      }
    }
    if (character === "%" && this.startsValue(hasSpaceBefore, 1)) {
      const percent = this.match(percentPattern);
      if (percent !== null) {
        this.position += percent[0].length;
        return this.readPercentLiteral(start, percent[1]!, percent[2]!, token);
      }
    }
    if (character === "`" || (character === "/" && this.startsValue(hasSpaceBefore, 1))) {
      this.position += 1;
      this.passText(start, null, character, true);
      return token("text", null);
    }
    const mark = longMarks.find((longMark) => this.text.startsWith(longMark, start)) ?? character;
    this.position += mark.length;
    return mark === ";" ? token("lineEnd", null) : token("mark", mark);
  }

  private readName(
    firstWord: string,
    token: (kind: RubyTokenKind, value: string) => RubyToken,
  ): RubyToken {
    const start = this.position;
    this.position += firstWord.length;
    while (
      this.text.startsWith("::", this.position) &&
      nameStart.test(this.text[this.position + 2] ?? "")
    ) {
      this.position += 2;
      this.position += this.match(namePattern)![0].length;
    }
    this.passesNameEnding();
    const name = this.text.slice(start, this.position);
    return token(this.passesKeyColon() ? "key" : "name", name);
  }

  /** Passes over the ? or ! a method's name can end with; the one of ?= and != is an operator's. */
  private passesNameEnding(): void {
    const character = this.text[this.position];
    if ((character === "?" || character === "!") && this.text[this.position + 1] !== "=") {
      this.position += 1;
    }
  }

  /** Passes over the colon that makes a word or a text a hash key. */
  private passesKeyColon(): boolean {
    const isKey = this.text[this.position] === ":" && this.text[this.position + 1] !== ":";
    if (isKey) {
      this.position += 1;
    }
    return isKey;
  }

  /** Reads the text whose quote is at the position; start is where its token starts. */
  private readQuoted(start: number): string | null {
    const quote = this.text[this.position]!;
    this.position += 1;
    const content = this.passText(start, null, quote, quote === '"');
    return quote === '"' ? doubleQuotedValue(content) : singleQuotedValue(content, quote, quote);
  }

  /**
   * Goes past the closing mark of a text whose content starts at the position, and gives the
   * content as written. Texts inside a #{...} are passed over whole, whatever they hold.
   */
  private passText(
    start: number,
    opening: string | null,
    closing: string,
    isInterpolated: boolean,
  ): string {
    const contentStart = this.position;
    const openTexts: OpenText[] = [
      { opening, closing, isCode: false, isInterpolated, nestedCount: 0 },
    ];
    while (this.position < this.text.length) {
      const character = this.text[this.position]!;
      const openText = openTexts[openTexts.length - 1]!;
      this.position += 1;
      if (character === "\\" && !openText.isCode) {
        this.position += 1;
      } else if (character === openText.closing) {
        if (openText.nestedCount > 0) {
          openText.nestedCount -= 1;
          continue;
        }
        openTexts.pop();
        if (openTexts.length === 0) {
          return withPlainLineEnds(this.text.slice(contentStart, this.position - 1));
        }
      } else if (character === openText.opening) {
        openText.nestedCount += 1;
      } else if (openText.isCode && ['"', "'", "`"].includes(character)) {
        openTexts.push({
          opening: null,
          closing: character,
          isCode: false,
          isInterpolated: character !== "'",
          nestedCount: 0,
        });
      } else if (openText.isInterpolated && character === "#" && this.text[this.position] === "{") {
        this.position += 1;
        openTexts.push({
          opening: "{",
          closing: "}",
          isCode: true,
          isInterpolated: false,
          nestedCount: 0,
        });
      }
    }
    throw rubyFailure(this.text, start, "The text", "never ends");
  }

  private readHeredoc(start: number, heredoc: RegExpExecArray): string | null {
    const [, indentationMark, doubleQuotedWord, singleQuotedWord, bareWord] = heredoc;
    const closingWord = doubleQuotedWord ?? singleQuotedWord ?? bareWord!;
    let lineStart =
      this.afterHeredocs > this.position ? this.afterHeredocs : this.lineEndFrom(this.position) + 1;
    const lines: string[] = [];
    while (lineStart < this.text.length) {
      const lineEnd = this.lineEndFrom(lineStart);
      const line = this.text.slice(lineStart, lineEnd).replace(/\r$/, "");
      if ((indentationMark === "" ? line : line.replace(/^[ \t]+/, "")) === closingWord) {
        this.afterHeredocs = lineEnd + 1;
        this.lastHeredocEnd = lineEnd;
        const content = (indentationMark === "~" ? withoutIndentation(lines) : lines)
          .map((contentLine) => contentLine + "\n")
          .join("");
        return singleQuotedWord === undefined ? doubleQuotedValue(content) : content;
      }
      lines.push(line);
      lineStart = lineEnd + 1;
    }
    throw rubyFailure(this.text, start, "The text", "never ends");
  }

  /** Reads %q(...), %w[...] and their kind, from after their opening mark. */
  private readPercentLiteral(
    start: number,
    letter: string,
    opening: string,
    token: (kind: RubyTokenKind, value: string | null, words?: string[]) => RubyToken,
  ): RubyToken {
    const closing = closingMarkOf[opening];
    const isInterpolated = !["q", "w", "i", "s"].includes(letter);
    const content = this.passText(
      start,
      closing === undefined ? null : opening,
      closing ?? opening,
      isInterpolated,
    );
    switch (letter) {
      case "q":
      case "s":
        return token(
          letter === "q" ? "text" : "symbol",
          singleQuotedValue(content, opening, closing ?? opening),
        );
      case "w":
      case "W":
      case "i":
      case "I": {
        const kind = letter.toLowerCase() === "w" ? "words" : "symbolWords";
        // Escapes in a list of words are rare enough to leave them unread.
        return content.includes("\\") || (isInterpolated && content.includes("#"))
          ? token(kind, null)
          : token(
              kind,
              content,
              content.split(/[ \t\r\n\f\v]+/).filter((word) => word !== ""),
            );
      }
      case "":
      case "Q":
        return token("text", doubleQuotedValue(content));
      default:
        return token("text", null);
    }
  }
}

/** Ruby reads a Windows line end in a text as a plain one. */
function withPlainLineEnds(content: string): string {
  return content.includes("\r") ? content.replaceAll("\r\n", "\n") : content;
}

/** The value of a text in single quotes: only its marks and a backslash can be escaped. */
function singleQuotedValue(content: string, opening: string, closing: string): string {
  return content.replace(/\\([^])/g, (written, character: string) =>
    character === "\\" || character === opening || character === closing ? character : written,
  );
}

const simpleEscapes: Record<string, string> = {
  n: "\n",
  t: "\t",
  r: "\r",
  s: " ",
  e: "\x1b",
  a: "\x07",
  b: "\b",
  f: "\f",
  v: "\v",
  "\n": "",
};

/** An escape by number: \u00e9, \u{1f600 41}, \x41, \101; a \u or \x without digits says nothing. */
const numberedEscape =
  /u(?:([0-9a-fA-F]{4})|\{[ \t]*([0-9a-fA-F]{1,6}(?:[ \t]+[0-9a-fA-F]{1,6})*)[ \t]*\})|x([0-9a-fA-F]{1,2})|([0-7]{1,3})/y;

/** The value of a text in double quotes, or null when it holds a #{...} or an unreadable escape. */
function doubleQuotedValue(content: string): string | null {
  if (
    /#(?:\{|@{1,2}[A-Za-z_\u0080-\uffff]|\$[A-Za-z_\u0080-\uffff])/.test(withoutEscapes(content))
  ) {
    return null;
  }
  if (!content.includes("\\")) {
    return content;
  }
  let value = "";
  /** Bytes written one by one (\xC3\xA9), which make letters only together. */
  let bytes: number[] = [];
  let position = 0;
  const add = (text: string): boolean => {
    if (bytes.length > 0) {
      try {
        value += new TextDecoder("utf-8", { fatal: true, ignoreBOM: true }).decode(
          new Uint8Array(bytes),
        );
      } catch {
        return false;
      }
      bytes = [];
    }
    value += text;
    return true;
  };
  while (position < content.length) {
    const backslash = content.indexOf("\\", position);
    if (backslash === -1) {
      break;
    }
    if (backslash > position && !add(content.slice(position, backslash))) {
      return null;
    }
    const character = String.fromCodePoint(content.codePointAt(backslash + 1)!);
    position = backslash + 1 + character.length;
    if (/[ux0-7]/.test(character)) {
      numberedEscape.lastIndex = backslash + 1;
      const escape = numberedEscape.exec(content);
      if (escape === null) {
        return null;
      }
      position = numberedEscape.lastIndex;
      const [, fourDigits, codePoints, hexByte, octalByte] = escape;
      if (hexByte !== undefined || octalByte !== undefined) {
        bytes.push(
          hexByte === undefined
            ? Number.parseInt(octalByte!, 8) & 0xff
            : Number.parseInt(hexByte, 16),
        );
        continue;
      }
      const numbers = (fourDigits ?? codePoints!)
        .split(/[ \t]+/)
        .map((digits) => Number.parseInt(digits, 16));
      const areCharacters = numbers.every(
        (number) => number <= 0x10ffff && (number < 0xd800 || number > 0xdfff),
      );
      if (!areCharacters || !add(numbers.map((number) => String.fromCodePoint(number)).join(""))) {
        return null;
      }
    } else if (/[cCM]/.test(character) || !add(simpleEscapes[character] ?? character)) {
      return null;
    }
  }
  return add(content.slice(position)) ? value : null;
}

/** The content with every escaped character left out, so an escaped # starts nothing. */
function withoutEscapes(content: string): string {
  return content.includes("\\") ? content.replace(/\\[^]/g, "\\") : content;
}

/** The lines of a <<~ heredoc without the blanks every line with words starts with; a tab goes to
 * the next multiple of 8. */
function withoutIndentation(lines: string[]): string[] {
  const widthAfter = (width: number, character: string) =>
    character === "\t" ? (Math.floor(width / 8) + 1) * 8 : width + 1;
  let sharedWidth = Infinity;
  for (const line of lines) {
    const blanks = /^[ \t]*/.exec(line)![0];
    if (blanks.length < line.length) {
      sharedWidth = Math.min(sharedWidth, [...blanks].reduce(widthAfter, 0));
    }
  }
  return lines.map((line) => {
    let width = 0;
    let position = 0;
    while (position < line.length && (line[position] === " " || line[position] === "\t")) {
      width = widthAfter(width, line[position]!);
      if (width > sharedWidth) {
        break;
      }
      position += 1;
    }
    return line.slice(position);
  });
}
