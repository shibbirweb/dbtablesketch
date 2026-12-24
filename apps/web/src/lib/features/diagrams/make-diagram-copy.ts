// Make a copy (DM-04.1): a new local diagram with the same content, new ids and the name
// "Copy of ...". The open diagram's tables, groups and notes go through the core's clipboard
// (`clipboard.copy`, then `objects.paste` in a second core session), which gives every object a
// new id; the description and settings are copied as they are. The copy is saved in browser
// storage, so the caller can open it by its id.
//
// Make a copy into another diagram (DM-04.2): the open diagram's file is imported into a saved
// diagram opened in a second core session, with name clashes handled as import does (IM-03: keep
// both or override), and the saved diagram is written back to browser storage. A linked file of
// that diagram catches up on its next Save there.
import { readDiagramFile } from "@dbtablesketch/file-format";

import type { ImportConflictChoice } from "#lib/features/canvas-ui/import-dialog/import-source.ts";
import type { CoreSession } from "#lib/state/core-session.svelte.ts";
import { giveDocumentDbmlText } from "#lib/storage/diagram-document.ts";
import type { DiagramSummary, StorageAdapter } from "#lib/storage/storage-adapter.ts";

type CopyOptions = {
  /** The open diagram, with any unsaved changes: the copy takes what is on screen. */
  source: CoreSession;
  /** Starts a second core session for the copy; it is closed when the copy is saved. */
  startSession: () => Promise<CoreSession>;
  storage: StorageAdapter;
  /** "Copy of <name>". */
  copyName: (diagramName: string) => string;
  /** The current time as ISO 8601, used as the copy's saved time. */
  now: () => string;
};

/** Makes and saves the copy; returns its id. */
export async function makeDiagramCopy(options: CopyOptions): Promise<string> {
  const { source, startSession, storage, copyName, now } = options;
  const sourceBytes = await source.serialize({ markSaved: false });
  const read = readDiagramFile(sourceBytes);
  if (!read.ok) {
    throw new Error(read.problem.message);
  }
  const sourceDiagram = read.diagram;
  const objects = await source.objectIndex();
  const clipboardJson =
    objects.length > 0 ? await source.copyObjects(objects.map((object) => object.id)) : null;

  const copy = await startSession();
  try {
    const copyId = await copy.create(copyName(sourceDiagram.name), sourceDiagram.dialect);
    await copy.apply("Make a copy", [
      { op: "diagram.update", set: { description: sourceDiagram.description } },
      { op: "settings.update", set: sourceDiagram.settings },
      ...(clipboardJson
        ? [
            {
              op: "objects.paste" as const,
              json: clipboardJson,
              // The copy's objects keep their places: the top left of the copy where it was.
              position: {
                x: Math.min(...objects.map((object) => object.x)),
                y: Math.min(...objects.map((object) => object.y)),
              },
            },
          ]
        : []),
    ]);
    const summary = await copy.summary();
    const savedBytes = await copy.serialize();
    // Pasting brings the objects alone; the text says the same of the copy, as it goes by names.
    const copyBytes =
      sourceDiagram.dbml_text === null
        ? savedBytes
        : giveDocumentDbmlText(savedBytes, sourceDiagram.dbml_text);
    await storage.save(copyId, copyBytes, {
      id: copyId,
      name: summary.name,
      dialect: summary.dialect,
      tableCount: summary.tables,
      savedAt: now(),
    });
    return copyId;
  } finally {
    copy.close();
  }
}

type CopyIntoOptions = {
  /** The open diagram, with any unsaved changes: the copy takes what is on screen. */
  source: CoreSession;
  /** Starts a second core session for the saved diagram; it is closed once that is saved. */
  startSession: () => Promise<CoreSession>;
  storage: StorageAdapter;
  /** The saved diagram the tables, groups and notes are added into. */
  targetDiagramId: string;
  /** What happens to a table whose name the saved diagram already uses (IM-03). */
  onConflict: ImportConflictChoice;
  /** The grid the added objects are placed on; whole units when null. */
  gridStep: number | null;
  /** The current time as ISO 8601, used as the saved diagram's saved time. */
  now: () => string;
};

/** Adds the open diagram's tables, groups and notes into another saved diagram (DM-04.2). */
export async function copyIntoDiagram(options: CopyIntoOptions): Promise<DiagramSummary> {
  const { source, startSession, storage, targetDiagramId, onConflict, gridStep, now } = options;
  const sourceBytes = await source.serialize({ markSaved: false });
  const savedSummaries = await storage.list();
  const targetBytes = await storage.load(targetDiagramId);

  const target = await startSession();
  try {
    await target.open(targetBytes);
    const reading = await target.parseImport(sourceBytes, "dbtablesketch");
    await target.applyImport(reading.import_id, onConflict, gridStep);
    const summary = await target.summary();
    const bytes = await target.serialize();
    const savedSummary = savedSummaries.find((saved) => saved.id === targetDiagramId);
    const targetSummary: DiagramSummary = {
      id: targetDiagramId,
      name: summary.name,
      dialect: summary.dialect,
      tableCount: summary.tables,
      savedAt: now(),
      // Download stays the saved diagram's save place (D4).
      ...(savedSummary?.downloadFileName
        ? { downloadFileName: savedSummary.downloadFileName }
        : {}),
    };
    await storage.save(targetDiagramId, bytes, targetSummary);
    return targetSummary;
  } finally {
    target.close();
  }
}
