// Static mode with the network gone once the app has loaded (PG-10.2, D3 of the offline and deep
// links plan): the app prefetches its on-demand code after start, so the list, the editor and a
// second core session still work offline. A reload offline needs install (PG-18) and is not tested.
import { expect, test, type Page } from "@playwright/test";

import { basePath } from "../../playwright.config";
import { minutesAgo, saveDiagramsInBrowser } from "./browser-storage";
import { openSample, tableCount } from "./canvas-behavior-pages";
import { blogFileText, chooseFileMenuItem } from "./diagram-files";

const blogTableTotal = (JSON.parse(blogFileText) as { schema: { tables: unknown[] } }).schema.tables
  .length;

/** Waits until the app has loaded its on-demand code, then blocks the network. */
async function goOfflineAfterPrefetch(page: Page) {
  await expect(page.locator("html")).toHaveAttribute("data-app-code-prefetched", "true");
  await page.context().setOffline(true);
}

test.describe("offline after load", () => {
  test("PG-10.2 with the network gone after load, a new diagram opens in the editor", async ({
    page,
  }) => {
    await page.goto(`${basePath}/`);
    await goOfflineAfterPrefetch(page);

    await page.getByRole("button", { name: "New diagram" }).click();
    await page
      .getByRole("dialog", { name: "New diagram" })
      .getByRole("button", { name: "Create" })
      .click();

    await expect(page).toHaveURL(new RegExp(`${basePath}/d/[^/]+$`));
    await expect(page.getByTestId("editor-title")).toHaveText("Untitled diagram");
    await page
      .getByRole("toolbar", { name: "Canvas tools" })
      .getByRole("button", { name: "Table", exact: true })
      .click();
    await expect(tableCount(page)).toContainText(/(^|\D)1 tables? /);
    await expect(page.locator("[data-table-node]")).toHaveCount(1);
  });

  test("PG-10.2 with the network gone after load, a saved diagram opens from the list", async ({
    page,
  }) => {
    await page.goto(`${basePath}/`);
    await expect(page.getByText("No diagrams in this browser yet")).toBeVisible();
    await saveDiagramsInBrowser(page, [
      {
        id: "saved-blog",
        name: "Blog",
        dialect: "mysql",
        tableCount: blogTableTotal,
        savedAt: minutesAgo(5),
      },
    ]);
    await page.reload();
    await goOfflineAfterPrefetch(page);

    await page
      .getByRole("list", { name: "Your diagrams" })
      .getByRole("link", { name: "Blog" })
      .click();

    await expect(page).toHaveURL(new RegExp(`${basePath}/d/saved-blog$`));
    await expect(page.getByTestId("editor-title")).toHaveText("Blog");
    await expect(tableCount(page)).toContainText(new RegExp(`(^|\\D)${blogTableTotal} tables`));
    await expect(page.locator("[data-table-node]").first()).toBeVisible();
  });

  test("PG-10.2 with the network gone after the editor loaded, Make a copy starts a second core", async ({
    page,
  }) => {
    await openSample(page, "real");
    await goOfflineAfterPrefetch(page);
    const tableCountText = await tableCount(page).textContent();

    await chooseFileMenuItem(page, "Make a copy");
    const dialog = page.getByRole("dialog", { name: "Make a copy" });
    await expect(dialog.getByRole("radio", { name: /^A new diagram/ })).toBeChecked();
    await dialog.getByRole("button", { name: "Make a copy" }).click();

    await expect(page.getByTestId("editor-title")).toHaveText(/^Copy of /);
    await expect(tableCount(page)).toHaveText(tableCountText ?? "");
  });
});
