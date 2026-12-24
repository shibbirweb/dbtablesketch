// The column names in a check's expression (CO-20.6): they follow a renamed column, and one the
// table does not have is a warning. The expression is a person's text in their database's SQL, so a
// small reader finds its names and leaves strings, comments, functions, types and keywords alone.
// When in doubt a word is no column: it is neither changed nor listed. The Rust core does the same
// (crates/dbtablesketch-core/src/operations/check_expressions.rs).
import type { Column, Diagram, Table } from "@dbtablesketch/core-protocol";

import {
  mariadbReservedWords,
  mysqlAndMariadbReservedWords,
  mysqlReservedWords,
} from "../mysql-reserved-words";
import { isPostgresqlReservedWord, quotePostgresqlName } from "../postgresql-names";
import { wordsNeedingQuotes } from "../sqlite-reserved-words";
import { sqlserverReservedWords } from "../sqlserver-reserved-words";
import { findCatalogType } from "../type-catalog";
import type { OperationContext } from "./operation-context";

type Dialect = Diagram["dialect"];

function wordSet(words: string): ReadonlySet<string> {
  return new Set(words.split(" "));
}

/** Operators some dialects do not reserve; a bare one is never read as a column. */
const operatorWords = wordSet("between escape glob ilike like regexp rlike similar");

/**
 * Words with a meaning of their own in some expressions that are column names in others: they
 * follow a rename and are never listed as unknown.
 */
const wordsWithTwoMeanings = wordSet(
  "any at binary default div exists false interval match mod nfc nfd nfkc nfkd oid overlaps rowid " +
    "_rowid_ signed tableoid true unknown user value xor zone",
);

const wordsBeforeTypes = wordSet("as collate using");

function isMysqlFamily(dialect: Dialect): boolean {
  return dialect === "mysql" || dialect === "mariadb";
}

const mysqlFunctionsWithAWordFirst = wordSet("extract get_format timestampadd timestampdiff");

/** Functions whose first argument is a type or a part of a date (`EXTRACT(year FROM born_on)`). */
const functionsWithAWordFirst: Record<Dialect, ReadonlySet<string>> = {
  postgresql: wordSet("extract"),
  mysql: mysqlFunctionsWithAWordFirst,
  mariadb: mysqlFunctionsWithAWordFirst,
  sqlserver: wordSet(
    "convert date_bucket dateadd datediff datediff_big datename datepart datetrunc try_convert",
  ),
  sqlite: new Set(),
};

const isReservedWord: Record<Dialect, (word: string) => boolean> = {
  postgresql: isPostgresqlReservedWord,
  mysql: (word) => mysqlAndMariadbReservedWords.has(word) || mysqlReservedWords.has(word),
  mariadb: (word) => mysqlAndMariadbReservedWords.has(word) || mariadbReservedWords.has(word),
  sqlite: (word) => wordsNeedingQuotes.has(word),
  sqlserver: (word) => sqlserverReservedWords.has(word),
};

function isKeyword(dialect: Dialect, written: string): boolean {
  const word = written.toLowerCase();
  return isReservedWord[dialect](word) || operatorWords.has(word);
}

/** A `word` is a bare name or a keyword, a `quotedName` a name in the dialect's quotes. */
type Token = {
  kind: "word" | "quotedName" | "text" | "number" | "symbol";
  start: number;
  written: string;
};

function isSymbol(token: Token | undefined, symbol: string): boolean {
  return token?.kind === "symbol" && token.written === symbol;
}

function isWordOf(token: Token | undefined, words: ReadonlySet<string>): boolean {
  return token?.kind === "word" && words.has(token.written.toLowerCase());
}

/** The name a token stands for, without its quotes. */
function nameOf(token: Token): string {
  if (token.kind !== "quotedName") {
    return token.written;
  }
  const opening = token.written[0]!;
  const closing = opening === "[" ? "]" : opening;
  const inner = token.written.slice(1);
  return (inner.endsWith(closing) ? inner.slice(0, -1) : inner).replaceAll(
    closing.repeat(2),
    closing,
  );
}

const singleQuotes = "'(?:[^']|'')*(?:'|$)";
const singleQuotesWithBackslashes = String.raw`'(?:[^'\\]|\\[^]|'')*(?:'|\\?$)`;
const doubleQuotes = '"(?:[^"]|"")*(?:"|$)';
const doubleQuotesWithBackslashes = String.raw`"(?:[^"\\]|\\[^]|"")*(?:"|\\?$)`;
const backticks = "`(?:[^`]|``)*(?:`|$)";
const brackets = String.raw`\[(?:[^\]]|\]\])*(?:\]|$)`;
const nameStart = String.raw`[A-Za-z_\u{80}-\u{10ffff}]`;
const nameLetter = String.raw`[\w$\u{80}-\u{10ffff}]`;
const sqlserverNameLetter = String.raw`[\w$@#\u{80}-\u{10ffff}]`;
const blockComment = String.raw`\/\*(?:[^]*?\*\/|[^]*$)`;

type TokenPatterns = {
  /** Blanks and comments. */
  skipped: string;
  text: string;
  quotedName: string;
  /** A variable or a temporary object, never a column. */
  variable: string;
  letter?: string;
};

/** The dialect's tokens as one pattern, tried in this order at each place. */
function tokenPattern(patterns: TokenPatterns): RegExp {
  const { skipped, text, quotedName, variable, letter = nameLetter } = patterns;
  return new RegExp(
    `(?<skipped>[ \\t\\r\\n\\f]+|${blockComment}|${skipped})|(?<text>${text})|` +
      `(?<quotedName>${quotedName})|(?<variable>${variable})|(?<word>${nameStart}${letter}*)|` +
      String.raw`(?<number>[0-9][\w.\u{80}-\u{10ffff}]*)|(?<symbol>[^])`,
    "uy",
  );
}

const mysqlPattern = tokenPattern({
  // MySQL reads `5--3` as 5 minus -3, so its comment needs a blank after the dashes.
  skipped: String.raw`--(?=[ \t\r\n]|$)[^\n]*|#[^\n]*`,
  text: `${singleQuotesWithBackslashes}|${doubleQuotesWithBackslashes}`,
  quotedName: backticks,
  variable: String.raw`[@$](?:@|${nameLetter})*`,
});

const tokenPatterns: Record<Dialect, RegExp> = {
  postgresql: tokenPattern({
    skipped: String.raw`--[^\n]*`,
    text:
      `(?<=(?<!${nameLetter})[eE])${singleQuotesWithBackslashes}|${singleQuotes}|` +
      String.raw`(?<tag>\$(?:${nameStart}[\w\u{80}-\u{10ffff}]*)?\$)(?:[^]*?\k<tag>|[^]*$)`,
    quotedName: doubleQuotes,
    variable: "(?!)",
  }),
  mysql: mysqlPattern,
  mariadb: mysqlPattern,
  sqlite: tokenPattern({
    skipped: String.raw`--[^\n]*`,
    text: singleQuotes,
    // Its brackets end at the first `]`.
    quotedName: `${doubleQuotes}|${backticks}|\\[[^\\]]*(?:\\]|$)`,
    variable: String.raw`[@#$](?:@|${nameLetter})*`,
  }),
  sqlserver: tokenPattern({
    skipped: String.raw`--[^\n]*`,
    text: singleQuotes,
    quotedName: `${doubleQuotes}|${brackets}`,
    variable: `[@#$]${sqlserverNameLetter}*`,
    letter: sqlserverNameLetter,
  }),
};

function readTokens(dialect: Dialect, expression: string): Token[] {
  const pattern = tokenPatterns[dialect];
  pattern.lastIndex = 0;
  const tokens: Token[] = [];
  for (let match = pattern.exec(expression); match; match = pattern.exec(expression)) {
    const { skipped, text, quotedName, word, number } = match.groups!;
    if (skipped !== undefined) {
      continue;
    }
    const kind =
      text !== undefined
        ? "text"
        : quotedName !== undefined
          ? "quotedName"
          : word !== undefined
            ? "word"
            : number !== undefined
              ? "number"
              : "symbol";
    tokens.push({ kind, start: match.index, written: match[0] });
  }
  return tokens;
}

/**
 * Whether the token names `name`: PostgreSQL compares a name in quotes letter by letter, and every
 * other name is compared without letter case.
 */
function isNameOf(dialect: Dialect, token: Token, name: string): boolean {
  const writtenName = nameOf(token);
  return dialect === "postgresql" && token.kind === "quotedName"
    ? writtenName === name
    : writtenName.toLowerCase() === name.toLowerCase();
}

/** A word of the language, which a column's name can stand beside. */
function isLanguageWord(dialect: Dialect, token: Token): boolean {
  return (
    token.kind === "word" &&
    (isKeyword(dialect, token.written) || isWordOf(token, wordsWithTwoMeanings))
  );
}

const isWord = wordSet("is");
const notWord = wordSet("not");
const zoneWord = wordSet("zone");

/** Whether a type or a part of a date stands at `position`, not a column. */
function isAfterTypeMark(dialect: Dialect, tokens: Token[], position: number): boolean {
  const previous = tokens[position - 1];
  const beforePrevious = tokens[position - 2];
  return (
    isWordOf(previous, wordsBeforeTypes) ||
    (isSymbol(previous, ":") && isSymbol(beforePrevious, ":")) ||
    (isSymbol(previous, "(") && isWordOf(beforePrevious, functionsWithAWordFirst[dialect]))
  );
}

/**
 * Whether what follows the name says it is a function, a table, a type before its text, the name of
 * an argument or a part of `time zone`.
 */
function isBeforeOtherMark(tokens: Token[], position: number): boolean {
  const next = tokens[position + 1];
  const afterNext = tokens[position + 2];
  const isArgumentName =
    isSymbol(next, "=") && isSymbol(afterNext, ">") && afterNext!.start === next!.start + 1;
  return (
    next?.kind === "text" ||
    isSymbol(next, "(") ||
    isSymbol(next, ".") ||
    isWordOf(next, zoneWord) ||
    isArgumentName
  );
}

/** Whether only a column can be the bare name at `position`. */
function isCertainWord(
  dialect: Dialect,
  tableName: string,
  tokens: Token[],
  position: number,
): boolean {
  const token = tokens[position]!;
  const previous = tokens[position - 1];
  const next = tokens[position + 1];
  // `IS JSON`, `IS NOT UNKNOWN`: what follows is no operand.
  const isAfterTest =
    isWordOf(previous, isWord) ||
    (isWordOf(previous, notWord) && isWordOf(tokens[position - 2], isWord));
  return (
    !isSymbol(previous, ")") &&
    !isSymbol(previous, "]") &&
    !isAfterTest &&
    (next === undefined || next.kind === "symbol" || isLanguageWord(dialect, next)) &&
    !isWordOf(token, wordsWithTwoMeanings) &&
    !isNameOf(dialect, token, tableName) &&
    findCatalogType(dialect, token.written) === undefined
  );
}

/** A name in an expression that can be a column's; `isCertain` when nothing else can stand there. */
type ColumnName = { token: Token; isCertain: boolean };

/** The column name at `position`, or null when something else stands there. */
function columnNameAt(
  dialect: Dialect,
  tableName: string,
  tokens: Token[],
  position: number,
): ColumnName | null {
  const token = tokens[position]!;
  const isQuoted = token.kind === "quotedName";
  if (!(isQuoted || token.kind === "word") || isBeforeOtherMark(tokens, position)) {
    return null;
  }
  const previous = tokens[position - 1];
  if (isSymbol(previous, ".")) {
    const qualifier = tokens[position - 2];
    const isInOwnTable =
      (qualifier?.kind === "word" || qualifier?.kind === "quotedName") &&
      isNameOf(dialect, qualifier, tableName);
    return isInOwnTable ? { token, isCertain: true } : null;
  }
  // Two names side by side are one type (`double precision`) or a unit (`INTERVAL 1 DAY`).
  const isSecondWord =
    previous !== undefined && previous.kind !== "symbol" && !isLanguageWord(dialect, previous);
  if (
    isSecondWord ||
    isAfterTypeMark(dialect, tokens, position) ||
    (!isQuoted && isKeyword(dialect, token.written))
  ) {
    return null;
  }
  const isCertain = isQuoted
    ? // SQLite reads an unknown name in double quotes as text.
      dialect !== "sqlite" || !token.written.startsWith('"')
    : isCertainWord(dialect, tableName, tokens, position);
  return { token, isCertain };
}

function readColumnNames(dialect: Dialect, tableName: string, expression: string): ColumnName[] {
  const tokens = readTokens(dialect, expression);
  return tokens.flatMap(
    (_token, position) => columnNameAt(dialect, tableName, tokens, position) ?? [],
  );
}

function nameInQuotes(dialect: Dialect, name: string, opening: string): string {
  if (opening !== "[") {
    return `${opening}${name.replaceAll(opening, opening.repeat(2))}${opening}`;
  }
  // SQLite has no way to write `]` in brackets.
  return dialect === "sqlite" && name.includes("]")
    ? nameInQuotes(dialect, name, '"')
    : `[${name.replaceAll("]", "]]")}]`;
}

/** Whether MySQL or MariaDB reserves the word: the check outlives a change from one to the other. */
function isReservedInMysqlFamily(word: string): boolean {
  return isReservedWord.mysql(word) || isReservedWord.mariadb(word);
}

/** The name in the quotes of the one it replaces, or bare where the dialect reads it bare. */
function writeLike(dialect: Dialect, replaced: Token, name: string): string {
  if (replaced.kind === "quotedName") {
    return nameInQuotes(dialect, name, replaced.written[0]!);
  }
  if (dialect === "postgresql") {
    return quotePostgresqlName(name);
  }
  const isReserved = isMysqlFamily(dialect) ? isReservedInMysqlFamily : isReservedWord[dialect];
  if (/^[a-z_][a-z0-9_]*$/i.test(name) && !isReserved(name.toLowerCase())) {
    return name;
  }
  const opening = isMysqlFamily(dialect) ? "`" : dialect === "sqlite" ? '"' : "[";
  return nameInQuotes(dialect, name, opening);
}

/** The expression with the column's new name, or as it was when it does not name the column. */
export function checkWithRenamedColumn(
  dialect: Dialect,
  tableName: string,
  expression: string,
  before: string,
  after: string,
): string {
  let renamed = "";
  let copiedTo = 0;
  for (const { token } of readColumnNames(dialect, tableName, expression)) {
    if (isNameOf(dialect, token, before)) {
      renamed += expression.slice(copiedTo, token.start) + writeLike(dialect, token, after);
      copiedTo = token.start + token.written.length;
    }
  }
  return renamed + expression.slice(copiedTo);
}

/** The names in the expression that can only be columns and are none of the table's, each once. */
export function unknownColumnNames(
  dialect: Dialect,
  table: { name: string; columns: readonly Pick<Column, "name">[] },
  expression: string,
): string[] {
  const unknownNames = readColumnNames(dialect, table.name, expression)
    .filter(
      ({ token, isCertain }) =>
        isCertain && !table.columns.some((column) => isNameOf(dialect, token, column.name)),
    )
    .map(({ token }) => nameOf(token));
  return [...new Set(unknownNames)];
}

/**
 * Writes a column's new name in the checks of its table and of the table's columns. A name another
 * column has too still names that one and is kept.
 */
export function renameColumnInChecks(
  { document, recorder, change }: OperationContext,
  table: Table,
  column: Column,
  before: string,
): void {
  const isSharedName = table.columns.some(
    (other) => other !== column && other.name.toLowerCase() === before.toLowerCase(),
  );
  if (before === column.name || column.name.trim() === "" || isSharedName) {
    return;
  }
  for (const owner of [...table.columns, table]) {
    for (const check of owner.checks) {
      const expression = checkWithRenamedColumn(
        document.dialect,
        table.name,
        check.expression,
        before,
        column.name,
      );
      if (expression !== check.expression) {
        recorder.setField(check, "expression", expression);
        change.touch(check.id, owner.id);
      }
    }
  }
}
