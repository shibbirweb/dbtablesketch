// Keeping the app's storage (PG-08.8): the first save asks the browser to keep it, and the diagram
// list says the browser may clear saved diagrams when it refuses. The browser's answer is faked,
// since a test browser decides it on its own.
import { expect, test, type Page } from "@playwright/test";

import { basePath } from "../../playwright.config";

import { openBlogFromTheList, saveInBrowser, withoutFileSystemAccess } from "./diagram-files";

const storageNote = (page: Page) => page.locator("[data-storage-note]");

/** Replaces `navigator.storage.persist` and `persisted` with ones that answer `isGranted` and count. */
async function fakeKeepStorageAnswer(page: Page, isGranted: boolean) {
  await page.addInitScript((answer) => {
    const counts = { persist: 0 };
    Object.defineProperty(window, "e2eKeepStorageCounts", { value: counts });
    Object.defineProperty(navigator.storage, "persisted", {
      configurable: true,
      value: async () => false,
    });
    Object.defineProperty(navigator.storage, "persist", {
      configurable: true,
      value: async () => {
        counts.persist += 1;
        return answer;
      },
    });
  }, isGranted);
}

async function persistCount(page: Page): Promise<number> {
  return page.evaluate(
    () =>
      (window as unknown as { e2eKeepStorageCounts: { persist: number } }).e2eKeepStorageCounts
        .persist,
  );
}

test.describe("keeping the app's storage", () => {
  test("PG-08.8 the first Save asks the browser to keep storage", async ({ page }) => {
    await fakeKeepStorageAnswer(page, true);
    await withoutFileSystemAccess(page);
    await openBlogFromTheList(page);
    expect(await persistCount(page)).toBe(0);

    await saveInBrowser(page);
    await expect.poll(() => persistCount(page)).toBe(1);

    // Once per page: the next Save does not ask again.
    await saveInBrowser(page);
    expect(await persistCount(page)).toBe(1);

    await page.getByRole("link", { name: "Back to your diagrams" }).click();
    await expect(page.getByRole("list", { name: "Your diagrams" })).toBeVisible();
    await expect(storageNote(page)).toHaveCount(0);
  });

  test("PG-08.8 the diagram list says the browser may clear diagrams when it refuses", async ({
    page,
  }) => {
    await fakeKeepStorageAnswer(page, false);
    await page.goto(`${basePath}/`);
    await expect(page.getByText("No diagrams in this browser yet")).toBeVisible();
    await expect(storageNote(page)).toHaveCount(0);

    // A new diagram is saved in this browser right away (the stored answer is Browser).
    await page.getByRole("button", { name: "New diagram" }).click();
    await page
      .getByRole("dialog", { name: "New diagram" })
      .getByRole("button", { name: "Create" })
      .click();
    await expect(page.getByTestId("editor-title")).toHaveText("Untitled diagram");
    await expect.poll(() => persistCount(page)).toBe(1);

    await page.getByRole("link", { name: "Back to your diagrams" }).click();
    await expect(storageNote(page)).toHaveText(
      "This browser may clear diagrams saved here when the disk runs low. To keep a copy, use Save as > This device or Download in the editor.",
    );
    await expect(storageNote(page)).toHaveAttribute("role", "note");

    // The refusal is remembered on the next visit.
    await page.reload();
    await expect(page.getByRole("list", { name: "Your diagrams" })).toBeVisible();
    await expect(storageNote(page)).toBeVisible();
  });
});
