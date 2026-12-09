// A crashed core worker (CR-02.4): the editor starts a new one, reopens the diagram from its
// recovery draft and says the work is restored but the undo history was lost. The crash is an
// uncaught error thrown inside the real worker, reached through Playwright, with no test hook in
// the app.
import { expect, test, type Page, type Worker } from "@playwright/test";

import { appOrigin } from "../../playwright.config";

import {
  openBlogFromTheList,
  renameDiagram,
  saveInBrowser,
  withoutFileSystemAccess,
} from "./diagram-files";
import { autosaveOffStorageState } from "./first-visit-answered";

// Edits stay unsaved until the test saves, as with Autosave off (PG-17.2).
test.use({ storageState: autosaveOffStorageState(appOrigin) });

const restoredMessage =
  "The editor stopped and restarted. Your work is restored, but the undo history was lost.";

/**
 * Whether a worker is the core: once the app has kept the worker's script (PG-10.2) the core
 * starts from a Blob URL, the app's only Blob worker.
 */
function isCoreWorkerUrl(url: string): boolean {
  return url.includes("core-worker") || url.startsWith("blob:");
}

/** The editor's core worker; `other` skips a worker that crashed before. */
async function coreWorkerOf(page: Page, other?: Worker): Promise<Worker> {
  let coreWorker: Worker | undefined;
  await expect(async () => {
    coreWorker = page.workers().find((worker) => isCoreWorkerUrl(worker.url()) && worker !== other);
    expect(coreWorker).toBeDefined();
  }).toPass();
  return coreWorker!;
}

/** Throws an uncaught error inside the core worker, which the page's Worker reports as `error`. */
async function crashCore(page: Page, other?: Worker): Promise<Worker> {
  const coreWorker = await coreWorkerOf(page, other);
  await coreWorker.evaluate(() => {
    setTimeout(() => {
      throw new Error("test crash");
    }, 0);
  });
  return coreWorker;
}

const undoButton = (page: Page) =>
  page.getByRole("toolbar", { name: "Canvas controls" }).getByRole("button", { name: "Undo" });

/** Opens the blog, saves it, renames it and waits for the recovery draft (written after ~1 s). */
async function renameWithRecoveryDraft(page: Page) {
  await withoutFileSystemAccess(page);
  await openBlogFromTheList(page);
  await saveInBrowser(page);
  await renameDiagram(page, "Company blog");
  await expect(undoButton(page)).toBeEnabled();
  await page.waitForTimeout(1_500);
}

test.describe("core crash recovery", () => {
  test("CR-02.4 a crashed core restarts and the diagram comes back from its recovery draft", async ({
    page,
  }) => {
    await renameWithRecoveryDraft(page);

    await crashCore(page);
    await expect(page.getByText(restoredMessage)).toBeVisible();
    await expect(page.getByTestId("editor-title")).toHaveText("Company blog");
    await expect(page.getByTestId("saved-state")).toContainText("unsaved changes");
    await expect(undoButton(page)).toBeDisabled();
  });

  test("CR-02.4 a second crash after the first restarts the core again", async ({ page }) => {
    await renameWithRecoveryDraft(page);

    const firstCore = await crashCore(page);
    await expect(page.getByText(restoredMessage)).toBeVisible();
    await expect(page.getByTestId("editor-title")).toHaveText("Company blog");

    // The first toast closes by itself, so the next one shows the second restart.
    await expect(page.getByText(restoredMessage)).toBeHidden({ timeout: 10_000 });

    await crashCore(page, firstCore);
    await expect(page.getByText(restoredMessage)).toBeVisible();
    await expect(page.getByTestId("editor-title")).toHaveText("Company blog");
    await expect(page.getByTestId("saved-state")).toContainText("unsaved changes");
    await expect(undoButton(page)).toBeDisabled();
  });
});
