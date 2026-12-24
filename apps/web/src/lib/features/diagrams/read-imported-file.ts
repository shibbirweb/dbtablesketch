// Opening an SQL, DBML or schema.rb file (PG-09.1): a short-lived core session reads it into a new
// diagram named after the file, and the editor opens that diagram as a file with no handle, so Save
// to file never writes over the file it came from (D11 of the core handoff plan).
import { CoreRequestError } from "#lib/core";
import { messages } from "#lib/i18n/en.ts";
import type { CoreSession } from "#lib/state/core-session.svelte.ts";
import type { OpenedFile } from "#lib/storage/file-storage.ts";
import { importedDiagramName } from "#lib/storage/imported-files.ts";

export type ReadImportedFile = {
  /** The new diagram as a `.dbts.json` file with no handle. */
  file: OpenedFile;
  diagramId: string;
  /** What the core skipped or warned about, as `Line N: ...`. */
  warnings: string[];
};

/** Reads an SQL, DBML or schema.rb file into a new diagram named after the file. */
export async function readImportedFile(
  file: OpenedFile,
  startSession: () => Promise<CoreSession>,
): Promise<ReadImportedFile> {
  const diagramName = importedDiagramName(file.name) ?? file.name;
  const session = await startSession();
  try {
    const opened = await session.open(file.bytes, undefined, diagramName).catch((error) => {
      // The core reads a text no importer knows as a diagram file, and then misses the JSON.
      if (error instanceof CoreRequestError && error.details.problem === "not_json") {
        throw new Error(messages.fileOpening.notRecognized(file.name), { cause: error });
      }
      throw error;
    });
    await session.requireTableCap();
    const bytes = await session.serialize({ markSaved: false });
    return {
      file: { name: `${diagramName}.dbts.json`, bytes, handle: null, stamp: null },
      diagramId: opened.document_id,
      warnings: opened.warnings,
    };
  } finally {
    session.close();
  }
}
