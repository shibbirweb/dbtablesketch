// When `import.wasm` loads: not before the editor has rendered, once at low priority when the app
// is idle, only when an import starts under Save-Data (CR-04.5), and an import started before it
// is ready waits for it (CR-04.6).
import { expect, test, type Page } from "@playwright/test";

import { tableCount } from "./canvas-behavior-pages";
import {
  expectModuleLoaded,
  moduleUrlPattern,
  newTablesCounts,
  openOnlineShopOnWasmCore,
  readNewTablesSql,
  recordWasmResponses,
} from "./core-wasm-pages";
import { expectStep, importReading, showReview } from "./import-dialog-pages";

/** Whether a URL is the import module's. */
const isImportModuleUrl = (url: string) => moduleUrlPattern("import").test(new URL(url).pathname);

/**
 * Keeps every `requestIdleCallback` until the test runs them (`runHeldIdleCallbacks`), so the
 * test decides when the app is idle.
 */
async function holdIdleCallbacks(page: Page) {
  await page.addInitScript(() => {
    const heldCallbacks: IdleRequestCallback[] = [];
    window.requestIdleCallback = (callback: IdleRequestCallback) => {
      heldCallbacks.push(callback);
      return heldCallbacks.length;
    };
    (window as unknown as { runHeldIdleCallbacks: () => void }).runHeldIdleCallbacks = () => {
      for (const callback of heldCallbacks.splice(0)) {
        callback({ didTimeout: false, timeRemaining: () => 50 });
      }
    };
  });
}

/** The priority Chromium gives each request for the import module, from the page's CDP session. */
async function recordImportModulePriorities(page: Page): Promise<string[]> {
  const priorities: string[] = [];
  const session = await page.context().newCDPSession(page);
  session.on("Network.requestWillBeSent", (event) => {
    if (isImportModuleUrl(event.request.url)) {
      priorities.push(event.request.initialPriority);
    }
  });
  await session.send("Network.enable");
  return priorities;
}

const importModuleResponses = (page: Page) => {
  const wasmResponses = recordWasmResponses(page);
  return {
    wasmResponses,
    count: () => wasmResponses.filter((response) => isImportModuleUrl(response.url())).length,
  };
};

test.describe("loading import.wasm", () => {
  test("CR-04.5 import.wasm is not requested before the editor has rendered, then fetched once at low priority when idle", async ({
    page,
  }) => {
    await holdIdleCallbacks(page);
    const priorities = await recordImportModulePriorities(page);
    const importResponses = importModuleResponses(page);

    await openOnlineShopOnWasmCore(page);
    await expect(page.locator("[data-table-node]").first()).toBeVisible();
    await expectModuleLoaded(importResponses.wasmResponses, "core");
    expect(priorities).toEqual([]);
    expect(importResponses.count()).toBe(0);

    await page.evaluate(() =>
      (window as unknown as { runHeldIdleCallbacks: () => void }).runHeldIdleCallbacks(),
    );
    await expectModuleLoaded(importResponses.wasmResponses, "import");
    expect(priorities).toHaveLength(1);
    expect(["Low", "VeryLow"]).toContain(priorities[0]);

    // The first import uses the module fetched at idle and fetches nothing more.
    const dialog = await readNewTablesSql(page);
    await showReview(dialog);
    await expect(dialog.locator("[data-import-counts]")).toHaveText(newTablesCounts);
    expect(importResponses.count()).toBe(1);
    expect(priorities).toHaveLength(1);
  });

  test("CR-04.5 with Save-Data on, import.wasm is fetched only when an import starts", async ({
    page,
  }) => {
    await page.addInitScript(() => {
      Object.defineProperty(Navigator.prototype, "connection", {
        configurable: true,
        get: () => ({ saveData: true }),
      });
    });
    const importResponses = importModuleResponses(page);

    const tableTotal = await openOnlineShopOnWasmCore(page);
    // The idle prefetch has run (app-prefetch.ts marks the page when it is done).
    await expect(page.locator("html")).toHaveAttribute("data-app-code-prefetched", "true");
    await expectModuleLoaded(importResponses.wasmResponses, "core");
    expect(importResponses.count()).toBe(0);

    const dialog = await readNewTablesSql(page);
    await showReview(dialog);
    await expect(dialog.locator("[data-import-counts]")).toHaveText(newTablesCounts);
    await expectModuleLoaded(importResponses.wasmResponses, "import");
    expect(importResponses.count()).toBe(1);

    await importReading(dialog);
    await expect(tableCount(page)).toContainText(new RegExp(`(^|\\D)${tableTotal + 2} tables`));
  });

  test("CR-04.6 an import started before import.wasm is ready waits for it and succeeds", async ({
    page,
  }) => {
    let releaseModule: () => void = () => {};
    const moduleReleased = new Promise<void>((resolve) => {
      releaseModule = resolve;
    });
    let moduleRequests = 0;
    await page.route(
      (url) => moduleUrlPattern("import").test(url.pathname),
      async (route) => {
        moduleRequests += 1;
        await moduleReleased;
        await route.continue();
      },
    );

    const tableTotal = await openOnlineShopOnWasmCore(page);
    const dialog = await readNewTablesSql(page);
    // The module's response is held (fetched at idle or by the import), so the import waits.
    await expect.poll(() => moduleRequests).toBe(1);
    await expect(dialog.getByRole("status")).toHaveText("Reading...");
    await expectStep(dialog, "Source");
    await expect(dialog.locator("[data-import-counts]")).toBeHidden();

    releaseModule();
    await showReview(dialog);
    await expect(dialog.locator("[data-import-counts]")).toHaveText(newTablesCounts);
    await importReading(dialog);
    await expect(tableCount(page)).toContainText(new RegExp(`(^|\\D)${tableTotal + 2} tables`));
    expect(moduleRequests).toBe(1);
  });
});
