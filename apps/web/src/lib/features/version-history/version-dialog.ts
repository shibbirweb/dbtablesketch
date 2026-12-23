// Which of version history's dialogs is open, and the words and rules they share (VH-01, VH-02.3,
// VH-04.1). Kept outside the History panel, since File > Tag a version works with the panel closed.
import { editorMessages } from "#lib/i18n/editor-messages.ts";
import {
  versionNameMaxCharacters,
  versionNoteMaxCharacters,
  versionProblems,
  type VersionInput,
  type VersionSummary,
} from "#lib/storage/version-storage.ts";

export type VersionDialog =
  | { kind: "tag" }
  | { kind: "delete"; version: VersionSummary }
  | { kind: "restore"; version: VersionSummary };

/** What the Tag a version dialog says about its fields; an empty name only disables Tag. */
export type VersionInputCheck = {
  canTag: boolean;
  nameProblem: string | null;
  noteProblem: string | null;
};

export function checkVersionInput(input: VersionInput): VersionInputCheck {
  const labels = editorMessages.versionHistory;
  const problems = versionProblems(input);
  return {
    canTag: problems.length === 0,
    nameProblem: problems.includes("name_too_long")
      ? labels.nameTooLong(versionNameMaxCharacters)
      : null,
    noteProblem: problems.includes("note_too_long")
      ? labels.noteTooLong(versionNoteMaxCharacters)
      : null,
  };
}

/**
 * The name of the version Restore tags first (VH-04.1), "Before restoring <name>", cut to the
 * longest name a version may have.
 */
export function beforeRestoringName(versionName: string): string {
  const characters = [...editorMessages.versionHistory.beforeRestoring(versionName)];
  if (characters.length <= versionNameMaxCharacters) {
    return characters.join("");
  }
  return `${characters.slice(0, versionNameMaxCharacters - 3).join("")}...`;
}
