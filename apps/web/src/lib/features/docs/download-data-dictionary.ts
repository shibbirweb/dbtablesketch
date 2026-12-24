// Downloads the data dictionary's PDF (DC-05, EX-09), from the docs and from the export dialog. The
// writer loads only when one is asked for (DC-05.4), so nothing here imports it but `import()`.
import type { Diagram, Id } from "@dbtablesketch/core-protocol";

import { downloadBlob } from "#lib/features/import-export/download-file.ts";
import { exportFileName, findExportFormat } from "#lib/features/import-export/export-formats.ts";
import { downloadPdfMessages } from "#lib/i18n/download-pdf-messages.ts";

import type { DocsDescription } from "./docs-description.ts";

async function loadWriter() {
  try {
    return await import("./pdf/document-data-dictionary.ts");
  } catch (error) {
    throw new Error(downloadPdfMessages.couldNotWrite, { cause: error });
  }
}

/** Downloads the PDF of the docs on the page; returns the file's name. */
export async function downloadDataDictionary(
  description: DocsDescription,
  signal: AbortSignal,
): Promise<string> {
  const fileName = exportFileName(description.name, findExportFormat("dataDictionaryPdf")!);
  const { writeDataDictionaryFile } = await loadWriter();
  const { file } = await writeDataDictionaryFile(description, { signal });
  downloadBlob(fileName, file);
  return fileName;
}

/** Downloads the PDF of a document, or of only some of its tables (EX-09.2). */
export async function exportDataDictionary(
  document: Diagram,
  tableIds: readonly Id[] | "all",
  fileName: string,
): Promise<void> {
  const { writeDocumentDataDictionary } = await loadWriter();
  const { file } = await writeDocumentDataDictionary(document, tableIds);
  downloadBlob(fileName, file);
}
