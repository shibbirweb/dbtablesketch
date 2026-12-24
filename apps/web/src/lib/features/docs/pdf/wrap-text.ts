// Breaks a text into lines that fit a width (DC-05.2): at spaces, else inside a long name after a
// sign such as `_` or `.`, else anywhere, so nothing is ever cut off.
import { charactersOf } from "./text-characters.ts";

/** A line's part of the text: from `start` up to `end`. */
export type TextLine = { start: number; end: number };

const breaksAfter = /[_.,;:/\\\-(|]/;

export function wrapText(
  text: string,
  width: number,
  characterWidth: (character: string) => number,
): TextLine[] {
  const lines: TextLine[] = [];
  let lineStart = 0;
  let lineWidth = 0;
  let position = 0;
  /** After the last space, or the last sign, of this line, and the line's width up to there. */
  let spaceBreak = { position: 0, width: 0 };
  let signBreak = { position: 0, width: 0 };

  function startLine(at: number, usedWidth: number): void {
    lines.push({ start: lineStart, end: at });
    lineStart = at;
    lineWidth = usedWidth;
  }

  for (const character of charactersOf(text)) {
    if (character === "\n") {
      startLine(position, 0);
      position += 1;
      lineStart = position;
      continue;
    }
    const isSpace = character === " ";
    const addedWidth = characterWidth(character);
    // A space may stand past the edge, where nobody sees it. The rest that moves to the next line
    // can be too wide for it as well.
    while (!isSpace && lineWidth + addedWidth > width && position > lineStart) {
      const lastBreak = [spaceBreak, signBreak].find((found) => found.position > lineStart);
      if (lastBreak === undefined) {
        startLine(position, 0);
      } else {
        startLine(lastBreak.position, lineWidth - lastBreak.width);
        // What the next line's own breaks have before them is on the line just ended.
        signBreak = { position: signBreak.position, width: signBreak.width - lastBreak.width };
        spaceBreak = { position: spaceBreak.position, width: spaceBreak.width - lastBreak.width };
      }
    }
    lineWidth += addedWidth;
    position += character.length;
    if (isSpace) {
      spaceBreak = { position, width: lineWidth };
    } else if (breaksAfter.test(character)) {
      signBreak = { position, width: lineWidth };
    }
  }
  lines.push({ start: lineStart, end: position });
  return lines;
}
