// The page's side of the data dictionary's PDF (DC-05): its content goes to the worker that writes
// it. This module and what it imports load only when a PDF is asked for (DC-05.4).
import { dataDictionaryMessages } from "#lib/i18n/data-dictionary-messages.ts";

import type { DocsDescription } from "../docs-description.ts";
import { dataDictionaryContent } from "./data-dictionary-content.ts";
import type { DataDictionaryAnswer, DataDictionaryRequest } from "./data-dictionary-worker.ts";
import type { DataDictionaryProgress, WrittenDataDictionary } from "./write-data-dictionary.ts";

/** Tables handed over in one step, so a large diagram never holds the page up (CR-02.2's rule). */
const tablesPerStep = 100;

export type DataDictionaryOptions = {
  onProgress?: (progress: DataDictionaryProgress) => void;
  /** Cancel: the worker stops at once, and the promise is rejected with the signal's reason. */
  signal?: AbortSignal;
  /** The day the cover says; now when left out. */
  exportedAt?: Date;
};

const nextTask = () => new Promise<void>((resolve) => setTimeout(resolve));

/**
 * Writes the PDF of what `description` says: for some of the tables, describe the document of
 * `documentInScope`.
 */
export async function writeDataDictionaryFile(
  description: DocsDescription,
  { onProgress, signal, exportedAt = new Date() }: DataDictionaryOptions = {},
): Promise<WrittenDataDictionary> {
  signal?.throwIfAborted();
  const { tables, ...content } = dataDictionaryContent(description, exportedAt);
  const worker = new Worker(new URL("./data-dictionary-worker.ts", import.meta.url), {
    type: "module",
  });
  const send = (request: DataDictionaryRequest) => worker.postMessage(request);
  let cancel = () => {};
  let isOver = false;
  try {
    const written = new Promise<WrittenDataDictionary>((resolve, reject) => {
      const fail = () => reject(new Error(dataDictionaryMessages.couldNotWrite));
      cancel = () => reject(signal?.reason);
      signal?.addEventListener("abort", cancel);
      worker.onerror = fail;
      worker.onmessage = ({ data: answer }: MessageEvent<DataDictionaryAnswer>) => {
        if (answer.kind === "progress") {
          onProgress?.({ writtenTables: answer.writtenTables, tableCount: answer.tableCount });
        } else if (answer.kind === "written") {
          resolve({ file: answer.file, missingCharacters: answer.missingCharacters });
        } else {
          fail();
        }
      };
    });
    const handOver = async () => {
      send({ kind: "start", content });
      for (let first = 0; first < tables.length && !isOver; first += tablesPerStep) {
        send({ kind: "tables", tables: tables.slice(first, first + tablesPerStep) });
        await nextTask();
      }
      if (!isOver) {
        send({ kind: "write" });
      }
      return written;
    };
    // A Cancel or a failure while the tables are handed over ends it there too.
    return await Promise.race([written, handOver()]);
  } finally {
    isOver = true;
    signal?.removeEventListener("abort", cancel);
    worker.terminate();
  }
}
