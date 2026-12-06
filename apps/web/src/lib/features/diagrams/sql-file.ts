// Opening an SQL file (PG-09.1): a short-lived core session reads the SQL into a new diagram
// named after the file, and the editor opens that diagram as a file with no handle, so Save to
// file never writes over the .sql (D11 of the core handoff plan).
import type { CoreSession } from "#lib/state/core-session.svelte.ts";
import type { OpenedFile } from "#lib/storage/file-storage.ts";

export type ReadSqlFile = {
  /** The new diagram as a `.dbts.json` file with no handle. */
  file: OpenedFile;
  diagramId: string;
  /** What the core skipped or warned about, as `Line N: ...`. */
  warnings: string[];
};

/** Reads an SQL file into a new diagram named after the file. */
export async function readSqlFile(
  file: OpenedFile,
  startSession: () => Promise<CoreSession>,
): Promise<ReadSqlFile> {
  const diagramName = file.name.slice(0, -".sql".length);
  const session = await startSession();
  try {
    const opened = await session.open(file.bytes, undefined, diagramName);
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
