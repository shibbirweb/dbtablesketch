// The list summary of a diagram, read from its `.dbts.json` bytes.
// Interim: the core has no request yet that returns the diagram's name and dialect, so the
// summary is read from the serialized file (our own format). Switch to the core's summary
// request when ts-core adds it (docs/plans/progress/storage.md, Next up).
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

/** The summary to save next to the bytes. */
export function diagramSummaryOf(bytes: ArrayBuffer, savedAt: string): DiagramSummary {
  const { id, name, dialect, tableCount } = describeDiagramFile(bytes);
  return { id, name, dialect, tableCount, savedAt };
}
