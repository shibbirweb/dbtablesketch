// An export that stops the import worker (CR-04.7, CR-04.8 for exports): the person is told, the
// open diagram stays, and the next export and the next import work without reloading the page.
import { readFileSync } from "node:fs";

import { expect, test } from "@playwright/test";

import { generateDiagram, openDiagramFile } from "./canvas-diagrams";
import { newTablesCounts, readNewTablesSql } from "./core-wasm-pages";
import { exportDialog, openExportWithFormat } from "./export-images-pages";
import { showReview } from "./import-dialog-pages";

type TimeLimitWindow = { importTimeLimitForTests?: number };

test("an export past the time limit is stopped with a message, and the next export and import work", async ({
  page,
}) => {
  // Large enough that writing it takes far longer than the 1 ms limit the test sets.
  await openDiagramFile(page, generateDiagram(1000));
  await expect(page.locator("html")).toHaveAttribute("data-app-code-prefetched", "true");
  let pageLoads = 0;
  page.on("load", () => {
    pageLoads += 1;
  });
  await page.evaluate(() => {
    (window as unknown as TimeLimitWindow).importTimeLimitForTests = 1;
  });

  const dialog = await openExportWithFormat(page, "Markdown for AI");
  await dialog.getByRole("button", { name: "Download" }).click();
  await expect(page.getByText(/^The export took too long and was stopped\./)).toBeVisible();
  await expect(dialog).toBeVisible();

  await page.evaluate(() => {
    delete (window as unknown as TimeLimitWindow).importTimeLimitForTests;
  });
  const downloadPromise = page.waitForEvent("download");
  await dialog.getByRole("button", { name: "Download" }).click();
  const download = await downloadPromise;
  expect(readFileSync(await download.path(), "utf8")).toContain("\n### table_1000\n");
  await expect(exportDialog(page)).toBeHidden();

  const importDialog = await readNewTablesSql(page);
  await showReview(importDialog);
  await expect(importDialog.locator("[data-import-counts]")).toHaveText(newTablesCounts);
  expect(pageLoads).toBe(0);
});
