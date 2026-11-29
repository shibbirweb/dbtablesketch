// File names for saved diagrams (docs/plans/06-data-model.md, File format). Plain loops instead
// of regular expressions, so a long run of spaces or dots in a name stays linear.
import { fileExtension } from "./format";

const longestBaseName = 120;
const charactersFileSystemsReject = new Set(["/", "\\", ":", "*", "?", '"', "<", ">", "|"]);

function isControlCharacter(character: string): boolean {
  const code = character.codePointAt(0) ?? 0;
  return code < 0x20 || code === 0x7f;
}

function isWhitespace(character: string): boolean {
  return character.trim() === "";
}

function isTrimmed(character: string): boolean {
  return character === "." || isWhitespace(character);
}

/** The characters without leading and trailing whitespace and dots. */
function trimDotsAndWhitespace(characters: string[]): string[] {
  let start = 0;
  let end = characters.length;
  while (start < end && isTrimmed(characters[start]!)) {
    start += 1;
  }
  while (end > start && isTrimmed(characters[end - 1]!)) {
    end -= 1;
  }
  return characters.slice(start, end);
}

/** The suggested file name for a diagram: its name, made safe for every file system, plus `.dbts.json`. */
export function diagramFileName(diagramName: string): string {
  const safe: string[] = [];
  for (const character of diagramName) {
    if (isWhitespace(character)) {
      if (safe.at(-1) !== " ") {
        safe.push(" ");
      }
    } else if (charactersFileSystemsReject.has(character) || isControlCharacter(character)) {
      safe.push("-");
    } else {
      safe.push(character);
    }
  }
  const shortened = trimDotsAndWhitespace(safe).slice(0, longestBaseName);
  const baseName = trimDotsAndWhitespace(shortened).join("");
  return `${baseName || "diagram"}${fileExtension}`;
}

/** Whether a file name has the diagram file extension (any letter case). */
export function isDiagramFileName(fileName: string): boolean {
  return fileName.toLowerCase().endsWith(fileExtension);
}
