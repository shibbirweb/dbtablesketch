// Reads a text into a new, empty diagram, for a link that holds a schema (PG-04) and for the tools
// pages (IM-12). A diagram has its dialect from the start, so without a chosen one the text is read
// to detect it, and read again into a diagram that has it when that is not the default.
import type { Dialect, InputFormat } from "@dbtablesketch/core-protocol";

import { hasImportableObjects } from "#lib/features/canvas-ui/import-dialog/import-flow.svelte.ts";
import type { ImportReading } from "#lib/features/canvas-ui/import-dialog/import-source.ts";
import type { CoreSession } from "#lib/state/core-session.svelte.ts";
import { snapStep } from "#lib/state/layout-state.svelte.ts";

/** The dialect of a new diagram until the text says another. */
export const defaultDialect: Dialect = "mysql";

/** A text to read into a new diagram; the core detects the format when it is left out. */
export type DiagramText = { diagramName: string; bytes: ArrayBuffer; format?: InputFormat };

export type NewDiagramReading = { diagramId: string; reading: ImportReading };

/** Makes the new diagram in the session and reads the text; the core keeps the reading. */
export async function readTextForNewDiagram(
  session: CoreSession,
  { diagramName, bytes, format }: DiagramText,
  dialect: Dialect | null,
): Promise<NewDiagramReading> {
  const diagramId = await session.create(diagramName, dialect ?? defaultDialect);
  const reading = await session.parseImport(bytes, format, dialect ?? undefined);
  if (dialect !== null || reading.dialect === defaultDialect) {
    return { diagramId, reading };
  }
  await session.discardImport(reading.import_id);
  return {
    diagramId: await session.create(diagramName, reading.dialect),
    reading: await session.parseImport(bytes, format, reading.dialect),
  };
}

/**
 * Makes the new diagram with the text's schema, laid out by the core (CV-06.3). `hasContent` is
 * false when the text has nothing to draw, and nothing was added then.
 */
export async function importTextIntoNewDiagram(
  session: CoreSession,
  text: DiagramText,
  dialect: Dialect | null,
): Promise<NewDiagramReading & { hasContent: boolean }> {
  const { diagramId, reading } = await readTextForNewDiagram(session, text, dialect);
  const hasContent = hasImportableObjects(reading.stats);
  if (hasContent) {
    await session.applyImport(reading.import_id, "keep_both", snapStep);
  }
  return { diagramId, reading, hasContent };
}
