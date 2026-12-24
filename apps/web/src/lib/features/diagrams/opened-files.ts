// Opening a file (PG-09.1): the list, File > Open and a dropped file all read the file, check it,
// and hand it to the editor page for its id, which opens it in the core. Static mode keeps an
// opened file in memory until Save puts it in browser storage (D10).
import { getContext, setContext } from "svelte";

import type { ImportReading } from "#lib/features/canvas-ui/import-dialog/import-source.ts";
import { messages } from "#lib/i18n/en.ts";
import { isOpenableFileName, type OpenedFile } from "#lib/storage/file-storage.ts";
import { isImportedFileName } from "#lib/storage/imported-files.ts";

/**
 * `diagramId` and `tableCount` are null for an imported file: it has none until `readImportedFile`
 * reads it.
 */
export type FileCheck =
  | { ok: true; diagramId: string; tableCount: number }
  | { ok: true; diagramId: null; tableCount: null }
  | { ok: false; message: string };

/**
 * Whether a file can be opened, and the id of the diagram in it. Our files are recognised by
 * their content, whatever the extension (06-data-model.md, File format). What reads that content is
 * loaded with the first file, since the start page has no other use for it (PF-03.1).
 */
export async function checkOpenedFile(file: OpenedFile): Promise<FileCheck> {
  if (isImportedFileName(file.name)) {
    // An SQL, DBML or schema.rb file becomes a new diagram, read by the core first.
    return { ok: true, diagramId: null, tableCount: null };
  }
  try {
    const { describeDiagramFile } = await import("#lib/storage/diagram-summary.ts");
    const { id, tableCount } = describeDiagramFile(file.bytes);
    return { ok: true, diagramId: id, tableCount };
  } catch (error) {
    if (!isOpenableFileName(file.name)) {
      return { ok: false, message: messages.fileOpening.notOpenable(file.name) };
    }
    return { ok: false, message: (error as Error).message };
  }
}

/**
 * A diagram file for the editor to open. `openedLink` is set when it was made from a link that
 * holds a schema (PG-04), or on a server from a tools page's text (IM-12.3): the diagram is a draft
 * that only Save stores (PG-04.4). Its reading is null when there is nothing to report: the person
 * still has to pick a file, or has seen the log on the tools page.
 */
export type LinkedDiagramFile = OpenedFile & { openedLink?: { reading: ImportReading | null } };

/** Files waiting for the editor page that opens them, by diagram id. */
export class OpenedFileHandOff {
  readonly #files = new Map<string, LinkedDiagramFile>();

  put(diagramId: string, file: LinkedDiagramFile): void {
    this.#files.set(diagramId, file);
  }

  /** The file for the diagram, once; null when it did not come from a file. */
  take(diagramId: string): LinkedDiagramFile | null {
    const file = this.#files.get(diagramId) ?? null;
    this.#files.delete(diagramId);
    return file;
  }
}

const contextKey = Symbol("opened-file-hand-off");

export function provideOpenedFileHandOff(): OpenedFileHandOff {
  return setContext(contextKey, new OpenedFileHandOff());
}

export function useOpenedFileHandOff(): OpenedFileHandOff {
  return getContext<OpenedFileHandOff>(contextKey);
}
