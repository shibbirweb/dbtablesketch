// Steps of the data dictionary's tests (DC-05, EX-09), shared by the static build and the server
// build: its two ways to a download, the file read back, and what the page asks for meanwhile.
import { readFileSync } from "node:fs";

import { expect, type Page } from "@playwright/test";

import { readPdf, type ReadPdf } from "../../src/lib/features/docs/pdf/read-pdf.ts";

import { docsTable, onlineShopDiagram } from "./docs-pages";
import { downloadBytes, exportDialog, openExportWithFormat } from "./export-images-pages";
import { allowClipboard, clipboardText } from "./manage-access-pages";
import { isInMemoryUrl } from "./offline-pages";

export const pdfFormatLabel = "Data dictionary (PDF)";
export const pdfFileName = "online-shop-data-dictionary.pdf";
export const tableNames = onlineShopDiagram.schema.tables.map(({ name }) => name).toSorted();

export const downloadPdfButton = (page: Page) =>
  page.getByRole("banner").getByRole("button", { name: "Download PDF" });

export async function readPdfBytes(bytes: Buffer): Promise<ReadPdf> {
  expect(bytes.subarray(0, 5).toString("latin1")).toBe("%PDF-");
  return readPdf(new Blob([new Uint8Array(bytes)]));
}

/** The names at the top of the tables' pages, sorted, when each table fits its page. */
export const firstWords = (pdf: ReadPdf) =>
  pdf.pages
    .slice(2)
    .map(({ text }) => text.trimStart().split(/\s/)[0]!)
    .toSorted();

/** Download PDF in the docs' bar; the online shop's file has a page for each table and two more. */
export async function downloadPdfFromDocs(page: Page): Promise<ReadPdf> {
  const downloadPromise = page.waitForEvent("download");
  await downloadPdfButton(page).click();
  const download = await downloadPromise;
  expect(download.suggestedFilename()).toBe(pdfFileName);
  const pdf = await readPdfBytes(readFileSync(await download.path()));
  expect(pdf.pages).toHaveLength(tableNames.length + 2);
  return pdf;
}

/** Data dictionary (PDF) in the export dialog, for a scope by its label. */
export async function downloadPdfFromEditor(
  page: Page,
  scopeLabel = "Whole diagram",
): Promise<ReadPdf> {
  const dialog = await openExportWithFormat(page, pdfFormatLabel);
  await dialog.getByText(scopeLabel, { exact: true }).click();
  await expect(dialog).toContainText("This format has no options.");
  await expect(dialog.locator("[data-export-file-name]")).toHaveText(pdfFileName);
  const pdf = await readPdfBytes(await downloadBytes(page, dialog));
  await expect(exportDialog(page)).toBeHidden();
  return pdf;
}

/** Every address the page and its workers ask for from now on, but for those in memory. */
export function recordRequests(page: Page): string[] {
  const addresses: string[] = [];
  page.context().on("request", (request) => {
    if (!isInMemoryUrl(request.url())) {
      addresses.push(request.url());
    }
  });
  return addresses;
}

/** EX-09.3: everything came from where the app is. */
export function expectOnlyOwnHost(page: Page, addresses: string[]): void {
  const { origin } = new URL(page.url());
  expect(addresses.length).toBeGreaterThan(0);
  expect(addresses.filter((address) => new URL(address).origin !== origin)).toEqual([]);
}

/** The whole way (DC-01 to DC-07): editor, docs, search, a column's link, the PDF, and back. */
export async function checkDocsFromEditorAndBack(page: Page, editorPath: string): Promise<void> {
  await allowClipboard(page);
  const requests = recordRequests(page);
  const heading = (name: string) => page.getByRole("heading", { level: 1, name, exact: true });
  await page.getByRole("banner").getByRole("link", { name: "Docs", exact: true }).click();
  await expect(page).toHaveURL(`${editorPath}/docs`);
  await docsTable(page, "orders").getByRole("link").first().click();
  await expect(heading("orders")).toBeVisible();

  await page.keyboard.press("ControlOrMeta+k");
  await page.getByRole("combobox", { name: "Search tables and columns" }).fill("users.email");
  await expect(page.getByRole("option")).toHaveCount(1);
  await page.keyboard.press("Enter");
  await expect(heading("users")).toBeVisible();
  await page.locator('[id="column-email"]').hover();
  await page.getByRole("button", { name: "Copy link to email", exact: true }).click();
  const linkPath = `${editorPath}/docs/users#column-email`;
  await expect.poll(() => clipboardText(page)).toBe(new URL(linkPath, page.url()).href);

  await downloadPdfFromDocs(page);
  expectOnlyOwnHost(page, requests);

  await page.getByRole("link", { name: "Back to diagram" }).click();
  await expect(page).toHaveURL(editorPath);
  await expect(page.locator("[data-table-node]").first()).toBeVisible();

  await page.goto(linkPath);
  await expect(page.locator("[data-docs-linked]")).toHaveAttribute("id", "column-email");
}
