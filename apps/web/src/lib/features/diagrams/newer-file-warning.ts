// The warning the editor shows for a file from a newer format_version (PG-09.4, CR-06.3): the
// core opens such a file read-only, and its first open warning says why.
import { messages } from "#lib/i18n/en.ts";

/** The banner text for a read-only file, or null when the diagram is editable. */
export function newerFileWarning(isReadOnly: boolean, warnings: readonly string[]): string | null {
  if (!isReadOnly) {
    return null;
  }
  return warnings[0] ?? messages.newerFile.fallback;
}
