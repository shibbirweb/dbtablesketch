// A quick look at a diagram file before it goes to the core (10-architecture.md, File format: the
// app uses file-format "where it needs a quick check before sending bytes to the core"): its id,
// so an opened file gets its editor address, and a clear reason when it is not a diagram. The
// summary of an open diagram comes from the core (`diagram.summary`).
import { readDiagramFile } from "@dbtablesketch/file-format";

import { StorageError, type DiagramSummary } from "./storage-adapter.ts";

/** What a diagram file says about itself: id, name, dialect and table count. */
export function describeDiagramFile(
  bytes: ArrayBuffer | string,
): Omit<DiagramSummary, "savedAt"> & { isReadOnly: boolean } {
  const read = readDiagramFile(bytes);
  if (!read.ok) {
    throw new StorageError("failed", read.problem.message);
  }
  const { diagram } = read;
  return {
    id: diagram.id,
    name: diagram.name,
    dialect: diagram.dialect,
    tableCount: diagram.schema.tables.length,
    isReadOnly: read.readOnly,
  };
}
