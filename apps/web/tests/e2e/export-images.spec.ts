// Image export on the real editor (EX-07, EX-08, EX-01.2, part 8c of the core-handoff plan):
// WebP, PNG and JPG rasterized from our own SVG renderer, and SVG as drawn, for the chosen scope.
// The design preview writes only JSON (D4, D14), so these tests run on the real editor alone.
import { readFileSync } from "node:fs";

import { expect, test, type Download, type Locator, type Page } from "@playwright/test";

import { basePath } from "../../playwright.config";
import { clickHeader, openSample, tableCount } from "./canvas-behavior-pages";
import { generateDiagram } from "./canvas-diagrams";
import { readFixture } from "./design-parity-pages";
import { withoutFileSystemAccess } from "./diagram-files";

const exportDialog = (page: Page) => page.getByRole("dialog", { name: "Export" });

/** Opens the export dialog with Mod+E once the last one has closed, and picks a format. */
async function openExportWithFormat(page: Page, formatLabel: string): Promise<Locator> {
  const dialog = exportDialog(page);
  await expect(dialog).toBeHidden();
  await page.keyboard.press("ControlOrMeta+e");
  await expect(dialog).toBeVisible();
  await dialog.getByText(formatLabel, { exact: true }).click();
  await expect(dialog.getByRole("radio", { name: formatLabel, exact: true })).toBeChecked();
  return dialog;
}

/** Clicks Download and returns the downloaded file's bytes. */
async function downloadBytes(page: Page, dialog: Locator): Promise<Buffer> {
  const downloadPromise: Promise<Download> = page.waitForEvent("download");
  await dialog.getByRole("button", { name: "Download" }).click();
  const download = await downloadPromise;
  return readFileSync(await download.path());
}

/** The size the dialog shows for the image, as numbers. */
async function shownImageSize(dialog: Locator): Promise<{ width: number; height: number }> {
  const text = (await dialog.locator("[data-export-image-size]").textContent()) ?? "";
  const match = /([\d,]+) by ([\d,]+) px/.exec(text);
  if (!match) {
    throw new Error(`No image size in "${text}"`);
  }
  return {
    width: Number(match[1]!.replaceAll(",", "")),
    height: Number(match[2]!.replaceAll(",", "")),
  };
}

/** An image file's pixel size, read by the browser. */
async function pixelSizeOf(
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

type DrawnSvg = {
  isXml: boolean;
  tableIds: string[];
  /** Each drawn table's texts, by table id. */
  tableTexts: Record<string, string[]>;
  texts: string[];
};

/** The SVG parsed by the browser: the tables it draws and its texts. */
async function readSvg(page: Page, svgText: string): Promise<DrawnSvg> {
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

/** Whether a card shows the name, whole or cut with an ellipsis where the card truncates it. */
function showsName(texts: string[], name: string): boolean {
  return texts.some(
    (text) => text === name || (text.endsWith("…") && name.startsWith(text.slice(0, -1))),
  );
}

/**
 * Opens a diagram file from the start page. The view fits the diagram, so a wide one is drawn
 * at a small zoom, below the cut-off where the canvas draws table nodes: the status bar's table
 * count says it is open.
 */
async function openWideDiagram(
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

/** The online shop's table names (its fixture's table ids are the tables' names). */
function onlineShopTableNames(): string[] {
  return readFixture("online-shop")
    .diagram.schema.tables.map((table) => table.id)
    .sort();
}

const rasterFormats = [
  { label: "WebP", mediaType: "image/webp" },
  { label: "PNG", mediaType: "image/png" },
  { label: "JPG", mediaType: "image/jpeg" },
];

function hasMagicBytes(bytes: Buffer, mediaType: string): boolean {
  if (mediaType === "image/webp") {
    return (
      bytes.subarray(0, 4).toString("latin1") === "RIFF" &&
      bytes.subarray(8, 12).toString("latin1") === "WEBP"
    );
  }
  if (mediaType === "image/png") {
    return bytes.subarray(0, 4).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47]));
  }
  return bytes.subarray(0, 3).equals(Buffer.from([0xff, 0xd8, 0xff]));
}

test.describe("image export", () => {
  test("EX-07.1 WebP, PNG and JPG download at the chosen scale", async ({ page }) => {
    await openSample(page, "real");

    for (const { label, mediaType } of rasterFormats) {
      const dialog = await openExportWithFormat(page, label);
      const shownSize = await shownImageSize(dialog);
      const bytes = await downloadBytes(page, dialog);
      expect(hasMagicBytes(bytes, mediaType), `${label} magic bytes`).toBe(true);
      expect(await pixelSizeOf(page, bytes, mediaType)).toEqual(shownSize);
    }

    const standardDialog = await openExportWithFormat(page, "PNG");
    await standardDialog.getByText("Standard (1.25x)", { exact: true }).click();
    const standard = await pixelSizeOf(
      page,
      await downloadBytes(page, standardDialog),
      "image/png",
    );
    const largeDialog = await openExportWithFormat(page, "PNG");
    await largeDialog.getByText("Large (2x)", { exact: true }).click();
    const largeShown = await shownImageSize(largeDialog);
    const large = await pixelSizeOf(page, await downloadBytes(page, largeDialog), "image/png");
    expect(large).toEqual(largeShown);
    // 2x over 1.25x, each edge rounded up.
    expect(Math.abs(large.width - standard.width * 1.6)).toBeLessThanOrEqual(2);
    expect(Math.abs(large.height - standard.height * 1.6)).toBeLessThanOrEqual(2);
  });

  test("EX-08.1 SVG downloads with every table name as text", async ({ page }) => {
    await openSample(page, "real");
    const dialog = await openExportWithFormat(page, "SVG");
    await dialog.getByText("Transparent", { exact: true }).click();

    const svgText = (await downloadBytes(page, dialog)).toString("utf8");
    const svg = await readSvg(page, svgText);

    expect(svg.isXml).toBe(true);
    expect(svg.tableIds).toEqual(onlineShopTableNames());
    for (const tableName of onlineShopTableNames()) {
      expect(showsName(svg.tableTexts[tableName] ?? [], tableName), tableName).toBe(true);
    }
    expect(svgText).not.toContain("@font-face");
    expect(svgText).not.toContain("data-background");
  });

  test("EX-07.3 an image over the limits is refused before drawing", async ({ page }) => {
    // Two tables 9,000 units apart: at Large the image is over 16,384 px wide.
    const generated = generateDiagram(2, { name: "Far apart" });
    const diagram = JSON.parse(generated.text) as {
      schema: { tables: { id: string; name: string }[] };
      layout: { tables: Record<string, { x: number; y: number }> };
    };
    const [firstTable, secondTable] = diagram.schema.tables;
    diagram.layout.tables[firstTable!.id]!.x = 0;
    diagram.layout.tables[secondTable!.id]!.x = 9000;
    await openWideDiagram(page, { id: generated.id, text: JSON.stringify(diagram) }, 2);

    const dialog = await openExportWithFormat(page, "PNG");
    await dialog.getByText("Large (2x)", { exact: true }).click();
    await expect(dialog.locator("[data-export-image-size]")).toContainText("Too large");
    await expect(dialog.getByRole("button", { name: "Download" })).toBeDisabled();

    // EX-07.5: at Standard the whole diagram is drawn, both tables, whatever the view shows.
    await dialog.getByText("Standard (1.25x)", { exact: true }).click();
    await expect(dialog.locator("[data-export-image-size]")).not.toContainText("Too large");
    const shownSize = await shownImageSize(dialog);
    const png = await pixelSizeOf(page, await downloadBytes(page, dialog), "image/png");
    expect(png).toEqual(shownSize);
    expect(png.width).toBeGreaterThanOrEqual(Math.ceil((9000 + 240) * 1.25));

    const svgDialog = await openExportWithFormat(page, "SVG");
    const svg = await readSvg(page, (await downloadBytes(page, svgDialog)).toString("utf8"));
    expect(svg.tableIds).toEqual([firstTable!.id, secondTable!.id].sort());
    for (const table of [firstTable!, secondTable!]) {
      const texts = svg.tableTexts[table.id] ?? [];
      expect(texts).toContain(table.name);
      // Full detail: the columns are drawn, not only the header.
      expect(texts).toContain("id");
    }
  });

  test("EX-01.2 an image of the selected tables holds only them", async ({ page }) => {
    await openSample(page, "real");
    await clickHeader(page, "orders");
    const dialog = await openExportWithFormat(page, "SVG");
    await dialog.getByText("Selected tables", { exact: true }).click();

    const svg = await readSvg(page, (await downloadBytes(page, dialog)).toString("utf8"));

    expect(svg.tableIds).toEqual(["orders"]);
    expect(svg.texts).toContain("orders");
    const otherTableNames = onlineShopTableNames().filter((tableName) => tableName !== "orders");
    for (const tableName of otherTableNames) {
      expect(svg.texts, tableName).not.toContain(tableName);
    }
  });

  test("EX-01.2 SQL, JSON and DBML of the selected tables hold only them", async ({ page }) => {
    await openSample(page, "real");
    await clickHeader(page, "orders");
    await clickHeader(page, "users", ["Shift"]);

    const selectionText = async (formatLabel: string) => {
      const dialog = await openExportWithFormat(page, formatLabel);
      await dialog.getByText("Selected tables", { exact: true }).click();
      return (await downloadBytes(page, dialog)).toString("utf8");
    };

    const sql = await selectionText("PostgreSQL");
    const sqlTables = [...sql.matchAll(/CREATE TABLE ([^\s(]+)/g)].map((match) =>
      match[1]!.split(".").at(-1)!.replaceAll('"', ""),
    );
    expect(sqlTables.sort()).toEqual(["orders", "users"]);
    // orders references users inside the scope; lines to tables outside it are left out.
    const references = [...sql.matchAll(/REFERENCES ([^\s(]+)/g)].map((match) =>
      match[1]!.split(".").at(-1)!.replaceAll('"', ""),
    );
    expect(references.length).toBeGreaterThan(0);
    expect(new Set(references)).toEqual(new Set(["users"]));

    const json = JSON.parse(await selectionText("JSON")) as {
      schema: { tables: { name: string }[] };
    };
    expect(json.schema.tables.map((table) => table.name).sort()).toEqual(["orders", "users"]);

    const dbml = await selectionText("DBML");
    const dbmlTables = [...dbml.matchAll(/^Table ([^\s{[]+)/gm)].map((match) =>
      match[1]!.split(".").at(-1)!.replaceAll('"', ""),
    );
    expect(dbmlTables.sort()).toEqual(["orders", "users"]);
  });
});
