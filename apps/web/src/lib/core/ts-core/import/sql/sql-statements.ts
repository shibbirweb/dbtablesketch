// Splits SQL text into statements of tokens (IM-05), the way each database's own client reads a
// dump: comments, strings, quoted identifiers and PostgreSQL dollar quotes are understood, MySQL
// versioned comments (`/*!40101 ... */`) count as code, `DELIMITER` lines change the statement
// end, psql meta commands (`\connect`) and `COPY ... FROM stdin` data are passed over, and a SQLite
// trigger keeps the `;` inside its body. A SQL Server script is cut at its `GO` lines and, since its
// statements may lack the `;`, before a line that starts the next one.

/** The SQL flavors the importer reads; MariaDB is read with the MySQL rules. */
export type SqlFlavor = "mysql" | "postgresql" | "sqlite" | "sqlserver";

/** The name of the schema that is the diagram's own (null) in each flavor that has one. */
const defaultSchemaNames: Partial<Record<SqlFlavor, string>> = {
  postgresql: "public",
  sqlite: "main",
  sqlserver: "dbo",
};

/** Whether a written schema name is the flavor's default schema, which the diagram leaves out. */
export function isDefaultSchema(flavor: SqlFlavor, schemaName: string): boolean {
  return defaultSchemaNames[flavor] === schemaName.toLowerCase();
}

/** Whether a double-quoted text can be a string: PostgreSQL and SQL Server read it as a name. */
export function readsDoubleQuotedStrings(flavor: SqlFlavor): boolean {
  return flavor === "mysql" || flavor === "sqlite";
}

export type TokenKind =
  /** A bare word: a keyword or an unquoted identifier. */
  | "word"
  /**
   * A quoted identifier (`name`, "name", SQLite's and SQL Server's [name]); in MySQL and SQLite a double-quoted text
   * may also be a string.
   */
  | "quoted"
  /** A string literal; `value` holds the text without quotes and escapes. */
  | "string"
  | "number"
  | "symbol";

export type Token = {
  kind: TokenKind;
  /** The token as written. */
  text: string;
  /** Unquoted and unescaped for `quoted` and `string`, the text itself otherwise. */
  value: string;
  /** The quote character of `quoted` tokens; the prefix of strings such as `b'0'` or `E'a'`. */
  quote: string;
  line: number;
  /** Offsets in the whole input, for taking expressions as written. */
  start: number;
  end: number;
};

export type SqlStatement = { tokens: Token[]; line: number };

const wordStart = /[A-Za-z_\u0080-￿]/;
const wordPart = /[A-Za-z0-9_$\u0080-￿]/;
/** SQL Server's words also hold `@` (variables) and `#` (temporary tables). */
const sqlserverWordStart = /[A-Za-z_@#\u0080-\uffff]/;
const sqlserverWordPart = /[A-Za-z0-9_$@#\u0080-\uffff]/;
const digit = /[0-9]/;
/** The line that ends a batch of SQL Server: `GO`, a count and a comment (`sqlcmd`, SSMS). */
const batchEnd = /go(?:[ \t]+\d+)?[ \t]*(?=[\r\n]|--|\/\*|$)/iy;
/** Words that start a SQL Server statement on a line of its own, without a `;` before it. */
const batchStatementWords = new Set([
  "CREATE",
  "ALTER",
  "DROP",
  "EXEC",
  "EXECUTE",
  "INSERT",
  "BULK",
  "SET",
  "USE",
  "PRINT",
  "DECLARE",
  "GRANT",
  "DENY",
  "COMMIT",
  "IF",
  "ELSE",
  "BEGIN",
  "END",
]);
/** After these, the statement they lead to may follow on the same line. */
const batchControlWords = ["IF", "ELSE", "BEGIN", "END"];
/**
 * What follows a word above that goes on with the statement before it: `ALTER COLUMN` and
 * `DROP CONSTRAINT` of an `ALTER TABLE`, `SET NULL` of a foreign key.
 */
const continuedStatement =
  /(?:(?:ALTER|DROP)\s+(?:COLUMN|CONSTRAINT|PERIOD)\b|SET\s+(?:NULL|DEFAULT)\b|SET\s*\()/iy;
/** Objects of SQL Server whose body runs to the end of its batch, whatever `;` it holds. */
const batchLongObjects = ["PROCEDURE", "PROC", "FUNCTION", "TRIGGER", "VIEW"];
/** The version of a comment no server runs, being above every version (`mariadb-dump` line 1). */
const neverRunVersion = "999999";
const multiCharacterSymbols = ["::", "<=", ">=", "<>", "!=", "||", "->>", "->", ":=", "=>"];

class StatementScanner {
  private position = 0;
  private line = 1;
  private delimiter = ";";
  private insideVersionedComment = false;
  private parenthesisDepth = 0;
  private tokens: Token[] = [];
  readonly statements: SqlStatement[] = [];

  constructor(
    private readonly text: string,
    private readonly flavor: SqlFlavor,
  ) {}

  scan(): SqlStatement[] {
    while (this.position < this.text.length) {
      this.scanNext();
    }
    this.endStatement();
    return this.statements;
  }

  private character(offset = 0): string {
    return this.text[this.position + offset] ?? "";
  }

  private advance(count: number): void {
    for (let step = 0; step < count && this.position < this.text.length; step += 1) {
      if (this.text[this.position] === "\n") {
        this.line += 1;
      }
      this.position += 1;
    }
  }

  private skipToLineEnd(): void {
    while (this.position < this.text.length && this.character() !== "\n") {
      this.position += 1;
    }
  }

  private isAtLineStart(): boolean {
    let back = this.position - 1;
    while (back >= 0 && (this.text[back] === " " || this.text[back] === "\t")) {
      back -= 1;
    }
    return back < 0 || this.text[back] === "\n";
  }

  private endStatement(): void {
    if (this.tokens.length === 0) {
      return;
    }
    const statement = { tokens: this.tokens, line: this.tokens[0]!.line };
    this.statements.push(statement);
    this.tokens = [];
    this.parenthesisDepth = 0;
    if (this.isCopyFromStandardInput(statement.tokens)) {
      this.skipCopyData();
    }
  }

  /**
   * Whether a `;` here belongs to the body of a SQLite trigger. As in the `sqlite3` shell, only the
   * `;` after `; END` ends the trigger, so the `END` of a `CASE` does not.
   */
  private isInsideTrigger(): boolean {
    if (this.flavor !== "sqlite" || !this.isWordAt(0, ["CREATE"])) {
      return false;
    }
    const objectAt = this.isWordAt(1, ["TEMP", "TEMPORARY"]) ? 2 : 1;
    if (!this.isWordAt(objectAt, ["TRIGGER"])) {
      return false;
    }
    const beforeEnd = this.tokens[this.tokens.length - 2];
    const endsBody =
      this.isWordAt(this.tokens.length - 1, ["END"]) &&
      beforeEnd?.kind === "symbol" &&
      beforeEnd.value === ";";
    return !endsBody;
  }

  /** Whether the statement is a SQL Server object whose body runs to the end of its batch. */
  private isInsideBatchLongObject(): boolean {
    if (this.flavor !== "sqlserver" || !this.isWordAt(0, ["CREATE", "ALTER"])) {
      return false;
    }
    const objectAt = this.isWordAt(1, ["OR"]) && this.isWordAt(2, ["ALTER"]) ? 3 : 1;
    return this.isWordAt(objectAt, batchLongObjects);
  }

  /** Whether a SQL Server word at the scan position starts the next statement. */
  private startsBatchStatement(word: string): boolean {
    if (
      this.flavor !== "sqlserver" ||
      this.tokens.length === 0 ||
      this.parenthesisDepth > 0 ||
      !batchStatementWords.has(word.toUpperCase()) ||
      !(this.isWordAt(0, batchControlWords) || this.isAtLineStart()) ||
      this.isInsideBatchLongObject()
    ) {
      return false;
    }
    continuedStatement.lastIndex = this.position;
    return !continuedStatement.test(this.text);
  }

  /** Takes a `GO` line, or a line for `sqlcmd` (`:setvar name value`); false when none is here. */
  private scanBatchLine(): boolean {
    if (this.tokens.length === 0 && this.character() === ":" && /[a-z]/i.test(this.character(1))) {
      this.skipToLineEnd();
      return true;
    }
    batchEnd.lastIndex = this.position;
    const end = batchEnd.exec(this.text);
    if (!end) {
      return false;
    }
    this.advance(end[0].length);
    this.endStatement();
    return true;
  }

  /** Whether the statement's token at `index` is one of these keywords. */
  private isWordAt(index: number, words: readonly string[]): boolean {
    const token = this.tokens[index];
    return token?.kind === "word" && words.includes(token.value.toUpperCase());
  }

  /** PostgreSQL `COPY table (...) FROM stdin;` is followed by data lines up to `\.`. */
  private isCopyFromStandardInput(tokens: Token[]): boolean {
    if (tokens[0]?.kind !== "word" || tokens[0].value.toUpperCase() !== "COPY") {
      return false;
    }
    return tokens.some(
      (token, index) =>
        token.kind === "word" &&
        token.value.toUpperCase() === "FROM" &&
        tokens[index + 1]?.value.toUpperCase() === "STDIN",
    );
  }

  private skipCopyData(): void {
    this.skipToLineEnd();
    while (this.position < this.text.length) {
      this.advance(1);
      const lineStart = this.position;
      this.skipToLineEnd();
      if (this.text.slice(lineStart, this.position).trim() === "\\.") {
        return;
      }
    }
  }

  private scanNext(): void {
    const current = this.character();
    const next = this.character(1);
    if (/\s/.test(current)) {
      this.advance(1);
      return;
    }
    if (this.tokens.length === 0 && this.isAtLineStart()) {
      if (current === "\\") {
        // A psql meta command (`\connect db`, `\restrict key`) runs to the end of its line.
        this.skipToLineEnd();
        return;
      }
      const delimiterLine = /^delimiter[ \t]+(\S+)/i.exec(
        this.text.slice(this.position, this.position + 64),
      );
      if (this.flavor === "mysql" && delimiterLine) {
        this.delimiter = delimiterLine[1]!;
        this.skipToLineEnd();
        return;
      }
    }
    if (this.flavor === "sqlserver" && this.isAtLineStart() && this.scanBatchLine()) {
      return;
    }
    if (
      this.text.startsWith(this.delimiter, this.position) &&
      !this.isInsideTrigger() &&
      !this.isInsideBatchLongObject()
    ) {
      this.advance(this.delimiter.length);
      this.endStatement();
      return;
    }
    if (current === "-" && next === "-") {
      this.skipToLineEnd();
      return;
    }
    if (current === "#" && this.flavor === "mysql") {
      this.skipToLineEnd();
      return;
    }
    if (current === "*" && next === "/" && this.insideVersionedComment) {
      this.insideVersionedComment = false;
      this.advance(2);
      return;
    }
    if (current === "/" && next === "*") {
      this.scanBlockComment();
      return;
    }
    if (current === "'") {
      this.scanString(this.position, "", this.flavor === "mysql");
      return;
    }
    if (current === '"') {
      this.scanQuoted('"', '"');
      return;
    }
    if (current === "`" && this.flavor !== "sqlserver") {
      this.scanQuoted("`", "`");
      return;
    }
    if (current === "[" && (this.flavor === "sqlite" || this.flavor === "sqlserver")) {
      this.scanQuoted("[", "]");
      return;
    }
    if (current === "$" && this.flavor === "postgresql" && this.scanDollarString()) {
      return;
    }
    if (digit.test(current) || (current === "." && digit.test(next))) {
      this.scanNumber();
      return;
    }
    if ((this.flavor === "sqlserver" ? sqlserverWordStart : wordStart).test(current)) {
      this.scanWord();
      return;
    }
    const symbol =
      multiCharacterSymbols.find((candidate) => this.text.startsWith(candidate, this.position)) ??
      current;
    this.push("symbol", this.position, this.position + symbol.length, symbol, "");
  }

  private push(kind: TokenKind, start: number, end: number, value: string, quote: string): void {
    const line = this.line;
    const text = this.text.slice(start, end);
    this.advance(end - this.position);
    if (kind === "symbol" && (value === "(" || value === ")")) {
      this.parenthesisDepth += value === "(" ? 1 : -1;
    }
    this.tokens.push({ kind, text, value, quote, line, start, end });
  }

  private scanBlockComment(): void {
    // MySQL runs the inside of `/*!40101 ... */` and MariaDB of `/*M!100100 ... */`.
    const versioned = /^\/\*M?!(\d*)/.exec(this.text.slice(this.position, this.position + 16));
    if (versioned && versioned[1] !== neverRunVersion && this.flavor === "mysql") {
      this.insideVersionedComment = true;
      this.advance(versioned[0].length);
      return;
    }
    if (this.flavor === "sqlserver" || this.flavor === "postgresql") {
      this.advance(this.nestedCommentEnd() - this.position);
      return;
    }
    const end = this.text.indexOf("*/", this.position + 2);
    this.advance((end === -1 ? this.text.length : end + 2) - this.position);
  }

  /** Where the block comment at the scan position ends; SQL Server's and PostgreSQL's hold others. */
  private nestedCommentEnd(): number {
    const marker = /\/\*|\*\//g;
    marker.lastIndex = this.position;
    let depth = 0;
    for (let found = marker.exec(this.text); found; found = marker.exec(this.text)) {
      depth += found[0] === "/*" ? 1 : -1;
      if (depth === 0) {
        return marker.lastIndex;
      }
    }
    return this.text.length;
  }

  /** A string whose opening quote is at the scan position; `start` includes any prefix (`E`, `b`). */
  private scanString(start: number, prefix: string, backslashEscapes: boolean): void {
    let cursor = this.position + 1;
    let value = "";
    while (cursor < this.text.length) {
      const character = this.text[cursor]!;
      if (character === "\\" && backslashEscapes) {
        value += unescapeBackslash(this.text[cursor + 1] ?? "");
        cursor += 2;
        continue;
      }
      if (character === "'") {
        if (this.text[cursor + 1] === "'") {
          value += "'";
          cursor += 2;
          continue;
        }
        cursor += 1;
        break;
      }
      value += character;
      cursor += 1;
    }
    this.push("string", start, cursor, value, prefix);
  }

  private scanQuoted(open: string, close: string): void {
    let cursor = this.position + 1;
    let value = "";
    const backslashEscapes = open === '"' && this.flavor === "mysql";
    while (cursor < this.text.length) {
      const character = this.text[cursor]!;
      if (character === "\\" && backslashEscapes) {
        value += unescapeBackslash(this.text[cursor + 1] ?? "");
        cursor += 2;
        continue;
      }
      if (character === close) {
        // A `]` cannot be written inside SQLite's `[name]`, so it is never doubled there.
        if (this.text[cursor + 1] === close && !(close === "]" && this.flavor === "sqlite")) {
          value += close;
          cursor += 2;
          continue;
        }
        cursor += 1;
        break;
      }
      value += character;
      cursor += 1;
    }
    this.push("quoted", this.position, cursor, value, open);
  }

  /** PostgreSQL `$tag$ ... $tag$` (function bodies); false when the `$` starts no such string. */
  private scanDollarString(): boolean {
    const opening = /^\$([A-Za-z_][A-Za-z0-9_]*)?\$/.exec(
      this.text.slice(this.position, this.position + 64),
    );
    if (!opening) {
      return false;
    }
    const tag = opening[0];
    const close = this.text.indexOf(tag, this.position + tag.length);
    const end = close === -1 ? this.text.length : close + tag.length;
    this.push(
      "string",
      this.position,
      end,
      this.text.slice(this.position + tag.length, close === -1 ? end : close),
      "$",
    );
    return true;
  }

  private scanNumber(): void {
    const match = /^(0x[0-9a-f]+|(\d+\.?\d*|\.\d+)(e[+-]?\d+)?)/i.exec(
      this.text.slice(this.position, this.position + 64),
    )!;
    this.push("number", this.position, this.position + match[0].length, match[0], "");
  }

  private scanWord(): void {
    const part = this.flavor === "sqlserver" ? sqlserverWordPart : wordPart;
    let cursor = this.position + 1;
    while (cursor < this.text.length && part.test(this.text[cursor]!)) {
      cursor += 1;
    }
    const word = this.text.slice(this.position, cursor);
    if (this.startsBatchStatement(word)) {
      this.endStatement();
    }
    // A prefixed string: E'a\n' (PostgreSQL), b'1', x'ff', N'text' and _utf8mb4'text' (MySQL).
    if (this.text[cursor] === "'" && /^([ebnx]|_[a-z0-9]+)$/i.test(word)) {
      const start = this.position;
      this.advance(cursor - this.position);
      const backslashEscapes = this.flavor === "mysql" || word.toLowerCase() === "e";
      this.scanString(start, word.toLowerCase(), backslashEscapes);
      return;
    }
    this.push("word", this.position, cursor, word, "");
  }
}

function unescapeBackslash(character: string): string {
  switch (character) {
    case "n":
      return "\n";
    case "r":
      return "\r";
    case "t":
      return "\t";
    case "0":
      return "\0";
    case "Z":
      return "\x1a";
    default:
      return character;
  }
}

export function splitStatements(text: string, flavor: SqlFlavor): SqlStatement[] {
  return new StatementScanner(text, flavor).scan();
}
