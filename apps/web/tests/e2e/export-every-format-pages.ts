// Downloads the open diagram in every format the editor writes, one after another, for the tests
// that show each still works: with the network gone (PG-10.2) and on the server build.
import { expect, type Page } from "@playwright/test";

import { downloadBytes, exportDialog, openExportWithFormat } from "./export-images-pages";

/** The formats the editor writes of a PostgreSQL diagram, with how each one's file begins. */
const writtenFormats: { formatLabel: string; fileStart: RegExp; loadsWithFirstFile?: true }[] = [
  { formatLabel: "PostgreSQL", fileStart: /^[\s\S]*CREATE TABLE / },
  { formatLabel: "WebP", fileStart: /^RIFF/ },
  { formatLabel: "PNG", fileStart: /^.PNG/ },
  { formatLabel: "JPG", fileStart: /^\u00ff\u00d8\u00ff/ },
  { formatLabel: "SVG", fileStart: /^<svg / },
  { formatLabel: "DBML", fileStart: /^[\s\S]*Table / },
  { formatLabel: "JSON", fileStart: /^\{/ },
  { formatLabel: "Laravel migrations", fileStart: /^PK/ },
  { formatLabel: "Laravel Blueprint", fileStart: /^[\s\S]*\nmodels:\n/ },
  { formatLabel: "AdonisJS migrations", fileStart: /^PK/ },
  { formatLabel: "Markdown for AI", fileStart: /^# / },
  // Its writer is not loaded ahead (DC-05.4), so a first one needs the network.
  { formatLabel: "Data dictionary (PDF)", fileStart: /^%PDF-/, loadsWithFirstFile: true },
];

/**
 * Exports the diagram once in every written format and checks each file is of that format. With the
 * network gone, only those whose writer is loaded ahead.
 */
export async function downloadEveryFormat(page: Page, { isOffline = false } = {}) {
  for (const { formatLabel, fileStart, loadsWithFirstFile } of writtenFormats) {
    if (isOffline && loadsWithFirstFile) {
      continue;
    }
    const dialog = await openExportWithFormat(page, formatLabel);
    const bytes = await downloadBytes(page, dialog);
    expect(bytes.toString("latin1"), formatLabel).toMatch(fileStart);
    await expect(exportDialog(page)).toBeHidden();
  }
}
