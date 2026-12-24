// The tokens of the DBML grammar (dbml.grammar) that its own token rules cannot say: names and
// numbers as the core's lexer splits them (crates/dbtablesketch-core/src/dbml/lexer.rs), keywords
// in any case, a front matter, and where a block the app does not read yet ends.
import { ExternalTokenizer, type InputStream, type Stack } from "@lezer/lr";

import {
  AsKeyword,
  ChecksKeyword,
  EnumKeyword,
  FrontMatter,
  Identifier,
  IndexesKeyword,
  LaterKeyword,
  NoteKeyword,
  Number as NumberToken,
  ProjectKeyword,
  RecordsKeyword,
  RefKeyword,
  TableGroupKeyword,
  TableKeyword,
  TablePartialKeyword,
  laterBlockEnd,
} from "./dbml-parser.terms.ts";

const keywords = new Map<string, number>([
  ["project", ProjectKeyword],
  ["table", TableKeyword],
  ["tablepartial", TablePartialKeyword],
  ["enum", EnumKeyword],
  ["tablegroup", TableGroupKeyword],
  ["ref", RefKeyword],
  ["note", NoteKeyword],
  ["records", RecordsKeyword],
  ["indexes", IndexesKeyword],
  ["checks", ChecksKeyword],
  ["as", AsKeyword],
  ["dep", LaterKeyword],
  ["dependency", LaterKeyword],
  ["diagramview", LaterKeyword],
  ["metadata", LaterKeyword],
  ["use", LaterKeyword],
  ["reuse", LaterKeyword],
  ["import", LaterKeyword],
]);

/** The keyword a bare name may be; the grammar decides by its place, since names may be keywords. */
export const keywordOf: (name: string, stack: Stack) => number = (name) =>
  keywords.get(name.toLowerCase()) ?? -1;

const lineEnd = 10;
const openingBrace = 123;
const endOfText = -1;

function isDigit(character: number): boolean {
  return character >= 48 && character <= 57;
}

function isLowSurrogate(character: number): boolean {
  return character >= 0xdc00 && character <= 0xdfff;
}

/** Whether a character starts or continues a name: a letter or mark of any script, or `_`. */
function isNameCharacter(input: InputStream): boolean {
  const { next } = input;
  if (next < 128) {
    return (next >= 97 && next <= 122) || (next >= 65 && next <= 90) || next === 95;
  }
  const lowSurrogate = input.peek(1);
  const character = isLowSurrogate(lowSurrogate)
    ? String.fromCharCode(next, lowSurrogate)
    : String.fromCharCode(next);
  return /^[\p{L}\p{M}]$/u.test(character);
}

/** Moves past a character of a name, which may be two code units. */
function advanceCharacter(input: InputStream): void {
  input.advance(isLowSurrogate(input.peek(1)) ? 2 : 1);
}

/** How many digits stand `offset` after the current character. */
function digitCountAt(input: InputStream, offset: number): number {
  let count = 0;
  while (isDigit(input.peek(offset + count))) {
    count += 1;
  }
  return count;
}

/** The length of a number's exponent `offset` after the current character, 0 without one. */
function exponentLengthAt(input: InputStream, offset: number): number {
  const mark = input.peek(offset);
  if (mark !== 101 && mark !== 69) {
    return 0;
  }
  const sign = input.peek(offset + 1);
  const markLength = sign === 43 || sign === 45 ? 2 : 1;
  const digitCount = digitCountAt(input, offset + markLength);
  return digitCount === 0 ? 0 : markLength + digitCount;
}

/** The length of the number that starts here: digits, a fraction and an exponent. */
function numberLength(input: InputStream): number {
  let length = digitCountAt(input, 0);
  if (length === 0) {
    return 0;
  }
  if (input.peek(length) === 46) {
    const fractionLength = digitCountAt(input, length + 1);
    length += fractionLength === 0 ? 0 : fractionLength + 1;
  }
  return length + exponentLengthAt(input, length);
}

/** Bare names and numbers: the longer one, and a number when both are as long (`1e5`). */
export const words = new ExternalTokenizer((input) => {
  const start = input.pos;
  const lengthAsNumber = numberLength(input);
  let hasNameCharacter = false;
  while (input.next !== endOfText) {
    if (isDigit(input.next)) {
      input.advance();
    } else if (isNameCharacter(input)) {
      hasNameCharacter = true;
      advanceCharacter(input);
    } else {
      break;
    }
  }
  if (hasNameCharacter && input.pos - start > lengthAsNumber) {
    input.acceptToken(Identifier);
  } else if (lengthAsNumber > 0) {
    input.acceptTokenTo(NumberToken, start + lengthAsNumber);
  }
});

/** The end of a line when no `{` follows on the next ones, or the end of the text. */
export const laterBlockEnds = new ExternalTokenizer(
  (input) => {
    if (input.next !== lineEnd && input.next !== endOfText) {
      return;
    }
    let offset = 0;
    while (/\s/.test(String.fromCharCode(input.peek(offset)))) {
      offset += 1;
    }
    if (input.peek(offset) !== openingBrace) {
      input.acceptToken(laterBlockEnd);
    }
  },
  { contextual: true },
);

/** Whether `---` stands alone on the line that starts `offset` after the current character. */
function isFenceAt(input: InputStream, offset: number): boolean {
  for (let position = 0; position < 3; position += 1) {
    if (input.peek(offset + position) !== 45) {
      return false;
    }
  }
  let end = offset + 3;
  while ([9, 13, 32].includes(input.peek(end))) {
    end += 1;
  }
  return input.peek(end) === lineEnd || input.peek(end) === endOfText;
}

/** A front matter at the start of the text, between two lines of `---`. */
export const frontMatter = new ExternalTokenizer((input) => {
  if (input.pos !== 0 || !isFenceAt(input, 0)) {
    return;
  }
  for (let offset = 3; input.peek(offset) !== endOfText; offset += 1) {
    if (input.peek(offset) === lineEnd && isFenceAt(input, offset + 1)) {
      input.acceptToken(FrontMatter, offset + 4);
      return;
    }
  }
});
