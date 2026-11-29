// Make a copy (DM-04.1): a new local diagram with the same content, new ids and the name
// "Copy of ...". The open diagram's tables, groups and notes go through the core's clipboard
// (`clipboard.copy`, then `objects.paste` in a second core session), which gives every object a
// new id; the description and settings are copied as they are. The copy is saved in browser
// storage, so the caller can open it by its id.
import { readDiagramFile } from "@dbtablesketch/file-format";

import type { CoreSession } from "#lib/state/core-session.svelte.ts";
import type { StorageAdapter } from "#lib/storage/storage-adapter.ts";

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
    const copyBytes = await copy.serialize();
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
