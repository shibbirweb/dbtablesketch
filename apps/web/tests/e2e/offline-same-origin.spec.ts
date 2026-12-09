// The app calls no server but its own static files (PG-10.2): every request in a session, online,
// goes to the app's own origin. The docs and source code links in Help > About open in a new tab
// when clicked; the app never requests them.
import { readFileSync } from "node:fs";

import { expect, test } from "@playwright/test";

import { basePath } from "../../playwright.config";
import { tableCount } from "./canvas-behavior-pages";
import { saveInBrowser } from "./diagram-files";
import { isInMemoryUrl } from "./offline-pages";

test("PG-10.2 every request in a session goes to the app's own origin", async ({ page }) => {
  const requestUrls: string[] = [];
  page.context().on("request", (request) => {
    requestUrls.push(request.url());
  });

  await page.goto(`${basePath}/`);
  await page.getByRole("button", { name: "New diagram" }).click();
  const newDiagramDialog = page.getByRole("dialog", { name: "New diagram" });
  await newDiagramDialog.getByRole("textbox", { name: "Name" }).fill("Same origin");
  await newDiagramDialog.getByRole("radio", { name: "PostgreSQL" }).check();
  await newDiagramDialog.getByRole("button", { name: "Create" }).click();
  await expect(page.getByTestId("editor-title")).toHaveText("Same origin");

  await page
    .getByRole("toolbar", { name: "Canvas tools" })
    .getByRole("button", { name: "Table", exact: true })
    .click();
  await expect(tableCount(page)).toContainText(/(^|\D)1 tables? /);
  await saveInBrowser(page);

  await page.getByRole("button", { name: "File", exact: true }).click();
  await page.getByRole("menuitem", { name: "Export", exact: true }).click();
  await page.getByRole("menuitem", { name: "PostgreSQL" }).click();
  const exportDialog = page.getByRole("dialog", { name: "Export" });
  await expect(exportDialog).toBeVisible();
  const downloading = page.waitForEvent("download");
  await exportDialog.getByRole("button", { name: "Download" }).click();
  expect(readFileSync(await (await downloading).path(), "utf8")).toContain("CREATE TABLE");
  await expect(exportDialog).toBeHidden();

  await page.getByRole("button", { name: "Help", exact: true }).click();
  await page.getByRole("menuitem", { name: "About DBTableSketch" }).click();
  const about = page.getByRole("dialog", { name: "About DBTableSketch" });
  await expect(about).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(about).toHaveCount(0);

  await page.getByRole("link", { name: "Back to your diagrams" }).click();
  const savedDiagrams = page.getByRole("list", { name: "Your diagrams" });
  await savedDiagrams.getByRole("link", { name: "Same origin" }).click();
  await expect(page.getByTestId("editor-title")).toHaveText("Same origin");
  await expect(tableCount(page)).toContainText(/(^|\D)1 tables? /);

  const appOrigin = new URL(page.url()).origin;
  expect(requestUrls.length).toBeGreaterThan(0);
  expect(
    requestUrls.filter((url) => !isInMemoryUrl(url) && new URL(url).origin !== appOrigin),
  ).toEqual([]);
});
