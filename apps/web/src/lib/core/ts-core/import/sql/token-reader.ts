// Reads the tokens of one statement (or of one part of it) front to back: keywords, names,
// parenthesized lists and expressions as written. The statement parsers build on it.
import { readsDoubleQuotedStrings, type SqlFlavor, type Token } from "./sql-statements";

/** A name as written, with its schema (`public.users`), or null when it has none. */
export type QualifiedName = { schema: string | null; name: string };

export class TokenReader {
  private position = 0;

  constructor(
    readonly tokens: readonly Token[],
    readonly flavor: SqlFlavor,
    /** The whole input, so expressions keep the text as written. */
    private readonly source: string,
  ) {}

  get isAtEnd(): boolean {
    return this.position >= this.tokens.length;
  }

  /** The line of the next token (or of the last one at the end). */
  get line(): number {
    return (this.tokens[this.position] ?? this.tokens[this.tokens.length - 1])?.line ?? 0;
  }

  peek(offset = 0): Token | undefined {
    return this.tokens[this.position + offset];
  }

  next(): Token | undefined {
    const token = this.tokens[this.position];
    this.position += 1;
    return token;
  }

  /** Whether the tokens from here are these keywords, ignoring case. */
  isWord(...words: string[]): boolean {
    return words.every((word, offset) => {
      const token = this.peek(offset);
      return token?.kind === "word" && token.value.toUpperCase() === word;
    });
  }

  /** Whether the next token is one of these keywords. */
  isAnyWord(words: readonly string[]): boolean {
    const token = this.peek();
    return token?.kind === "word" && words.includes(token.value.toUpperCase());
  }

  /** Takes the keywords when they come next; returns whether it did. */
  acceptWords(...words: string[]): boolean {
    if (!this.isWord(...words)) {
      return false;
    }
    this.position += words.length;
    return true;
  }

  isSymbol(symbol: string): boolean {
    const token = this.peek();
    return token?.kind === "symbol" && token.value === symbol;
  }

  acceptSymbol(symbol: string): boolean {
    if (!this.isSymbol(symbol)) {
      return false;
    }
    this.position += 1;
    return true;
  }

  /** Whether the next token can be a name: a word or a quoted identifier. */
  isName(): boolean {
    const token = this.peek();
    return token?.kind === "word" || token?.kind === "quoted";
  }

  /**
   * Reads one identifier. PostgreSQL folds unquoted names to lower case; quoted names and the
   * names of the other flavors are kept as written. Returns null when the next token is not a name.
   */
  readName(): string | null {
    const token = this.peek();
    if (!token || !this.isName()) {
      return null;
    }
    this.position += 1;
    if (token.kind === "quoted") {
      return token.value;
    }
    return this.flavor === "postgresql" ? token.value.toLowerCase() : token.value;
  }

  /** Reads a dotted name (`schema.table.column`) as its parts; empty when none comes next. */
  readNameParts(): string[] {
    const first = this.readName();
    if (first === null) {
      return [];
    }
    const parts = [first];
    while (
      this.isSymbol(".") &&
      (this.peek(1)?.kind === "word" || this.peek(1)?.kind === "quoted")
    ) {
      this.position += 1;
      parts.push(this.readName()!);
    }
    return parts;
  }

  /** Reads `name`, `schema.name` or `database.schema.name` (the last two parts are kept). */
  readQualifiedName(): QualifiedName | null {
    const parts = this.readNameParts();
    if (parts.length === 0) {
      return null;
    }
    return {
      schema: parts.length > 1 ? parts[parts.length - 2]! : null,
      name: parts[parts.length - 1]!,
    };
  }

  /** Reads a string literal (or a double-quoted one, where the flavor has them), or null. */
  readString(): string | null {
    const token = this.peek();
    if (
      token?.kind === "string" ||
      (token?.kind === "quoted" && token.quote === '"' && readsDoubleQuotedStrings(this.flavor))
    ) {
      this.position += 1;
      return token.value;
    }
    return null;
  }

  /**
   * Reads a parenthesized group and returns the tokens inside it, or null when the next token
   * is not `(`. A group left open takes the rest of the tokens.
   */
  readParenthesized(): Token[] | null {
    if (!this.isSymbol("(")) {
      return null;
    }
    const start = this.position + 1;
    let depth = 0;
    while (!this.isAtEnd) {
      const token = this.next()!;
      if (token.kind === "symbol" && (token.value === "(" || token.value === "[")) {
        depth += 1;
      } else if (token.kind === "symbol" && (token.value === ")" || token.value === "]")) {
        depth -= 1;
        if (depth === 0) {
          return this.tokens.slice(start, this.position - 1);
        }
      }
    }
    return this.tokens.slice(start);
  }

  /** Skips one token, or a whole `(...)` or `[...]` group when it starts one. */
  skipOne(): void {
    if (this.readParenthesized() !== null) {
      return;
    }
    if (this.isSymbol("[")) {
      let depth = 0;
      while (!this.isAtEnd) {
        const token = this.next()!;
        if (token.kind === "symbol" && token.value === "[") {
          depth += 1;
        } else if (token.kind === "symbol" && token.value === "]") {
          depth -= 1;
          if (depth === 0) {
            return;
          }
        }
      }
      return;
    }
    this.position += 1;
  }

  /** The tokens from here to the end. */
  rest(): Token[] {
    const rest = this.tokens.slice(this.position);
    this.position = this.tokens.length;
    return rest;
  }

  /**
   * Reads tokens up to (not including) the first top-level token that `isEnd` accepts, keeping
   * parenthesized groups whole.
   */
  readUntil(isEnd: (reader: TokenReader) => boolean): Token[] {
    const start = this.position;
    while (!this.isAtEnd && !isEnd(this)) {
      this.skipOne();
    }
    return this.tokens.slice(start, this.position);
  }

  /** Like `readUntil`, but the first token (or group) is always taken. */
  readExpression(isEnd: (reader: TokenReader) => boolean): Token[] {
    const start = this.position;
    if (!this.isAtEnd) {
      this.skipOne();
    }
    while (!this.isAtEnd && !isEnd(this)) {
      this.skipOne();
    }
    return this.tokens.slice(start, this.position);
  }

  /** Whether the token `distance` places before the next one is a quoted name. */
  isQuotedBefore(distance: number): boolean {
    return this.tokens[this.position - distance]?.kind === "quoted";
  }

  /** Whether the token before the next one is this symbol. */
  followsSymbol(symbol: string): boolean {
    const previous = this.tokens[this.position - 1];
    return previous?.kind === "symbol" && previous.value === symbol;
  }

  /** Whether the token before the next one is this keyword. */
  followsWord(word: string): boolean {
    const previous = this.tokens[this.position - 1];
    return previous?.kind === "word" && previous.value.toUpperCase() === word;
  }

  /** Another reader over some of these tokens. */
  readerFor(tokens: readonly Token[]): TokenReader {
    return new TokenReader(tokens, this.flavor, this.source);
  }

  /** The source text the tokens cover, as written. */
  textOf(tokens: readonly Token[]): string {
    if (tokens.length === 0) {
      return "";
    }
    return this.source.slice(tokens[0]!.start, tokens[tokens.length - 1]!.end).trim();
  }
}

/** Splits tokens at top-level commas (commas inside parentheses stay). */
export function splitAtCommas(tokens: readonly Token[]): Token[][] {
  const parts: Token[][] = [];
  let current: Token[] = [];
  let depth = 0;
  for (const token of tokens) {
    if (token.kind === "symbol" && (token.value === "(" || token.value === "[")) {
      depth += 1;
    } else if (token.kind === "symbol" && (token.value === ")" || token.value === "]")) {
      depth -= 1;
    } else if (token.kind === "symbol" && token.value === "," && depth === 0) {
      parts.push(current);
      current = [];
      continue;
    }
    current.push(token);
  }
  if (current.length > 0 || parts.length > 0) {
    parts.push(current);
  }
  return parts.filter((part) => part.length > 0);
}
