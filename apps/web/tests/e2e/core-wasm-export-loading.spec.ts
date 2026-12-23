// When `export.wasm`, which writes SQL, Markdown for AI and the framework exports, loads (D4 of the
// export module plan): at idle after `import.wasm`, only when such an export starts under
// Save-Data, again after a failed load, and without an import and an export waiting for each
// other's module.
import { readFileSync } from "node:fs";

import { expect, test, type Page } from "@playwright/test";

import {
  expectModuleLoaded,
  holdIdleCallbacks,
  moduleUrlPattern,
  newTablesCounts,
  openOnlineShopOnWasmCore,
  readNewTablesSql,
  recordWasmResponses,
  runHeldIdleCallbacks,
  turnOnSaveData,
  type WasmModuleName,
} from "./core-wasm-pages";
import { showReview } from "./import-dialog-pages";
import { goOfflineAfterPrefetch } from "./offline-pages";

const exportDialog = (page: Page) => page.getByRole("dialog", { name: "Export" });

/** Holds a module's responses until `release`, and counts its requests. */
async function holdModule(page: Page, moduleName: WasmModuleName) {
  let release: () => void = () => {};
  const released = new Promise<void>((resolve) => {
    release = resolve;
  });
  let requests = 0;
  await page.route(
    (url) => moduleUrlPattern(moduleName).test(url.pathname),
    async (route) => {
      requests += 1;
      await released;
      await route.continue();
    },
  );
  return { release: () => release(), requests: () => requests };
}

/** Counts the export module's responses. */
function exportModuleResponses(page: Page) {
  const wasmResponses = recordWasmResponses(page);
  const count = () =>
    wasmResponses.filter((response) =>
      moduleUrlPattern("export").test(new URL(response.url()).pathname),
    ).length;
  return { wasmResponses, count };
}

/** Opens the export dialog and picks Laravel Blueprint. */
async function chooseBlueprint(page: Page) {
  await page.keyboard.press("ControlOrMeta+e");
  await exportDialog(page).getByText("Laravel Blueprint", { exact: true }).click();
}

const clickDownload = (page: Page) =>
  exportDialog(page).getByRole("button", { name: "Download" }).click();

/** Downloads the draft from the open export dialog and checks it is the online shop's. */
async function downloadDraft(page: Page) {
  const downloadPromise = page.waitForEvent("download");
  await clickDownload(page);
  const download = await downloadPromise;
  expect(download.suggestedFilename()).toBe("draft.yaml");
  expect(readFileSync(await download.path(), "utf8")).toContain("  OrderItem:\n");
}

/** Downloads the online shop as SQL, then as Markdown for AI, and checks both files. */
async function downloadSqlAndMarkdown(page: Page) {
  for (const { formatName, fileName, part } of [
    { formatName: "PostgreSQL", fileName: /\.sql$/, part: "CREATE TABLE order_items (" },
    { formatName: "Markdown for AI", fileName: /-for-ai\.md$/, part: "\n### order_items\n" },
  ]) {
    await page.keyboard.press("ControlOrMeta+e");
    await exportDialog(page).getByText(formatName, { exact: true }).click();
    const downloadPromise = page.waitForEvent("download");
    await clickDownload(page);
    const download = await downloadPromise;
    expect(download.suggestedFilename()).toMatch(fileName);
    expect(readFileSync(await download.path(), "utf8")).toContain(part);
    await expect(exportDialog(page)).toBeHidden();
  }
}

test.describe("loading export.wasm", () => {
  test("export.wasm is fetched once at idle, after import.wasm, and an export fetches nothing more", async ({
    page,
  }) => {
    await holdIdleCallbacks(page);
    const importModule = await holdModule(page, "import");
    const exportModule = await holdModule(page, "export");
    exportModule.release();
    await openOnlineShopOnWasmCore(page);
    await expect(page.locator("[data-table-node]").first()).toBeVisible();
    expect(exportModule.requests()).toBe(0);

    await runHeldIdleCallbacks(page);
    await expect.poll(importModule.requests).toBe(1);
    expect(exportModule.requests()).toBe(0);
    importModule.release();
    await expect.poll(exportModule.requests).toBe(1);

    await chooseBlueprint(page);
    await downloadDraft(page);
    expect(exportModule.requests()).toBe(1);
  });

  test("with Save-Data on, export.wasm is fetched only when an export it writes starts", async ({
    page,
  }) => {
    await turnOnSaveData(page);
    const exportResponses = exportModuleResponses(page);
    await openOnlineShopOnWasmCore(page);
    await expect(page.locator("html")).toHaveAttribute("data-app-code-prefetched", "true");
    expect(exportResponses.count()).toBe(0);

    await chooseBlueprint(page);
    await downloadDraft(page);
    await expectModuleLoaded(exportResponses.wasmResponses, "export");
    expect(exportResponses.count()).toBe(1);
  });

  test("with Save-Data on, a SQL export fetches export.wasm and a Markdown export after it does not", async ({
    page,
  }) => {
    await turnOnSaveData(page);
    const exportResponses = exportModuleResponses(page);
    await openOnlineShopOnWasmCore(page);
    await expect(page.locator("html")).toHaveAttribute("data-app-code-prefetched", "true");
    expect(exportResponses.count()).toBe(0);

    await downloadSqlAndMarkdown(page);
    await expectModuleLoaded(exportResponses.wasmResponses, "export");
    expect(exportResponses.count()).toBe(1);
  });

  test("an import is read while export.wasm still loads", async ({ page }) => {
    const exportModule = await holdModule(page, "export");
    await openOnlineShopOnWasmCore(page);
    await expect.poll(exportModule.requests).toBe(1);

    const dialog = await readNewTablesSql(page);
    await showReview(dialog);
    await expect(dialog.locator("[data-import-counts]")).toHaveText(newTablesCounts);
    exportModule.release();
  });

  test("an export is written while import.wasm still loads", async ({ page }) => {
    const importModule = await holdModule(page, "import");
    await openOnlineShopOnWasmCore(page);
    await expect.poll(importModule.requests).toBe(1);

    await chooseBlueprint(page);
    await downloadDraft(page);
    importModule.release();
  });

  test("an export whose module cannot load says so, and the next one loads it again", async ({
    page,
  }) => {
    await turnOnSaveData(page);
    let moduleRequests = 0;
    await page.route(
      (url) => moduleUrlPattern("export").test(url.pathname),
      async (route) => {
        moduleRequests += 1;
        if (moduleRequests === 1) {
          await route.abort("internetdisconnected");
          return;
        }
        await route.continue();
      },
    );
    await openOnlineShopOnWasmCore(page);
    await chooseBlueprint(page);
    await clickDownload(page);
    await expect(page.getByText(/^The export module could not load: /)).toBeVisible();
    await expect(exportDialog(page)).toBeVisible();

    await downloadDraft(page);
    expect(moduleRequests).toBe(2);
  });

  test("PG-10.2 with the network gone after load, a framework export still downloads", async ({
    page,
  }) => {
    await openOnlineShopOnWasmCore(page);
    const failedRequestUrls = await goOfflineAfterPrefetch(page);
    await chooseBlueprint(page);
    await downloadDraft(page);
    expect(failedRequestUrls).toEqual([]);
  });

  test("PG-10.2 with the network gone after load, SQL and Markdown for AI still download", async ({
    page,
  }) => {
    await openOnlineShopOnWasmCore(page);
    const failedRequestUrls = await goOfflineAfterPrefetch(page);
    await downloadSqlAndMarkdown(page);
    expect(failedRequestUrls).toEqual([]);
  });
});
