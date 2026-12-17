// The editor of the server build saves through ServerStorage (SV-06.9), against the real binary.
// Each test starts its own fresh server (server-fixture.ts), sets it up through the page's own
// `request`, which shares the page's cookies so the page is signed in, and posts the online shop
// diagram through the API before opening it.
import type { Page, Request } from "@playwright/test";

import {
  isOnlineShopAddress,
  onlineShopId,
  openOnlineShopFromServer,
  renameDiagram,
  storedDiagram,
} from "./diagram-steps";
import { expect, test } from "./server-fixture";

/** Longer than autosave's quiet wait (one second, PG-17.1), for a check that nothing was sent. */
const longerThanAutosaveMilliseconds = 2500;

function isDiagramSave(request: Request): boolean {
  return request.method() === "PUT" && isOnlineShopAddress(new URL(request.url()));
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

function baseRevisionOf(request: Request): string | null {
  return new URL(request.url()).searchParams.get("base_revision");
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
