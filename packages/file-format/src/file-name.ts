// File names for saved diagrams (docs/plans/06-data-model.md, File format).
import { fileExtension } from "./format";

const longestBaseName = 120;
const charactersFileSystemsReject = new Set(["/", "\\", ":", "*", "?", '"', "<", ">", "|"]);

function isControlCharacter(character: string): boolean {
  const code = character.codePointAt(0) ?? 0;
  return code < 0x20 || code === 0x7f;
}

/** The suggested file name for a diagram: its name, made safe for every file system, plus `.dbts.json`. */
export function diagramFileName(diagramName: string): string {
  const safe = Array.from(diagramName)
    .map((character) =>
      charactersFileSystemsReject.has(character) || isControlCharacter(character) ? "-" : character,
    )
    .join("")
    .replace(/\s+/g, " ");
  const trimmed = (text: string) => text.replace(/^[\s.]+|[\s.]+$/g, "");
  const baseName = trimmed(Array.from(trimmed(safe)).slice(0, longestBaseName).join(""));
  return `${baseName || "diagram"}${fileExtension}`;
}

/** Whether a file name has the diagram file extension (any letter case). */
export function isDiagramFileName(fileName: string): boolean {
  return fileName.toLowerCase().endsWith(fileExtension);
}
