// The server dashboard with many diagrams (DM-01.8): one list request, a virtualized grid that
// keeps fewer than 60 cards in the page, thumbnails only for the cards in view and the next row,
// and the last diagram reachable by scrolling; a short list looks as it always did. Each test
// starts its own fresh server (server-fixture.ts) and stores its diagrams through the API.
import type { Page } from "@playwright/test";

import { setUpThroughApi } from "./account-steps";
import { cardGrid, cardOf, countListRequests, seedDiagrams, storeDiagram } from "./dashboard-pages";
import { expect, test } from "./server-fixture";

const viewport = { width: 1280, height: 800 };

test.use({ viewport });

const drawnCards = (page: Page) => cardGrid(page).locator("[data-dashboard-diagram]");

/** Collects the diagram ids of the page's thumbnail requests from now on. */
function collectThumbnailRequests(page: Page): string[] {
  const diagramIds: string[] = [];
  page.on("request", (request) => {
    const match = /^\/api\/diagrams\/([^/]+)\/thumbnail$/.exec(new URL(request.url()).pathname);
    if (request.method() === "GET" && match) {
      diagramIds.push(match[1]!);
    }
  });
  return diagramIds;
}

test("DM-01.8 with 500 diagrams one list request, fewer than 60 cards in the page, thumbnails only in view and the next row, and the end reachable", async ({
  page,
}) => {
  test.setTimeout(240_000);
  await setUpThroughApi(page.request);
  const diagramIds = await seedDiagrams(page.request, 500, { withThumbnails: true });

  const listRequests = countListRequests(page);
  const thumbnailRequests = collectThumbnailRequests(page);
  await page.goto("/");
  await expect(drawnCards(page).first()).toBeVisible();
  await page.waitForLoadState("networkidle");

  expect(listRequests()).toBe(1);
  const drawnCount = await drawnCards(page).count();
  expect(drawnCount).toBeLessThan(60);
  // The whole list is still announced: each drawn card says where it sits among the 500.
  await expect(cardGrid(page).locator("li").first()).toHaveAttribute("aria-setsize", "500");

  // One row's height with its gap, from the first card of the first two rows (three columns).
  const firstRowBox = (await drawnCards(page).nth(0).boundingBox())!;
  const secondRowBox = (await drawnCards(page).nth(3).boundingBox())!;
  const rowStride = secondRowBox.y - firstRowBox.y;
  expect(rowStride).toBeGreaterThan(0);

  expect(thumbnailRequests.length).toBeGreaterThan(0);
  expect(thumbnailRequests.length).toBeLessThanOrEqual(drawnCount);
  for (const diagramId of thumbnailRequests) {
    const cardBox = await cardOf(page, diagramId).boundingBox();
    expect(cardBox, `the card of thumbnail ${diagramId} is drawn`).not.toBeNull();
    expect(cardBox!.y).toBeLessThan(viewport.height + rowStride);
  }

  // Name order puts "Diagram 500" last; scrolling to the end shows it.
  await page.getByRole("button", { name: "Sort diagrams" }).click();
  await page.getByRole("menuitemradio", { name: "Name" }).click();
  await expect(page.getByRole("button", { name: "Sort diagrams" })).toHaveText("Sort: Name");
  const lastCard = cardOf(page, diagramIds[499]!);
  await expect(async () => {
    await page.evaluate(() =>
      window.scrollTo(0, document.documentElement.scrollHeight + window.innerHeight),
    );
    await expect(lastCard).toBeInViewport({ timeout: 1_000 });
  }).toPass({ timeout: 30_000 });
  await expect(lastCard.locator("[data-diagram-name]")).toHaveText("Diagram 500");
  expect(await drawnCards(page).count()).toBeLessThan(60);
  await expect(cardOf(page, diagramIds[0]!)).toHaveCount(0);
});

test("DM-01.8 a short list looks as before", async ({ page }) => {
  await setUpThroughApi(page.request);
  for (const diagramName of ["Orders", "Billing", "Recipes"]) {
    await storeDiagram(page.request, { name: diagramName });
  }

  await page.goto("/");
  await expect(drawnCards(page)).toHaveCount(3);
  // Three cards side by side in one row of the grid, with no space above or below them.
  const cardBoxes = await Promise.all(
    [0, 1, 2].map(async (position) => (await drawnCards(page).nth(position).boundingBox())!),
  );
  expect(cardBoxes[1]!.y).toBeCloseTo(cardBoxes[0]!.y, 0);
  expect(cardBoxes[2]!.y).toBeCloseTo(cardBoxes[0]!.y, 0);
  expect(cardBoxes[1]!.x).toBeGreaterThan(cardBoxes[0]!.x);
  expect(cardBoxes[2]!.x).toBeGreaterThan(cardBoxes[1]!.x);
  await expect(cardGrid(page)).toHaveCSS("padding-top", "0px");
  await expect(cardGrid(page)).toHaveCSS("padding-bottom", "0px");
});
