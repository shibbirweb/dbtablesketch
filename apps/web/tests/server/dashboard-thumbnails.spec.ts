// The thumbnail the editor uploads after a save (DM-01.6) and the card that shows it (DM-01.7),
// against the real binary. Each test starts its own fresh server (server-fixture.ts) and stores
// the online shop (autosave on, 20 seconds) through the API.
import type { Page, Request } from "@playwright/test";

import { cardOf, goBackThroughTheLogo } from "./dashboard-pages";
import {
  isOnlineShopAddress,
  onlineShopId,
  openOnlineShop,
  openOnlineShopFromServer,
  renameDiagram,
  storedDiagram,
  storeOnlineShop,
} from "./diagram-steps";
import { expect, test } from "./server-fixture";

const thumbnailPath = `/api/diagrams/${onlineShopId}/thumbnail`;

function isThumbnailUpload(request: Request): boolean {
  return request.method() === "PUT" && new URL(request.url()).pathname === thumbnailPath;
}

function isOnlineShopSaveRequest(request: Request): boolean {
  return request.method() === "PUT" && isOnlineShopAddress(new URL(request.url()));
}

/** The revision in a thumbnail upload's address. */
function revisionOf(request: Request): number {
  return Number(new URL(request.url()).searchParams.get("revision"));
}

/** Every save and thumbnail upload the page sends from now on, in the order they are sent. */
function recordSavesAndUploads(page: Page): Request[] {
  const requests: Request[] = [];
  page.on("request", (request) => {
    if (isOnlineShopSaveRequest(request) || isThumbnailUpload(request)) {
      requests.push(request);
    }
  });
  return requests;
}

/**
 * Renames the diagram and saves with Ctrl/Cmd+S; resolves once the save answered. Autosave (one
 * second after the edit) may send the save first, then Ctrl/Cmd+S finds nothing left to send.
 */
async function renameAndSave(page: Page, diagramName: string): Promise<void> {
  const saveAnswer = page.waitForResponse((response) =>
    isOnlineShopSaveRequest(response.request()),
  );
  await renameDiagram(page, diagramName);
  await page.keyboard.press("ControlOrMeta+s");
  expect((await saveAnswer).status()).toBe(200);
  await expect(page.getByTestId("saved-state")).toHaveText(/^saved /);
}

test("DM-01.6 a save uploads a WebP thumbnail after the save request, at most 640 by 400", async ({
  page,
}) => {
  await openOnlineShopFromServer(page);
  const requests = recordSavesAndUploads(page);
  const uploadAnswer = page.waitForResponse((response) => isThumbnailUpload(response.request()));

  await renameAndSave(page, "Corner shop");
  const upload = await uploadAnswer;

  expect(upload.status()).toBe(204);
  const { revision } = await storedDiagram(page);
  expect(revisionOf(upload.request())).toBe(revision);
  expect(upload.request().headers()["content-type"]).toBe("image/webp");
  const saveIndex = requests.findIndex(isOnlineShopSaveRequest);
  const uploadIndex = requests.findIndex(isThumbnailUpload);
  expect(saveIndex).toBeGreaterThanOrEqual(0);
  expect(uploadIndex).toBeGreaterThan(saveIndex);

  const size = await page.evaluate(async (address) => {
    const answer = await fetch(address);
    const image = await createImageBitmap(await answer.blob());
    return { type: answer.headers.get("Content-Type"), width: image.width, height: image.height };
  }, thumbnailPath);
  expect(size.type).toBe("image/webp");
  expect(size.width).toBeGreaterThan(0);
  expect(size.width).toBeLessThanOrEqual(640);
  expect(size.height).toBeGreaterThan(0);
  expect(size.height).toBeLessThanOrEqual(400);
});

test("DM-01.6 while editing goes on, at most one upload every 60 seconds, and one more on leaving", async ({
  page,
}) => {
  await page.clock.install();
  await storeOnlineShop(page);
  await openOnlineShop(page);
  const requests = recordSavesAndUploads(page);
  const uploads = () => requests.filter(isThumbnailUpload);

  await renameAndSave(page, "Corner shop");
  await expect.poll(() => uploads().length).toBe(1);
  await renameAndSave(page, "Market shop");
  const secondRevision = (await storedDiagram(page)).revision;
  // The second save waits for the end of the 60 seconds: nothing more is sent for now.
  await page.waitForTimeout(1500);
  expect(uploads()).toHaveLength(1);

  await page.clock.runFor(60_000);
  await expect.poll(() => uploads().length).toBe(2);
  expect(revisionOf(uploads()[1]!)).toBe(secondRevision);

  // One more edit, then leave at once: the save before leaving (DM-03.6) and its thumbnail.
  await renameDiagram(page, "Village shop");
  await goBackThroughTheLogo(page);
  await expect.poll(async () => (await storedDiagram(page)).name).toBe("Village shop");
  const lastRevision = (await storedDiagram(page)).revision;
  await expect.poll(() => uploads().length).toBe(3);
  expect(revisionOf(uploads()[2]!)).toBe(lastRevision);
});

test("DM-01.6 a failed thumbnail upload leaves the save status as Saved", async ({ page }) => {
  await openOnlineShopFromServer(page);
  await page.route(
    (url) => url.pathname === thumbnailPath,
    async (route) => {
      if (route.request().method() === "PUT") {
        await route.fulfill({
          status: 500,
          contentType: "application/json",
          body: JSON.stringify({ error: { code: "internal", message: "The disk is full." } }),
        });
        return;
      }
      await route.continue();
    },
  );
  const failedUpload = page.waitForResponse((response) => isThumbnailUpload(response.request()));

  await renameAndSave(page, "Corner shop");

  expect((await failedUpload).status()).toBe(500);
  const status = page.getByTestId("saved-state");
  await expect(status).toHaveText(/^saved /);
  await page.waitForTimeout(1500);
  await expect(status).toHaveText(/^saved /);
  await expect(page.getByText("The disk is full.")).toHaveCount(0);
});

test("DM-01.7 the card shows the new thumbnail after a later save", async ({ page }) => {
  await openOnlineShopFromServer(page);
  const uploadAnswer = page.waitForResponse((response) => isThumbnailUpload(response.request()));

  await renameAndSave(page, "Corner shop");
  const upload = await uploadAnswer;
  expect(upload.status()).toBe(204);
  const uploadedRevision = revisionOf(upload.request());

  await goBackThroughTheLogo(page);
  const thumbnail = cardOf(page, onlineShopId).locator("[data-diagram-thumbnail] img");
  await expect(thumbnail).toHaveAttribute("src", `${thumbnailPath}?revision=${uploadedRevision}`);
  await expect
    .poll(() => thumbnail.evaluate((image: HTMLImageElement) => image.naturalWidth))
    .toBeGreaterThan(0);
});
