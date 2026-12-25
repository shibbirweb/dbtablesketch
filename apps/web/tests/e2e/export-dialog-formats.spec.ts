// The export dialog's formats on both editors (EX-11.1), and AdonisJS migrations (EX-05): the
// version choice, and on the real editor the zip the core writes. `unzip` reads it, as it is on
// GitHub's runners.
import { execFileSync } from "node:child_process";

import { expect, test, type Page } from "@playwright/test";

import { openSample, sides } from "./canvas-behavior-pages";
import { readFixture } from "./design-parity-pages";
import { exportDialog, openExportWithFormat } from "./export-images-pages";

/** Every format by category, with how its description starts. */
const listedFormats: Record<string, [label: string, descriptionStart: string][]> = {
  SQL: [
    ["MySQL", "CREATE TABLE statements for MySQL"],
    ["MariaDB", "CREATE TABLE statements for MariaDB"],
    ["PostgreSQL", "CREATE TABLE statements for PostgreSQL"],
    ["SQL Server", "CREATE TABLE statements for SQL Server"],
    ["SQLite", "CREATE TABLE statements for SQLite"],
  ],
  Image: [
    ["WebP", "A small, sharp image"],
    ["PNG", "A lossless image"],
    ["JPG", "An image that opens anywhere"],
    ["SVG", "A vector image"],
  ],
  Code: [
    ["DBML", "The schema as DBML"],
    ["JSON", "Everything in the diagram"],
    ["Laravel migrations", "A zip with one migration class per table"],
    ["Laravel Blueprint", "A draft.yaml file"],
    ["AdonisJS migrations", "A zip with one Lucid migration per table"],
  ],
  Docs: [
    ["Markdown for AI", "The schema as Markdown"],
    ["Data dictionary (PDF)", "Every table and column"],
  ],
};

async function downloadZip(page: Page) {
  const downloadPromise = page.waitForEvent("download");
  await exportDialog(page).getByRole("button", { name: "Download" }).click();
  const download = await downloadPromise;
  return { fileName: download.suggestedFilename(), zipPath: await download.path() };
}

for (const side of sides) {
  test(`EX-11.1 the dialog lists every format with its description (${side})`, async ({ page }) => {
    await openSample(page, side);
    await page.keyboard.press("ControlOrMeta+e");
    const dialog = exportDialog(page);
    for (const [category, formats] of Object.entries(listedFormats)) {
      const group = dialog.getByRole("group", { name: category, exact: true });
      await expect(group.locator("label")).toHaveText(formats.map(([label]) => label));
      for (const [label, descriptionStart] of formats) {
        await group.getByText(label, { exact: true }).click();
        await expect(dialog.locator("[data-export-format-description]")).toContainText(
          descriptionStart,
        );
      }
    }
  });

  test(`EX-05.2 AdonisJS migrations offer AdonisJS 7, the default, and 6 (${side})`, async ({
    page,
  }) => {
    await openSample(page, side);
    const dialog = await openExportWithFormat(page, "AdonisJS migrations");
    const versions = dialog.getByRole("group", { name: "AdonisJS version" });
    await expect(versions.getByRole("radio")).toHaveCount(2);
    await expect(versions.getByRole("radio", { name: "AdonisJS 7" })).toBeChecked();
    await versions.getByText("AdonisJS 6", { exact: true }).click();
    await expect(versions.getByRole("radio", { name: "AdonisJS 6" })).toBeChecked();
  });
}

test("EX-05.1 EX-05.2 the sample downloads as a zip with one migration per table for each version", async ({
  page,
}) => {
  const { schema } = readFixture("online-shop").diagram;
  await openSample(page, "real");
  for (const version of ["7", "6"]) {
    const dialog = await openExportWithFormat(page, "AdonisJS migrations");
    await dialog.getByText(`AdonisJS ${version}`, { exact: true }).click();
    const { fileName, zipPath } = await downloadZip(page);
    await expect(dialog).toBeHidden();

    expect(fileName).toBe("online-shop-adonis-migrations.zip");
    const paths = execFileSync("unzip", ["-Z1", zipPath], { encoding: "utf8" }).trim().split("\n");
    const createdTables = paths.flatMap((path) => {
      const match = /^database\/migrations\/\d+_create_(\w+)_table\.ts$/.exec(path);
      return match ? [match[1]!] : [];
    });
    expect(createdTables.sort()).toEqual(schema.tables.map((table) => table.id).sort());
    const ordersPath = paths.find((path) => path.endsWith("_create_orders_table.ts"))!;
    const ordersFile = execFileSync("unzip", ["-p", zipPath, ordersPath], { encoding: "utf8" });
    expect(ordersFile).toContain(`AdonisJS ${version}`);
    expect(ordersFile).toContain("extends BaseSchema");
  }
});
