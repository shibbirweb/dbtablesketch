// Diagram settings on the server build (DM-05): the same dialog as the static build plus autosave
// (DM-05.6); Apply is one undo step, a save keeps every field through a reload, and a rename keeps
// the diagram's URL (DM-05.7).
import {
  applySettings,
  applyWithEnter,
  openDiagramSettings,
  pressHistoryKey,
  readShownSettings,
  type ShownSettings,
} from "../e2e/diagram-settings-steps";

import {
  isOnlineShopSave,
  onlineShopId,
  openOnlineShopFromServer,
  pageInAnotherBrowser,
  storedDocument,
} from "./diagram-steps";
import { expect, test } from "./server-fixture";

/** The online shop as the server holds it, as the dialog shows it. */
const onlineShopSettings: ShownSettings = {
  name: "Online shop",
  description: "The design preview's sample, for the pixel comparison (CV-19.3).",
  lineNotation: "Crow's foot",
  tableColor: "Auto",
  columnType: "bigint",
  areCommentsCollapsed: false,
  codeRelationships: "Separate",
  autosave: "20 seconds",
};

/** Every field changed; autosave off, so the change stays unsaved until Save. */
const changedSettings: ShownSettings = {
  name: "Shop orders",
  description: "Orders and payments",
  lineNotation: "Labels",
  tableColor: "Teal",
  columnType: "varchar(100)",
  areCommentsCollapsed: true,
  codeRelationships: "In the column",
  autosave: "off",
};

test("DM-05.1 on the server the dialog also shows autosave", async ({ page }) => {
  await openOnlineShopFromServer(page);
  const dialog = await openDiagramSettings(page);
  await expect(dialog.getByRole("checkbox", { name: "Autosave" })).toBeChecked();
  expect(await readShownSettings(dialog)).toEqual(onlineShopSettings);
  await expect(dialog.getByRole("button", { name: "Apply" })).toBeDisabled();
});

test("DM-05.2 Apply on the server is one undo step and holds after a save and a reload", async ({
  page,
}) => {
  await openOnlineShopFromServer(page);
  const title = page.getByTestId("editor-title");
  const status = page.getByTestId("saved-state");

  await applySettings(page, await openDiagramSettings(page), changedSettings);
  await expect(title).toHaveText("Shop orders");
  await expect(status).toHaveText(/^unsaved changes/);

  // One undo restores every field, autosave too.
  await pressHistoryKey(page, "ControlOrMeta+z");
  await expect(title).toHaveText("Online shop");
  // Autosave is back on, so whatever the undo left unsaved is saved before the next step.
  await expect(status).toHaveText(/^saved /);
  const undoneDialog = await openDiagramSettings(page);
  expect(await readShownSettings(undoneDialog)).toEqual(onlineShopSettings);
  await page.keyboard.press("Escape");
  await expect(undoneDialog).toBeHidden();

  // Redo (autosave off again), Save, reload: the server and the dialog hold the new values.
  await pressHistoryKey(page, "ControlOrMeta+Shift+z");
  await expect(title).toHaveText("Shop orders");
  const saveAnswer = page.waitForResponse(isOnlineShopSave);
  await page.keyboard.press("ControlOrMeta+s");
  expect((await saveAnswer).status()).toBe(200);
  await expect(status).toHaveText(/^saved now/);
  const { document } = await storedDocument(page);
  expect(document.name).toBe("Shop orders");
  expect(document.settings.autosave_seconds).toBeNull();

  await page.reload();
  await expect(title).toHaveText("Shop orders");
  expect(await readShownSettings(await openDiagramSettings(page))).toEqual(changedSettings);
});

test("DM-05.7 a rename keeps the diagram's URL, so a link copied before still opens it", async ({
  page,
  browser,
  server,
}) => {
  await openOnlineShopFromServer(page);
  const keptUrl = page.url();
  expect(new URL(keptUrl).pathname).toBe(`/d/${onlineShopId}`);

  // Rename in Diagram settings, then save.
  const dialog = await openDiagramSettings(page);
  await dialog.getByRole("textbox", { name: "Name" }).fill("Corner market");
  await applyWithEnter(dialog);
  await expect(page.getByTestId("editor-title")).toHaveText("Corner market");
  const saveAnswer = page.waitForResponse(isOnlineShopSave);
  await page.keyboard.press("ControlOrMeta+s");
  expect((await saveAnswer).status()).toBe(200);
  await expect(page.getByTestId("saved-state")).toHaveText(/^saved now/);
  expect((await storedDocument(page)).document.name).toBe("Corner market");

  // The URL is the same, and the link copied before the rename opens the renamed diagram.
  expect(page.url()).toBe(keptUrl);
  const otherPage = await pageInAnotherBrowser(browser, server.origin);
  await otherPage.goto(keptUrl);
  await expect(otherPage.getByTestId("editor-title")).toHaveText("Corner market");
  expect(otherPage.url()).toBe(keptUrl);
  await otherPage.context().close();
});
