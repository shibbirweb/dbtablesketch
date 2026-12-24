// The static build shares only the snapshot link (SH-01.9, DM-09.4, snapshot-link.spec.ts): no
// choice of who can look, no badge, and no page at the addresses a server shares diagrams at.
import { expect, test } from "@playwright/test";

import { basePath } from "../../playwright.config";
import { saveDiagramsInBrowser } from "./browser-storage";
import { publicBadge } from "./manage-access-pages";
import { openSnapshotDialog, snapshotDialog } from "./snapshot-link-pages";

test("SH-01.9 PG-07.6 the addresses of shared diagrams, embeds and snapshots show the not found page", async ({
  page,
}) => {
  const shareId = "AAAAAAAAAAAAAAAAAAAAAA";
  for (const path of [
    "/s/anything",
    `/s/${shareId}`,
    `/s/${shareId}/versions/first`,
    "/embed/anything",
    `/embed/${shareId}`,
    `/snapshot/${shareId}`,
  ]) {
    await page.goto(`${basePath}${path}`);
    await expect(page.getByRole("heading", { name: "404" })).toBeVisible();
    await expect(page.getByText("Not Found", { exact: true })).toBeVisible();
    await expect(page.locator(".svelte-flow")).toHaveCount(0);
  }
});

test("SH-01.9 DM-09.4 Share has only the snapshot link, and nothing has a choice or a badge", async ({
  page,
}) => {
  await page.goto(`${basePath}/`);
  // The app has made its database by then.
  await expect(page.getByText("No diagrams in this browser yet")).toBeVisible();
  await saveDiagramsInBrowser(page, [
    {
      id: "orders",
      name: "Orders",
      dialect: "mysql",
      tableCount: 0,
      savedAt: new Date().toISOString(),
    },
  ]);
  await page.reload();
  const list = page.getByRole("list", { name: "Your diagrams" });
  await expect(list.getByRole("article")).toHaveCount(1);
  await expect(list.getByText(/\b(public|private)\b/i)).toHaveCount(0);

  await page.goto(`${basePath}/d/orders`);
  await expect(page.getByTestId("editor-title")).toHaveText("Orders");
  await expect(page.getByTestId("saved-state")).toBeVisible();
  await openSnapshotDialog(page);
  await expect(page.getByRole("menu")).toHaveCount(0);
  await expect(snapshotDialog(page).getByRole("button")).toHaveText(["Copy", "Close"]);
  await expect(snapshotDialog(page).getByRole("radiogroup")).toHaveCount(0);
  await page.keyboard.press("Escape");
  await expect(snapshotDialog(page)).toHaveCount(0);
  await expect(publicBadge(page)).toHaveCount(0);
  await page
    .getByRole("navigation", { name: "Menu" })
    .getByRole("button", { name: "File" })
    .click();
  await page.getByRole("menuitem", { name: "Diagram settings" }).click();
  const settings = page.getByRole("dialog", { name: "Diagram settings" });
  await expect(settings).toBeVisible();
  await expect(settings.getByRole("radiogroup", { name: "View access" })).toHaveCount(0);
});
