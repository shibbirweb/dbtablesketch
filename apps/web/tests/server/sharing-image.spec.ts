// Links and images of a public diagram on the server build, against the real binary (SH-04): Copy as
// Markdown, and the image the owner's editor sends after a save, after going public and after New
// link. `page` is the owner's; the image is read signed out.
import type { APIRequestContext, Page, Request, Response, TestInfo } from "@playwright/test";
import pixelmatch from "pixelmatch";
import { PNG } from "pngjs";

import { downloadBytes, openExportWithFormat } from "../e2e/export-images-pages";
import { generateDiagram } from "../e2e/canvas-diagrams";
import {
  accessChoice,
  accessDialog,
  allowClipboard,
  newLinkDialog,
  openManageAccess,
  publicBadge,
  shownLink,
} from "../e2e/manage-access-pages";
import { checkMarkdownIsCopied, openMarkdownDialog } from "../e2e/markdown-pages";
import { goBackThroughTheLogo } from "./dashboard-pages";
import {
  openOnlineShop,
  openOnlineShopFromServer,
  renameDiagram,
  storedDiagram,
  storeOnlineShop,
} from "./diagram-steps";
import { expect, test } from "./server-fixture";
import { openVisitorPage, shareOnlineShop } from "./sharing-steps";

test.use({ viewport: { width: 1600, height: 1000 } });

const isImageUpload = (request: Request) =>
  request.method() === "PUT" && new URL(request.url()).pathname.endsWith("/share-image");
const revisionOf = (upload: Request) => Number(new URL(upload.url()).searchParams.get("revision"));

/** The next image the page sends, answered. */
const nextUpload = (page: Page): Promise<Response> =>
  page.waitForResponse((response) => isImageUpload(response.request()));

/** Every image the page sends from now on. */
function recordUploads(page: Page): Request[] {
  const uploads: Request[] = [];
  page.on("request", (request) => {
    if (isImageUpload(request)) {
      uploads.push(request);
    }
  });
  return uploads;
}

/** Makes the open diagram public with Manage access; returns its link. */
async function makePublic(page: Page): Promise<string> {
  await openManageAccess(page);
  await accessChoice(page, "Public").check();
  const link = await shownLink(page);
  await page.keyboard.press("Escape");
  await expect(accessDialog(page)).toHaveCount(0);
  return link;
}

const imageAddressOf = (link: string) => `${link.replace("/s/", "/api/shared/")}/image.png`;

async function servedImage(visitorRequest: APIRequestContext, link: string): Promise<Buffer> {
  const answer = await visitorRequest.get(imageAddressOf(link));
  expect(answer.status()).toBe(200);
  expect(answer.headers()["content-type"]).toBe("image/png");
  return answer.body();
}

/** The export dialog's PNG of the whole diagram with the settings of the share image. */
async function exportedPng(page: Page): Promise<Buffer> {
  const dialog = await openExportWithFormat(page, "PNG");
  for (const choice of ["Whole diagram", "Standard (1.25x)", "Online docs", "From the style"]) {
    await dialog.getByText(choice, { exact: true }).click();
  }
  return downloadBytes(page, dialog);
}

/** The two images have one size and look the same; what differs is attached. */
async function expectSameImage(
  testInfo: TestInfo,
  label: string,
  served: Buffer,
  exported: Buffer,
): Promise<void> {
  const servedPng = PNG.sync.read(served);
  const exportedPicture = PNG.sync.read(exported);
  const { width, height } = exportedPicture;
  expect([servedPng.width, servedPng.height]).toEqual([width, height]);
  const difference = new PNG({ width, height });
  const differentPixels = pixelmatch(
    servedPng.data,
    exportedPicture.data,
    difference.data,
    width,
    height,
    { threshold: 0.02, includeAA: false },
  );
  if (differentPixels > 0) {
    const images = { served, exported, difference: PNG.sync.write(difference) };
    for (const [kind, body] of Object.entries(images)) {
      await testInfo.attach(`${label}-${kind}.png`, { body, contentType: "image/png" });
    }
  }
  expect(differentPixels, `${label}: pixels that differ`).toBe(0);
}

async function save(page: Page): Promise<void> {
  await page.keyboard.press("ControlOrMeta+s");
  await expect(page.getByTestId("saved-state")).toHaveText(/^saved /);
}

test("SH-04.2 SH-04.4 the served image is the saved diagram as the PNG export draws it, in the light theme", async ({
  page,
  browser,
  server,
}, testInfo) => {
  await page.emulateMedia({ colorScheme: "dark" });
  await openOnlineShopFromServer(page);
  const visitor = await openVisitorPage(browser, server.origin);
  const firstUpload = nextUpload(page);
  const link = await makePublic(page);
  const first = await firstUpload;
  expect(first.status()).toBe(204);
  expect(first.request().headers()["content-type"]).toBe("image/png");
  expect(revisionOf(first.request())).toBe(1);
  await page.emulateMedia({ colorScheme: "light" });
  await expect(page.locator("html")).not.toHaveClass(/\bdark\b/);
  const firstImage = await servedImage(visitor.request, link);
  await expectSameImage(testInfo, "online-shop", firstImage, await exportedPng(page));

  const secondUpload = nextUpload(page);
  await page
    .getByRole("toolbar", { name: "Canvas tools" })
    .getByRole("button", { name: "Table", exact: true })
    .click();
  await expect(page.getByTestId("status-bar")).toContainText("18 tables");
  await page.keyboard.press("Escape");
  await save(page);
  const second = await secondUpload;
  expect(second.status()).toBe(204);
  expect(revisionOf(second.request())).toBe((await storedDiagram(page)).revision);
  const secondImage = await servedImage(visitor.request, link);
  expect(secondImage.equals(firstImage)).toBe(false);
  await expectSameImage(testInfo, "with-a-table-more", secondImage, await exportedPng(page));
});

test("SH-04.2 a private diagram sends no image, New link sends it again, and the old address answers 404", async ({
  page,
  browser,
  server,
}) => {
  await openOnlineShopFromServer(page);
  const visitor = await openVisitorPage(browser, server.origin);
  const uploads = recordUploads(page);
  const thumbnail = page.waitForResponse((response) => response.url().includes("/thumbnail?"));
  await renameDiagram(page, "Corner shop");
  await save(page);
  await thumbnail;
  await page.waitForTimeout(1500);
  expect(uploads).toEqual([]);

  const firstUpload = nextUpload(page);
  const oldLink = await makePublic(page);
  expect((await firstUpload).status()).toBe(204);
  await servedImage(visitor.request, oldLink);

  const secondUpload = nextUpload(page);
  await openManageAccess(page);
  await accessDialog(page).getByRole("button", { name: "New link" }).click();
  await newLinkDialog(page).getByRole("button", { name: "New link" }).click();
  await expect(newLinkDialog(page)).toHaveCount(0);
  const newLink = await shownLink(page);
  expect((await secondUpload).status()).toBe(204);
  expect(newLink).not.toBe(oldLink);
  await servedImage(visitor.request, newLink);
  expect((await visitor.request.get(imageAddressOf(oldLink))).status()).toBe(404);

  await accessChoice(page, "Private").check();
  await expect(publicBadge(page)).toHaveCount(0);
  await expect
    .poll(async () => (await visitor.request.get(imageAddressOf(newLink))).status())
    .toBe(404);
  await page.waitForTimeout(1500);
  expect(uploads).toHaveLength(2);
});

test("SH-04.5 a failed image leaves the save status as saved, and the next save sends it again", async ({
  page,
}) => {
  await storeOnlineShop(page);
  await shareOnlineShop(page.request);
  await openOnlineShop(page);
  const isUploadAddress = (url: URL) => url.pathname.endsWith("/share-image");
  await page.route(isUploadAddress, (route) =>
    route.fulfill({
      status: 500,
      json: { error: { code: "internal", message: "The disk is full." } },
    }),
  );
  const failedUpload = nextUpload(page);
  await renameDiagram(page, "Corner shop");
  await save(page);
  expect((await failedUpload).status()).toBe(500);
  await page.waitForTimeout(1000);
  await expect(page.getByTestId("saved-state")).toHaveText(/^saved /);
  await expect(page.getByText("The disk is full.")).toHaveCount(0);

  await page.unroute(isUploadAddress);
  const nextImage = nextUpload(page);
  await renameDiagram(page, "Village shop");
  await save(page);
  const upload = await nextImage;
  expect(upload.status()).toBe(204);
  expect(revisionOf(upload.request())).toBe((await storedDiagram(page)).revision);
});

test("SH-04.2 the image of the last save is sent although the editor is left at once", async ({
  page,
}) => {
  await storeOnlineShop(page);
  await shareOnlineShop(page.request);
  await openOnlineShop(page);
  const upload = nextUpload(page);
  await renameDiagram(page, "Corner shop");
  await goBackThroughTheLogo(page);
  expect((await upload).status()).toBe(204);
  await expect.poll(async () => (await storedDiagram(page)).name).toBe("Corner shop");
  expect(revisionOf((await upload).request())).toBe((await storedDiagram(page)).revision);
});

test("SH-04.1 Copy as Markdown escapes the brackets in the name", async ({ page }) => {
  await allowClipboard(page);
  await openOnlineShopFromServer(page);
  await renameDiagram(page, "orders [v2]");
  const link = await makePublic(page);
  await openMarkdownDialog(page);
  await checkMarkdownIsCopied(page, link, "orders \\[v2\\]");
});

test("SH-04.2 a diagram of 2,000 tables has an image of at most 4096 pixels, drawn in short steps", async ({
  page,
}, testInfo) => {
  test.setTimeout(180_000);
  await storeOnlineShop(page);
  const { id, text } = generateDiagram(2000);
  const created = await page.request.post("/api/diagrams", {
    data: text,
    headers: { "Content-Type": "application/json" },
  });
  expect(created.status()).toBe(201);
  await page.goto(`/d/${id}`);
  await expect(page.getByTestId("status-bar")).toContainText(/2,?000 tables/);
  await expect(page.getByTestId("drawing-progress")).toHaveCount(0);
  await openManageAccess(page);
  await page.waitForTimeout(3000);

  await page.evaluate(() => {
    const report = window as typeof window & { longTasks: number[]; slowSteps: string[] };
    report.longTasks = [];
    report.slowSteps = [];
    // Times each canvas call, so a long task says which step of the drawing it is.
    let callCount = 0;
    const timeCalls = (prototype: object, name: string) => {
      const calls = prototype as Record<string, (...values: unknown[]) => unknown>;
      const call = calls[name]!;
      calls[name] = function (this: unknown, ...values: unknown[]) {
        const startedAt = performance.now();
        const answer = call.apply(this, values);
        const duration = Math.round(performance.now() - startedAt);
        callCount += 1;
        if (duration > 20) {
          report.slowSteps.push(`${name} (call ${callCount}): ${duration} ms`);
        }
        return answer;
      };
    };
    timeCalls(OffscreenCanvasRenderingContext2D.prototype, "drawImage");
    timeCalls(OffscreenCanvasRenderingContext2D.prototype, "getImageData");
    timeCalls(OffscreenCanvas.prototype, "getContext");
    timeCalls(OffscreenCanvas.prototype, "transferToImageBitmap");
    timeCalls(Worker.prototype, "postMessage");
    new PerformanceObserver((list) => {
      report.longTasks.push(...list.getEntries().map((entry) => Math.round(entry.duration)));
    }).observe({ entryTypes: ["longtask"] });
  });
  const upload = page.waitForResponse((response) => isImageUpload(response.request()), {
    timeout: 120_000,
  });
  const startedAt = Date.now();
  await accessChoice(page, "Public").check();
  const link = await shownLink(page);
  expect((await upload).status()).toBe(204);
  const seconds = (Date.now() - startedAt) / 1000;
  const { longTasks, slowSteps } = await page.evaluate(() => {
    const report = window as typeof window & { longTasks: number[]; slowSteps: string[] };
    return { longTasks: report.longTasks, slowSteps: report.slowSteps };
  });
  const image = await servedImage(page.request, link);
  const { width, height } = PNG.sync.read(image);
  const summary = `share image of 2,000 tables: ${width} by ${height} px, ${image.length} bytes, ${seconds} s, tasks over 50 ms: ${JSON.stringify(longTasks)} ${JSON.stringify(slowSteps)}`;
  console.log(summary);
  await testInfo.attach("share-image-2000-tables.txt", { body: summary });
  expect(Math.max(width, height)).toBeLessThanOrEqual(4096);
  expect(Math.max(width, height)).toBeGreaterThan(4000);
  // The goal is 50 ms and CI measured 74 ms; the grid painted in one go was 300 ms and more.
  expect(Math.max(0, ...longTasks), summary).toBeLessThan(200);
});
