// The one change that makes a text of another: what lies between their same start and same end.
// The cursor, the folds and the scroll position of the editor are kept around it (CM-01.3).

export type TextReplacement = { from: number; to: number; insert: string };

function isHighSurrogate(codeUnit: number): boolean {
  return codeUnit >= 0xd800 && codeUnit <= 0xdbff;
}

export function changeBetween(before: string, after: string): TextReplacement | null {
  if (before === after) {
    return null;
  }
  const shorterLength = Math.min(before.length, after.length);
  let from = 0;
  while (from < shorterLength && before.charCodeAt(from) === after.charCodeAt(from)) {
    from += 1;
  }
  let sameEnd = 0;
  while (
    sameEnd < shorterLength - from &&
    before.charCodeAt(before.length - 1 - sameEnd) === after.charCodeAt(after.length - 1 - sameEnd)
  ) {
    sameEnd += 1;
  }
  // A character of two code units is never cut in half.
  if (from > 0 && isHighSurrogate(before.charCodeAt(from - 1))) {
    from -= 1;
  }
  if (sameEnd > 0 && isHighSurrogate(before.charCodeAt(before.length - 1 - sameEnd))) {
    sameEnd -= 1;
  }
  return {
    from,
    to: before.length - sameEnd,
    insert: after.slice(from, after.length - sameEnd),
  };
}
