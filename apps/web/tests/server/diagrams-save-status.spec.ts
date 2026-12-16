// The save status of the server build's editor (DM-03.2) and the diagram's own autosave in
// Diagram settings (DM-05.6), against the real binary. Each test starts its own fresh server
// (server-fixture.ts) and stores the online shop (autosave on, 20 seconds) through the API. The
// status words are lower case on screen: "unsaved changes", "saving...", "saved now", "not saved".
import type { Page, Request } from "@playwright/test";

import {
  failSaves,
  isOnlineShopAddress,
  isOnlineShopSave,
  onlineShopId,
  onlineShopText,
  openOnlineShopFromServer,
  renameDiagram,
  stopFailingSaves,
  storedDiagram,
  storedDocument,
  turnAutosaveOff,
} from "./diagram-steps";
import { expect, test } from "./server-fixture";

const conflictSentence = "This diagram was changed in another tab or browser.";
const serverErrorMessage = "The database is busy.";
/** Longer than autosave's quiet wait (one second, PG-17.1), for a check that nothing was sent. */
const longerThanAutosaveMilliseconds = 2500;

/** Every save (PUT) the page sends for the online shop, from now on. */
function recordSaves(page: Page): Request[] {
  const saves: Request[] = [];
  page.on("request", (request) => {
    if (request.method() === "PUT" && isOnlineShopAddress(new URL(request.url()))) {
      saves.push(request);
    }
  });
  return saves;
}

/**
 * Holds the online shop's saves (PUT) until `releaseSaves` is called, then lets them reach the
 * server; any other request goes through at once.
 */
async function holdSaves(page: Page): Promise<{ releaseSaves: () => void }> {
  let releaseSaves = () => {};
  const savesReleased = new Promise<void>((resolve) => {
    releaseSaves = resolve;
  });
  await page.route(isOnlineShopAddress, async (route) => {
    if (route.request().method() === "PUT") {
      await savesReleased;
    }
    await route.continue();
  });
  return { releaseSaves };
}

test("DM-03.2 the save status reads unsaved changes, saving..., then saved with the time", async ({
  page,
}) => {
  await openOnlineShopFromServer(page);
  // Autosave off, so the unsaved state stays until Save (DM-03.1: Save works with autosave off).
  await turnAutosaveOff(page);
  await renameDiagram(page, "Corner shop");
  const status = page.getByTestId("saved-state");
  await expect(status).toHaveText(/^unsaved changes/);
  expect(await storedDiagram(page)).toEqual({ revision: 1, name: "Online shop" });

  const { releaseSaves } = await holdSaves(page);
  const saveAnswer = page.waitForResponse(isOnlineShopSave);
  await page.keyboard.press("ControlOrMeta+s");
  await expect(status).toHaveText(/^saving\.\.\./);

  releaseSaves();
  expect((await saveAnswer).status()).toBe(200);
  await expect(status).toHaveText(/^saved now/);
  expect(await storedDiagram(page)).toEqual({ revision: 2, name: "Corner shop" });
});

test("DM-03.2 a failed save shows not saved with the reason", async ({ page }) => {
  await openOnlineShopFromServer(page);
  await failSaves(page, (route) =>
    route.fulfill({
      status: 500,
      json: { error: { code: "internal", message: serverErrorMessage } },
    }),
  );

  await renameDiagram(page, "Corner shop");
  const status = page.getByTestId("saved-state");
  await expect(status).toHaveText("not saved");
  await expect(status).toHaveAttribute("title", serverErrorMessage);
  await expect(page.getByTestId("editor-title")).toHaveText("Corner shop");
  expect(await storedDiagram(page)).toEqual({ revision: 1, name: "Online shop" });

  // The server answers again: Save (a click on the status) saves the kept changes.
  await stopFailingSaves(page);
  const retriedSave = page.waitForResponse(isOnlineShopSave);
  await status.click();
  expect((await retriedSave).status()).toBe(200);
  await expect(status).toHaveText(/^saved now/);
  expect(await storedDiagram(page)).toEqual({ revision: 2, name: "Corner shop" });
});

test("DM-03.2 a conflict shows the Reload or Save as a copy choice", async ({ page }) => {
  await openOnlineShopFromServer(page);

  // Another browser saves first: the server moves on to revision 2.
  const otherSave = await page.request.put(`/api/diagrams/${onlineShopId}?base_revision=1`, {
    data: onlineShopText.replace('"name": "Online shop"', '"name": "Village shop"'),
    headers: { "Content-Type": "application/json" },
  });
  expect(otherSave.status()).toBe(200);
  expect(await storedDiagram(page)).toEqual({ revision: 2, name: "Village shop" });

  const conflictingSave = page.waitForResponse(isOnlineShopSave);
  await renameDiagram(page, "Corner shop");
  expect((await conflictingSave).status()).toBe(409);
  const question = page.getByRole("dialog", { name: "Saved somewhere else" });
  await expect(question).toBeVisible();
  await expect(question).toContainText(conflictSentence);
  await expect(question.getByRole("button", { name: "Reload" })).toBeVisible();
  await expect(question.getByRole("button", { name: "Save as a copy" })).toBeVisible();

  await question.getByRole("button", { name: "Close" }).click();
  const status = page.getByTestId("saved-state");
  await expect(status).toHaveText("not saved");
  await expect(status).toHaveAttribute("title", conflictSentence);
  expect(await storedDiagram(page)).toEqual({ revision: 2, name: "Village shop" });
});

test("DM-05.6 Diagram settings on the server build shows Autosave on with 20 seconds, and turning it off stops saving", async ({
  page,
}) => {
  await openOnlineShopFromServer(page);
  await page
    .getByRole("navigation", { name: "Menu" })
    .getByRole("button", { name: "File" })
    .click();
  await page.getByRole("menuitem", { name: "Diagram settings" }).click();
  const dialog = page.getByRole("dialog", { name: "Diagram settings" });
  await expect(dialog.getByRole("checkbox", { name: "Autosave" })).toBeChecked();
  const intervals = dialog.getByRole("radiogroup", { name: "Save at least every" });
  await expect(intervals.getByRole("radio", { name: "20 seconds" })).toBeChecked();
  await expect(intervals.getByRole("radio", { name: "1 minute" })).not.toBeChecked();
  await expect(intervals.getByRole("radio", { name: "5 minutes" })).not.toBeChecked();
  await dialog.getByRole("button", { name: "Cancel" }).click();
  await expect(dialog).toBeHidden();

  // Off takes effect at once, with no reload: an edit is never sent by itself.
  const saves = recordSaves(page);
  await turnAutosaveOff(page);
  await renameDiagram(page, "Corner shop");
  await page.waitForTimeout(longerThanAutosaveMilliseconds);
  expect(saves).toEqual([]);
  const status = page.getByTestId("saved-state");
  await expect(status).toHaveText(/^unsaved changes/);

  // Save stores the setting with the diagram: autosave_seconds is null.
  const saveAnswer = page.waitForResponse(isOnlineShopSave);
  await page.keyboard.press("ControlOrMeta+s");
  expect((await saveAnswer).status()).toBe(200);
  await expect(status).toHaveText(/^saved now/);
  const { revision, document } = await storedDocument(page);
  expect(revision).toBe(2);
  expect(document.name).toBe("Corner shop");
  expect(document.settings.autosave_seconds).toBeNull();
});
