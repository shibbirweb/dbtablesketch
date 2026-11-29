// Opening a file (PG-09.1): the list, File > Open and a dropped file all read the file, check it,
// and hand it to the editor page for its id, which opens it in the core. Static mode keeps an
// opened file in memory until Save puts it in browser storage (D10).
import { getContext, setContext } from "svelte";

import { messages } from "#lib/i18n/en.ts";
import { describeDiagramFile } from "#lib/storage/diagram-summary.ts";
import { isOpenableFileName, type OpenedFile } from "#lib/storage/file-storage.ts";

export type FileCheck = { ok: true; diagramId: string } | { ok: false; message: string };

/**
 * Whether a file can be opened, and the id of the diagram in it. Our files are recognised by
 * their content, whatever the extension (06-data-model.md, File format).
 */
export function checkOpenedFile(file: OpenedFile): FileCheck {
  if (file.name.toLowerCase().endsWith(".sql")) {
    // SQL opens through SQL import (IM-01), which the core does not have yet.
    return { ok: false, message: messages.fileOpening.sqlNotYet };
  }
  try {
    return { ok: true, diagramId: describeDiagramFile(file.bytes).id };
  } catch (error) {
    if (!isOpenableFileName(file.name)) {
      return { ok: false, message: messages.fileOpening.notOpenable(file.name) };
    }
    return { ok: false, message: (error as Error).message };
  }
}

/** Files waiting for the editor page that opens them, by diagram id. */
export class OpenedFileHandOff {
  readonly #files = new Map<string, OpenedFile>();

  put(diagramId: string, file: OpenedFile): void {
    this.#files.set(diagramId, file);
  }

  /** The file for the diagram, once; null when it did not come from a file. */
  take(diagramId: string): OpenedFile | null {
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
