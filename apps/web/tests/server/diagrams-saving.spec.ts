// The editor of the server build saves through ServerStorage (SV-06.9), against the real binary.
// Each test starts its own fresh server (server-fixture.ts), sets it up through the page's own
// `request`, which shares the page's cookies so the page is signed in, and posts the online shop
// diagram through the API before opening it.
import { readFileSync } from "node:fs";

import type { Page, Request } from "@playwright/test";

import { setUpThroughApi } from "./account-steps";
import { expect, test } from "./server-fixture";

const onlineShopText = readFileSync(
  new URL("../design-parity/fixtures/online-shop.dbts.json", import.meta.url),
  "utf8",
);
const onlineShopId = (JSON.parse(onlineShopText) as { id: string }).id;

/** Longer than autosave's quiet wait (one second, PG-17.1), for a check that nothing was sent. */
const longerThanAutosaveMilliseconds = 2500;

/** Sets the server up, signs the page in and stores the online shop at revision 1. */
async function openOnlineShopFromServer(page: Page): Promise<void> {
  await setUpThroughApi(page.request);
  const created = await page.request.post("/api/diagrams", {
    data: onlineShopText,
    headers: { "Content-Type": "application/json" },
  });
  expect(created.status()).toBe(201);
  expect(await created.json()).toMatchObject({ id: onlineShopId, revision: 1 });
  await page.goto(`/d/${onlineShopId}`);
  await expect(page.getByTestId("editor-title")).toHaveText("Online shop");
  await expect(page.getByTestId("saved-state")).toHaveText(/^saved /);
}

function isDiagramSave(request: Request): boolean {
  return request.method() === "PUT" && request.url().includes(`/api/diagrams/${onlineShopId}`);
}

/** Every save the page sends to the server, from now on. */
function recordSaves(page: Page): Request[] {
  const saves: Request[] = [];
  page.on("request", (request) => {
    if (isDiagramSave(request)) {
      saves.push(request);
    }
  });
  return saves;
}

/** File > Diagram settings, a new name and Apply: one unsaved change. */
async function renameDiagram(page: Page, diagramName: string): Promise<void> {
  await page
    .getByRole("navigation", { name: "Menu" })
    .getByRole("button", { name: "File" })
    .click();
  await page.getByRole("menuitem", { name: "Diagram settings" }).click();
  const dialog = page.getByRole("dialog", { name: "Diagram settings" });
  await dialog.getByRole("textbox", { name: "Name" }).fill(diagramName);
  await dialog.getByRole("button", { name: "Apply" }).click();
  await expect(page.getByTestId("editor-title")).toHaveText(diagramName);
}

function baseRevisionOf(request: Request): string | null {
  return new URL(request.url()).searchParams.get("base_revision");
}

/** The diagram the server holds now, through the API. */
async function storedDiagram(page: Page): Promise<{ revision: number; name: string }> {
  const answer = await page.request.get(`/api/diagrams/${onlineShopId}`);
  expect(answer.status()).toBe(200);
  const body = (await answer.json()) as { revision: number; document: { name: string } };
  return { revision: body.revision, name: body.document.name };
}

test("SV-06.9 autosave saves an edit with the opened revision, and sends nothing while nothing changes", async ({
  page,
}) => {
  await openOnlineShopFromServer(page);
  const saves = recordSaves(page);

  // Nothing changed: no save, however long the page stays open.
  await page.waitForTimeout(longerThanAutosaveMilliseconds);
  expect(saves).toEqual([]);

  const firstSave = page.waitForRequest(isDiagramSave);
  await renameDiagram(page, "Corner shop");
  const firstRequest = await firstSave;
  expect(baseRevisionOf(firstRequest)).toBe("1");
  expect((await firstRequest.response())?.status()).toBe(200);
  await expect(page.getByTestId("saved-state")).toHaveText(/^saved /);
  expect(await storedDiagram(page)).toEqual({ revision: 2, name: "Corner shop" });

  // The next edit saves with the revision the first save answered.
  const secondSave = page.waitForRequest(isDiagramSave);
  await renameDiagram(page, "Village shop");
  const secondRequest = await secondSave;
  expect(baseRevisionOf(secondRequest)).toBe("2");
  expect((await secondRequest.response())?.status()).toBe(200);

  // Saved: nothing more is sent.
  await page.waitForTimeout(longerThanAutosaveMilliseconds);
  expect(saves).toHaveLength(2);
  expect(await storedDiagram(page)).toEqual({ revision: 3, name: "Village shop" });
});

test("SV-06.9 hiding the tab with unsaved changes saves at once", async ({ page }) => {
  await openOnlineShopFromServer(page);
  const saves = recordSaves(page);

  await renameDiagram(page, "Corner shop");
  await expect(page.getByTestId("saved-state")).toHaveText(/^unsaved changes/);
  expect(saves).toEqual([]);

  const hiddenSave = page.waitForRequest(isDiagramSave);
  await page.evaluate(() => {
    // A browser may freeze a hidden tab, so no timer runs after this: clear the waiting autosave,
    // and with it every other timer of the page, so only the hidden tab's own save can be sent.
    const newestTimer = window.setTimeout(() => undefined, 0);
    for (let timer = 0; timer <= newestTimer; timer += 1) {
      window.clearTimeout(timer);
    }
    Object.defineProperty(document, "visibilityState", {
      configurable: true,
      get: () => "hidden",
    });
    document.dispatchEvent(new Event("visibilitychange"));
  });
  const hiddenRequest = await hiddenSave;
  expect(baseRevisionOf(hiddenRequest)).toBe("1");
  expect((await hiddenRequest.response())?.status()).toBe(200);
  expect(await storedDiagram(page)).toEqual({ revision: 2, name: "Corner shop" });
  expect(saves).toHaveLength(1);
});
