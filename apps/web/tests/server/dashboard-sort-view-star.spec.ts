// The server dashboard's sort, view and star (DM-01.2, DM-10.2, DM-10.3): Last edited, Created or
// Name, remembered in the browser; All diagrams or Favorites from `?view=favorites`; and the star
// that flips at once, holds after a reload and puts itself back when the server refuses. Each test
// starts its own fresh server (server-fixture.ts) and sets up its diagrams through the API.
import type { Page } from "@playwright/test";

import { setUpThroughApi } from "./account-steps";
import {
  cardGrid,
  cardOf,
  diagramDocument,
  expectCardNames,
  storeDiagram,
} from "./dashboard-pages";
import { expect, test } from "./server-fixture";

const sortTrigger = (page: Page) => page.getByRole("button", { name: /^Sort: / });

const viewButtons = (page: Page) => page.getByRole("group", { name: "Show" });

async function chooseSort(page: Page, sortName: string): Promise<void> {
  await sortTrigger(page).click();
  await page.getByRole("menuitemradio", { name: sortName }).click();
  await expect(sortTrigger(page)).toHaveText(`Sort: ${sortName}`);
}

test("DM-01.2 sorts by Last edited, Created or Name, and the sort holds after a reload", async ({
  page,
}) => {
  await setUpThroughApi(page.request);
  // Created in this order; the server keeps times to the nanosecond, so no two writes tie.
  const beta = diagramDocument({ name: "beta" });
  const created = await page.request.post("/api/diagrams", {
    data: beta.text,
    headers: { "Content-Type": "application/json" },
  });
  expect(created.status()).toBe(201);
  await storeDiagram(page.request, { name: "Alpha" });
  await storeDiagram(page.request, { name: "Gamma" });
  // Saving "beta" again makes its edit the newest.
  const saved = await page.request.put(`/api/diagrams/${beta.id}?base_revision=1`, {
    data: beta.text,
    headers: { "Content-Type": "application/json" },
  });
  expect(saved.status()).toBe(200);

  await page.goto("/");
  await expect(sortTrigger(page)).toHaveText("Sort: Last edited");
  await expectCardNames(page, ["beta", "Gamma", "Alpha"]);

  await chooseSort(page, "Created");
  await expectCardNames(page, ["Gamma", "Alpha", "beta"]);

  await chooseSort(page, "Name");
  await expectCardNames(page, ["Alpha", "beta", "Gamma"]);

  await page.reload();
  await expect(sortTrigger(page)).toHaveText("Sort: Name");
  await expectCardNames(page, ["Alpha", "beta", "Gamma"]);
});

test("DM-10.3 Favorites shows only starred diagrams, from the URL", async ({ page, server }) => {
  await setUpThroughApi(page.request);
  await storeDiagram(page.request, { name: "Orders" });
  const billingId = await storeDiagram(page.request, { name: "Billing" });
  await storeDiagram(page.request, { name: "Recipes" });

  // No favorites yet: the Favorites view says so, never the first-use state.
  await page.goto("/?view=favorites");
  await expect(page.locator("[data-dashboard-no-favorites]")).toHaveText(
    "Star a diagram to find it here.",
  );
  await expect(page.locator("[data-dashboard-first-use]")).toHaveCount(0);
  await expect(cardGrid(page)).toHaveCount(0);

  const starred = await page.request.put(`/api/diagrams/${billingId}/favorite`);
  expect(starred.status()).toBe(204);

  await page.goto("/");
  await expectCardNames(page, ["Recipes", "Billing", "Orders"]);
  const favoritesButton = viewButtons(page).getByRole("button", { name: "Favorites" });
  const allDiagramsButton = viewButtons(page).getByRole("button", { name: "All diagrams" });
  await expect(allDiagramsButton).toHaveAttribute("aria-pressed", "true");
  await expect(favoritesButton).toHaveAttribute("aria-pressed", "false");

  await favoritesButton.click();
  await expect(page).toHaveURL(`${server.origin}/?view=favorites`);
  await expectCardNames(page, ["Billing"]);
  await expect(favoritesButton).toHaveAttribute("aria-pressed", "true");

  await page.reload();
  await expectCardNames(page, ["Billing"]);
  await expect(favoritesButton).toHaveAttribute("aria-pressed", "true");
  await expect(allDiagramsButton).toHaveAttribute("aria-pressed", "false");

  await allDiagramsButton.click();
  await expect(page).toHaveURL(`${server.origin}/`);
  await expectCardNames(page, ["Recipes", "Billing", "Orders"]);
  await expect(allDiagramsButton).toHaveAttribute("aria-pressed", "true");

  // Back returns to Favorites, Forward to All diagrams.
  await page.goBack();
  await expect(page).toHaveURL(`${server.origin}/?view=favorites`);
  await expectCardNames(page, ["Billing"]);
  await page.goForward();
  await expect(page).toHaveURL(`${server.origin}/`);
  await expectCardNames(page, ["Recipes", "Billing", "Orders"]);
});

test("DM-10.2 the star toggles at once, holds after a reload, and puts itself back on failure", async ({
  page,
  server,
}) => {
  await setUpThroughApi(page.request);
  const diagramId = await storeDiagram(page.request, { name: "Orders" });

  await page.goto("/");
  const card = cardOf(page, diagramId);
  await card.hover();
  // The star shows before the server answers, and the reload below would cancel the request.
  const starSaved = page.waitForResponse(
    (response) =>
      response.request().method() === "PUT" &&
      response.url().endsWith(`/api/diagrams/${diagramId}/favorite`),
  );
  await card.getByRole("button", { name: "Add to favorites" }).click();
  const removeButton = card.getByRole("button", { name: "Remove from favorites" });
  await expect(removeButton).toHaveAttribute("aria-pressed", "true");
  // The star sits beside the card's link, so clicking it never opens the diagram.
  await expect(page).toHaveURL(`${server.origin}/`);

  expect((await starSaved).ok()).toBe(true);
  await page.reload();
  await expect(removeButton).toHaveAttribute("aria-pressed", "true");

  await page.route("**/api/diagrams/*/favorite", (route) =>
    route.fulfill({
      status: 500,
      contentType: "application/json",
      body: JSON.stringify({ error: { code: "internal", message: "Something went wrong" } }),
    }),
  );
  await removeButton.click();
  await expect(page.getByText("Could not change the favorite")).toBeVisible();
  await expect(removeButton).toHaveAttribute("aria-pressed", "true");
  await expect(card.getByRole("button", { name: "Add to favorites" })).toHaveCount(0);
  await expect(page).toHaveURL(`${server.origin}/`);

  await page.unroute("**/api/diagrams/*/favorite");
  await page.reload();
  await expect(removeButton).toHaveAttribute("aria-pressed", "true");
});
