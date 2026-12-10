// Steps shared by the image export specs (EX-07, EX-08, SN-05): the export dialog, the downloaded
// bytes, an image's pixel size and the SVG parsed by the browser.
import { readFileSync } from "node:fs";

import { expect, type Download, type Locator, type Page } from "@playwright/test";

import { basePath } from "../../playwright.config";

import { tableCount } from "./canvas-behavior-pages";
import { withoutFileSystemAccess } from "./diagram-files";

export const exportDialog = (page: Page) => page.getByRole("dialog", { name: "Export" });

/** Opens the export dialog with Mod+E once the last one has closed, and picks a format. */
export async function openExportWithFormat(page: Page, formatLabel: string): Promise<Locator> {
  const dialog = exportDialog(page);
  await expect(dialog).toBeHidden();
  await page.keyboard.press("ControlOrMeta+e");
  await expect(dialog).toBeVisible();
  await dialog.getByText(formatLabel, { exact: true }).click();
  await expect(dialog.getByRole("radio", { name: formatLabel, exact: true })).toBeChecked();
  return dialog;
}

/** Clicks Download and returns the downloaded file's bytes. */
export async function downloadBytes(page: Page, dialog: Locator): Promise<Buffer> {
  const downloadPromise: Promise<Download> = page.waitForEvent("download");
  await dialog.getByRole("button", { name: "Download" }).click();
  const download = await downloadPromise;
  return readFileSync(await download.path());
}

/** An image file's pixel size, read by the browser. */
export async function pixelSizeOf(
  page: Page,
  bytes: Buffer,
  mediaType: string,
): Promise<{ width: number; height: number }> {
  return page.evaluate(
    async ({ base64, type }) => {
      const binary = atob(base64);
      const imageBytes = Uint8Array.from(binary, (character) => character.charCodeAt(0));
      const bitmap = await createImageBitmap(new Blob([imageBytes], { type }));
      return { width: bitmap.width, height: bitmap.height };
    },
    { base64: bytes.toString("base64"), type: mediaType },
  );
}

export type DrawnSvg = {
  isXml: boolean;
  tableIds: string[];
  /** Each drawn table's texts, by table id. */
  tableTexts: Record<string, string[]>;
  texts: string[];
};

/** The SVG parsed by the browser: the tables it draws and its texts. */
export async function readSvg(page: Page, svgText: string): Promise<DrawnSvg> {
  return page.evaluate((text) => {
    const svgDocument = new DOMParser().parseFromString(text, "image/svg+xml");
    const isXml =
      svgDocument.querySelector("parsererror") === null &&
      svgDocument.documentElement.localName === "svg";
    const textsIn = (element: Element) =>
      [...element.querySelectorAll("text")].map((textElement) => textElement.textContent ?? "");
    const tableTexts: Record<string, string[]> = {};
    for (const table of svgDocument.querySelectorAll("[data-table]")) {
      tableTexts[table.getAttribute("data-table") ?? ""] = textsIn(table);
    }
    return {
      isXml,
      tableIds: Object.keys(tableTexts).sort(),
      tableTexts,
      texts: textsIn(svgDocument.documentElement),
    };
  }, svgText);
}

/**
 * Opens a diagram file from the start page. The view fits the diagram, so a wide one is drawn
 * at a small zoom, below the cut-off where the canvas draws table nodes: the status bar's table
 * count says it is open.
 */
export async function openWideDiagram(
  page: Page,
  diagram: { id: string; text: string },
  tableTotal: number,
) {
  await withoutFileSystemAccess(page);
  await page.goto(`${basePath}/`);
  const chooser = page.waitForEvent("filechooser");
  await page.getByRole("button", { name: "Open file" }).click();
  await (
    await chooser
  ).setFiles({
    name: "far-apart.dbts.json",
    mimeType: "application/json",
    buffer: Buffer.from(diagram.text),
  });
  await expect(page).toHaveURL(new RegExp(`${basePath}/d/${diagram.id}$`));
  await expect(tableCount(page)).toContainText(new RegExp(`(^|\\D)${tableTotal} tables`));
  await expect(page.getByTestId("drawing-progress")).toHaveCount(0);
}
