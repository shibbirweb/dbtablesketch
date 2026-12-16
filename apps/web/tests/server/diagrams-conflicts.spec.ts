// Revision conflicts and failed saves in the server build's editor (SV-06.10, SV-06.11), against
// the real binary. A conflict needs one diagram open in two browsers (two browser contexts, since
// two tabs of one browser open the second read-only, PG-08.6); a failed save is a route that
// aborts the save request (no answer) or answers 500.
import type { Page, Response, Route } from "@playwright/test";

import {
  onlineShopId,
  openOnlineShop,
  openOnlineShopFromServer,
  pageInAnotherBrowser,
  renameDiagram,
  storeOnlineShop,
  storedDiagram,
} from "./diagram-steps";
import { expect, test } from "./server-fixture";

const conflictSentence = "This diagram was changed in another tab or browser.";
const offlineReason =
  "Could not reach the server, so the diagram is not saved. Your changes are kept in this tab; try again when the connection is back.";
const serverErrorMessage = "The database is busy.";
/** Longer than autosave's quiet wait (one second, PG-17.1), for a check that nothing was sent. */
const longerThanAutosaveMilliseconds = 2500;
/** The online shop's own address; its saves add `?base_revision=`. */
function isOnlineShopAddress(url: URL): boolean {
  return url.pathname === `/api/diagrams/${onlineShopId}`;
}

/** Fails the online shop's saves (PUT) with `failSave`; any other request goes through. */
async function failSaves(page: Page, failSave: (route: Route) => Promise<void>): Promise<void> {
  await page.route(isOnlineShopAddress, async (route) => {
    if (route.request().method() === "PUT") {
      await failSave(route);
      return;
    }
    await route.continue();
  });
}

/** Lets the online shop's saves through again. */
async function stopFailingSaves(page: Page): Promise<void> {
  await page.unroute(isOnlineShopAddress);
}

function isOnlineShopSave(response: Response): boolean {
  return (
    response.request().method() === "PUT" &&
    response.url().includes(`/api/diagrams/${onlineShopId}?`)
  );
}

/**
 * The online shop open in two browsers at revision 1; the first renames it to "Corner shop" and
 * autosaves (revision 2), then the second renames it to "Village shop" and its autosave answers
 * 409. Returns the second browser's page, showing the conflict question.
 */
async function conflictBetweenTwoBrowsers(
  page: Page,
  otherPage: Page,
): Promise<ReturnType<Page["getByRole"]>> {
  await openOnlineShop(otherPage);

  const firstSave = page.waitForResponse(isOnlineShopSave);
  await renameDiagram(page, "Corner shop");
  expect((await firstSave).status()).toBe(200);
  await expect(page.getByTestId("saved-state")).toHaveText(/^saved /);

  const conflictingSave = otherPage.waitForResponse(isOnlineShopSave);
  await renameDiagram(otherPage, "Village shop");
  expect((await conflictingSave).status()).toBe(409);
  const question = otherPage.getByRole("dialog", { name: "Saved somewhere else" });
  await expect(question).toBeVisible();
  await expect(question).toContainText(conflictSentence);
  return question;
}

test("SV-06.10 a conflict asks Reload or Save as a copy, and Reload opens the stored version", async ({
  page,
  browser,
  server,
}) => {
  await openOnlineShopFromServer(page);
  const otherPage = await pageInAnotherBrowser(browser, server.origin);
  const question = await conflictBetweenTwoBrowsers(page, otherPage);

  // Autosave waits for the answer: a further edit sends nothing, and the server keeps the first
  // browser's document.
  await question.getByRole("button", { name: "Close" }).click();
  await expect(question).toBeHidden();
  const savesAfterConflict: string[] = [];
  otherPage.on("request", (request) => {
    if (request.method() === "PUT") {
      savesAfterConflict.push(request.url());
    }
  });
  await renameDiagram(otherPage, "Market shop");
  await otherPage.waitForTimeout(longerThanAutosaveMilliseconds);
  expect(savesAfterConflict).toEqual([]);
  expect(await storedDiagram(page)).toEqual({ revision: 2, name: "Corner shop" });

  // The save status says why it is not saved, and a click on it asks again.
  const status = otherPage.getByTestId("saved-state");
  await expect(status).toHaveText("not saved");
  await expect(status).toHaveAttribute("title", conflictSentence);
  await status.click();
  await expect(question).toBeVisible();
  expect(savesAfterConflict).toEqual([]);

  await question.getByRole("button", { name: "Reload" }).click();
  await expect(question).toBeHidden();
  await expect(otherPage.getByTestId("editor-title")).toHaveText("Corner shop");
  await expect(status).toHaveText(/^saved /);
  expect(await storedDiagram(page)).toEqual({ revision: 2, name: "Corner shop" });

  // Editing goes on from the stored revision.
  const nextSave = otherPage.waitForResponse(isOnlineShopSave);
  await renameDiagram(otherPage, "Harbour shop");
  expect((await nextSave).status()).toBe(200);
  expect(await storedDiagram(page)).toEqual({ revision: 3, name: "Harbour shop" });
  await otherPage.context().close();
});

test("SV-06.10 Save as a copy saves this tab's version as a new diagram and opens it", async ({
  page,
  browser,
  server,
}) => {
  await openOnlineShopFromServer(page);
  const otherPage = await pageInAnotherBrowser(browser, server.origin);
  const question = await conflictBetweenTwoBrowsers(page, otherPage);

  await question.getByRole("button", { name: "Save as a copy" }).click();
  await expect(otherPage.getByTestId("editor-title")).toHaveText("Copy of Village shop");
  await expect(otherPage).not.toHaveURL(new RegExp(`/d/${onlineShopId}$`));
  const copyId = new URL(otherPage.url()).pathname.split("/").pop() ?? "";
  expect(copyId).toMatch(/^[0-9a-f-]{36}$/);
  await expect(otherPage.getByTestId("saved-state")).toHaveText(/^saved /);

  // The stored diagram keeps the first browser's version; the list holds both.
  expect(await storedDiagram(page)).toEqual({ revision: 2, name: "Corner shop" });
  expect(await storedDiagram(page, copyId)).toEqual({
    revision: 1,
    name: "Copy of Village shop",
  });
  const list = await page.request.get("/api/diagrams");
  expect(list.status()).toBe(200);
  const listedNames = ((await list.json()) as Array<{ name: string }>).map((item) => item.name);
  expect(listedNames.sort()).toEqual(["Copy of Village shop", "Corner shop"]);
  await otherPage.context().close();
});

test("SV-06.11 a save with no answer says not saved with the reason, keeps the changes and saves again", async ({
  page,
}) => {
  await openOnlineShopFromServer(page);
  await failSaves(page, (route) => route.abort("internetdisconnected"));

  await renameDiagram(page, "Corner shop");
  const status = page.getByTestId("saved-state");
  await expect(status).toHaveText("not saved");
  await expect(status).toHaveAttribute("title", offlineReason);
  await expect(page.getByTestId("editor-title")).toHaveText("Corner shop");
  expect(await storedDiagram(page)).toEqual({ revision: 1, name: "Online shop" });

  // The connection is back: Save (a click on the status) saves the kept changes.
  await stopFailingSaves(page);
  const retriedSave = page.waitForResponse(isOnlineShopSave);
  await status.click();
  expect((await retriedSave).status()).toBe(200);
  await expect(status).toHaveText(/^saved /);
  expect(await storedDiagram(page)).toEqual({ revision: 2, name: "Corner shop" });
});

test("SV-06.11 a save answered 500 says the server's message and autosave tries again", async ({
  page,
}) => {
  // Autosave tries a failed save again after its longest wait, 20 seconds.
  test.setTimeout(90_000);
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
  expect(await storedDiagram(page)).toEqual({ revision: 1, name: "Online shop" });

  // No edit after this: the next autosave saves the kept changes by itself.
  await stopFailingSaves(page);
  await expect(status).toHaveText(/^saved /, { timeout: 45_000 });
  expect(await storedDiagram(page)).toEqual({ revision: 2, name: "Corner shop" });
});

test("SV-06.11 closing the tab after a failed save asks first (PG-08.4)", async ({ page }) => {
  await storeOnlineShop(page);
  await openOnlineShop(page);
  await failSaves(page, (route) => route.abort("internetdisconnected"));
  await renameDiagram(page, "Corner shop");
  await expect(page.getByTestId("saved-state")).toHaveText("not saved");

  const question = page.waitForEvent("dialog");
  await page.close({ runBeforeUnload: true });
  const dialog = await question;
  expect(dialog.type()).toBe("beforeunload");
  await dialog.dismiss();
});
