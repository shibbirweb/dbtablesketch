// Downloads the open diagram in every format the editor writes, one after another, for the tests
// that show each still works (EX-11.2): with the network gone (PG-10.2) and on the server build.
import { readFileSync } from "node:fs";

import { expect, type Page } from "@playwright/test";

import { exportDialog, openExportWithFormat } from "./export-images-pages";

type WrittenFormat = {
  formatLabel: string;
  fileStart: RegExp;
  mediaType: string;
  loadsWithFirstFile?: true;
};

const sqlFile = { fileStart: /^[\s\S]*CREATE TABLE /, mediaType: "application/sql" };

/** The formats the editor writes of a PostgreSQL diagram, with how each one's file begins. */
const writtenFormats: WrittenFormat[] = [
  { formatLabel: "PostgreSQL", ...sqlFile },
  { formatLabel: "WebP", fileStart: /^RIFF/, mediaType: "image/webp" },
  { formatLabel: "PNG", fileStart: /^.PNG/, mediaType: "image/png" },
  { formatLabel: "JPG", fileStart: /^\u00ff\u00d8\u00ff/, mediaType: "image/jpeg" },
  { formatLabel: "SVG", fileStart: /^<svg /, mediaType: "image/svg+xml" },
  { formatLabel: "DBML", fileStart: /^[\s\S]*Table /, mediaType: "text/plain" },
  { formatLabel: "JSON", fileStart: /^\{/, mediaType: "application/json" },
  { formatLabel: "Laravel migrations", fileStart: /^PK/, mediaType: "application/zip" },
  {
    formatLabel: "Laravel Blueprint",
    fileStart: /^[\s\S]*\nmodels:\n/,
    mediaType: "application/yaml",
  },
  { formatLabel: "AdonisJS migrations", fileStart: /^PK/, mediaType: "application/zip" },
  { formatLabel: "Markdown for AI", fileStart: /^# /, mediaType: "text/markdown" },
  // Its writer is not loaded ahead (DC-05.4), so a first one needs the network.
  {
    formatLabel: "Data dictionary (PDF)",
    fileStart: /^%PDF-/,
    mediaType: "application/pdf",
    loadsWithFirstFile: true,
  },
];

type MediaTypeWindow = { fileMediaTypes?: string[] };

/** Notes the media type of every file the page hands to the browser from now on. */
async function noteMediaTypes(page: Page): Promise<void> {
  await page.evaluate(() => {
    const noted = window as unknown as MediaTypeWindow;
    if (noted.fileMediaTypes) {
      return;
    }
    const mediaTypes: string[] = [];
    noted.fileMediaTypes = mediaTypes;
    const createObjectUrl = URL.createObjectURL.bind(URL);
    URL.createObjectURL = (source: Blob | MediaSource) => {
      mediaTypes.push(source instanceof Blob ? source.type : "");
      return createObjectUrl(source);
    };
  });
}

/**
 * Exports the diagram in one format, and checks the file's name against the one the dialog shows,
 * its media type and how it begins.
 */
async function downloadFormat(page: Page, format: WrittenFormat): Promise<void> {
  const { formatLabel, fileStart, mediaType } = format;
  const dialog = await openExportWithFormat(page, formatLabel);
  await expect(dialog).not.toContainText("export is not available yet");
  const shownFileName = await dialog.locator("[data-export-file-name]").textContent();
  expect(shownFileName, formatLabel).toMatch(/^[a-z0-9-]+\.[a-z]+$/);
  await noteMediaTypes(page);
  const downloadPromise = page.waitForEvent("download");
  await dialog.getByRole("button", { name: "Download" }).click();
  const download = await downloadPromise;
  expect(download.suggestedFilename(), formatLabel).toBe(shownFileName);
  // The file is the last the page made: an image is drawn from one made before it.
  const lastMediaType = await page.evaluate(() =>
    (window as unknown as MediaTypeWindow).fileMediaTypes?.at(-1),
  );
  expect(lastMediaType, formatLabel).toBe(mediaType);
  const bytes = readFileSync(await download.path());
  expect(bytes.toString("latin1"), formatLabel).toMatch(fileStart);
  await expect(exportDialog(page)).toBeHidden();
}

/**
 * Exports the diagram once in every written format and checks each file is of that format. With the
 * network gone, only those whose writer is loaded ahead.
 */
export async function downloadEveryFormat(page: Page, { isOffline = false } = {}) {
  for (const format of writtenFormats) {
    if (isOffline && format.loadsWithFirstFile) {
      continue;
    }
    await downloadFormat(page, format);
  }
}

/** Exports a diagram as the SQL of its own dialect, by the format's label. */
export async function downloadSql(page: Page, formatLabel: string): Promise<void> {
  await downloadFormat(page, { formatLabel, ...sqlFile });
}
