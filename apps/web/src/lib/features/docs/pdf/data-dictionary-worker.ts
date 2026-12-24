// Writes the data dictionary's PDF away from the page (DC-05.5). It is given the content first
// without its tables, then the tables in steps, and answers with its progress and the file.
import type { DocsTable } from "../docs-description.ts";
import type { DataDictionaryContent } from "./data-dictionary-content.ts";
import { fontAddresses } from "./font-addresses.ts";
import {
  writeDataDictionary,
  type DataDictionaryProgress,
  type WrittenDataDictionary,
} from "./write-data-dictionary.ts";

export type DataDictionaryRequest =
  | { kind: "start"; content: Omit<DataDictionaryContent, "tables"> }
  | { kind: "tables"; tables: readonly DocsTable[] }
  | { kind: "write" };

export type DataDictionaryAnswer =
  | ({ kind: "progress" } & DataDictionaryProgress)
  | ({ kind: "written" } & WrittenDataDictionary)
  | { kind: "failed" };

/** Every how many tables the page hears of it. */
const tablesPerProgress = 10;

const answer = (message: DataDictionaryAnswer) => self.postMessage(message);

async function loadFont(fileName: string): Promise<Uint8Array<ArrayBuffer>> {
  const response = await fetch(fontAddresses[fileName] ?? "");
  if (!response.ok) {
    throw new Error(`The font ${fileName} could not be loaded`);
  }
  return new Uint8Array(await response.arrayBuffer());
}

let content: Omit<DataDictionaryContent, "tables"> | null = null;
const tables: DocsTable[] = [];

self.onmessage = async ({ data: request }: MessageEvent<DataDictionaryRequest>) => {
  if (request.kind === "start") {
    ({ content } = request);
  } else if (request.kind === "tables") {
    tables.push(...request.tables);
  } else if (content !== null) {
    try {
      const written = await writeDataDictionary({ ...content, tables }, loadFont, (progress) => {
        if (progress.writtenTables % tablesPerProgress === 0) {
          answer({ kind: "progress", ...progress });
        }
      });
      answer({ kind: "written", ...written });
    } catch (error) {
      console.error(error);
      answer({ kind: "failed" });
    }
  }
};
