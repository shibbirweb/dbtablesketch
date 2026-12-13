// Import recovery on the WebAssembly core (`?core=wasm`): a statement that overflows the stack in
// `import.wasm` is reported as a failed statement while the rest imports, on a fresh instance
// from the kept module (CR-04.7), and an import past the import worker's time limit is stopped
// with a message (CR-04.8). Either way the next import works without reloading the page.
import { expect, test, type Page } from "@playwright/test";

import { tableCount } from "./canvas-behavior-pages";
import {
  moduleUrlPattern,
  newTablesCounts,
  openOnlineShopOnWasmCore,
  readNewTablesSql,
  recordWasmResponses,
} from "./core-wasm-pages";

/** Three tables; the middle one's default is a chain of 100,000 `1 +` terms. */
const deeplyNestedSql = `CREATE TABLE loyalty_members (id int PRIMARY KEY);
CREATE TABLE loyalty_totals (total int DEFAULT (${Array.from({ length: 100_000 }, () => "1").join(" + ")}));
CREATE TABLE loyalty_rewards (id int PRIMARY KEY);
`;

/** Many tables, so the parse takes many slices of about 20 ms. */
const manyTablesSql = Array.from(
  { length: 3000 },
  (_, index) => `CREATE TABLE archive_${index} (id int PRIMARY KEY, name varchar(40));`,
).join("\n");

/** Opens the import dialog and uploads `sqlText` as a file, which the dialog reads at once. */
async function uploadSql(page: Page, fileName: string, sqlText: string) {
  await page.keyboard.press("ControlOrMeta+i");
  const dialog = page.getByRole("dialog", { name: "Import" });
  await expect(dialog).toBeVisible();
  await dialog.getByText("Upload a file", { exact: true }).click();
  const fileChooser = page.waitForEvent("filechooser");
  await dialog.getByRole("button", { name: "Choose file" }).click();
  await (
    await fileChooser
  ).setFiles({ name: fileName, mimeType: "application/sql", buffer: Buffer.from(sqlText) });
  await expect(dialog.locator("[data-import-file-name]")).toHaveText(fileName);
  return dialog;
}

/** Counts the page's loads from now on, so a test can show it never reloaded. */
function countPageLoads(page: Page): () => number {
  let loads = 0;
  page.on("load", () => {
    loads += 1;
  });
  return () => loads;
}

test.describe("import recovery on the WebAssembly core", () => {
  test("CR-04.7 a statement that overflows import.wasm is a failed statement, the diagram is unchanged and the next import works", async ({
    page,
  }) => {
    const wasmResponses = recordWasmResponses(page);
    const tableTotal = await openOnlineShopOnWasmCore(page);
    const pageLoads = countPageLoads(page);

    const dialog = await uploadSql(page, "loyalty.sql", deeplyNestedSql);
    await expect(dialog.locator("[data-import-counts]")).toHaveText(
      "2 tables, 2 columns, 0 relationships, 0 indexes",
    );
    const log = dialog.locator("[data-import-log]");
    await expect(log).toContainText(
      "This statement could not be read (it is nested too deeply to read here)",
    );
    await expect(log).toContainText("Line 2");
    await expect(log).toContainText("Skipped: CREATE TABLE loyalty_totals");
    // Nothing changes until Import.
    await expect(tableCount(page)).toContainText(new RegExp(`(^|\\D)${tableTotal} tables`));

    await dialog.getByRole("button", { name: "Import", exact: true }).click();
    await expect(dialog).toBeHidden();
    await expect(tableCount(page)).toContainText(new RegExp(`(^|\\D)${tableTotal + 2} tables`));

    const nextDialog = await readNewTablesSql(page);
    await expect(nextDialog.locator("[data-import-counts]")).toHaveText(newTablesCounts);
    await nextDialog.getByRole("button", { name: "Import", exact: true }).click();
    await expect(nextDialog).toBeHidden();
    await expect(tableCount(page)).toContainText(new RegExp(`(^|\\D)${tableTotal + 4} tables`));

    expect(pageLoads()).toBe(0);
    // The fresh import worker got the compiled module the page kept: one fetch in all.
    const importModuleRequests = wasmResponses.filter((response) =>
      moduleUrlPattern("import").test(new URL(response.url()).pathname),
    );
    expect(importModuleRequests).toHaveLength(1);
  });

  test("CR-04.8 an import past the time limit is stopped with a message and the next import works", async ({
    page,
  }) => {
    const tableTotal = await openOnlineShopOnWasmCore(page);
    const pageLoads = countPageLoads(page);
    // The test hook: a 1 ms limit, far below one slice of about 20 ms.
    await page.evaluate(() => {
      (window as unknown as { importTimeLimitForTests?: number }).importTimeLimitForTests = 1;
    });

    const dialog = await uploadSql(page, "archive.sql", manyTablesSql);
    await expect(dialog.locator("[data-import-problem]")).toContainText(
      "The import took too long and was stopped.",
    );
    await expect(dialog.getByRole("button", { name: "Import", exact: true })).toBeDisabled();
    await page.keyboard.press("Escape");
    await expect(dialog).toBeHidden();
    await expect(tableCount(page)).toContainText(new RegExp(`(^|\\D)${tableTotal} tables`));

    await page.evaluate(() => {
      delete (window as unknown as { importTimeLimitForTests?: number }).importTimeLimitForTests;
    });
    const nextDialog = await readNewTablesSql(page);
    await expect(nextDialog.locator("[data-import-counts]")).toHaveText(newTablesCounts);
    await nextDialog.getByRole("button", { name: "Import", exact: true }).click();
    await expect(nextDialog).toBeHidden();
    await expect(tableCount(page)).toContainText(new RegExp(`(^|\\D)${tableTotal + 2} tables`));
    expect(pageLoads()).toBe(0);
  });
});
