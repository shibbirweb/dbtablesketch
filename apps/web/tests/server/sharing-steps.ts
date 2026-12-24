// Steps of the sharing specs on the server build: a diagram made public or private through the API,
// and visitors in browsers of their own.
import type { APIRequestContext, Browser, Page } from "@playwright/test";

import { answeredStorageState } from "../e2e/first-visit-answered";
import { onlineShopId, onlineShopText } from "./diagram-steps";
import { expect } from "./server-fixture";

/** How often an open shared diagram asks for a newer save (SH-03.6). */
export const checkEveryMilliseconds = 30_000;

/** Makes the diagram public or private as its owner; returns its share id, null while private. */
export async function setVisibility(
  ownerRequest: APIRequestContext,
  visibility: "public" | "private",
  diagramId = onlineShopId,
): Promise<string | null> {
  const answer = await ownerRequest.put(`/api/diagrams/${diagramId}/visibility`, {
    data: { visibility },
  });
  expect(answer.status()).toBe(200);
  return ((await answer.json()) as { share_id: string | null }).share_id;
}

/** Makes the online shop public and returns its share id. */
export async function shareOnlineShop(ownerRequest: APIRequestContext): Promise<string> {
  const shareId = await setVisibility(ownerRequest, "public");
  expect(shareId).toMatch(/^[\w-]{22}$/);
  return shareId!;
}

/** A page in a browser of its own, signed out. */
export async function openVisitorPage(browser: Browser, origin: string): Promise<Page> {
  const context = await browser.newContext({
    baseURL: origin,
    storageState: answeredStorageState(origin),
    viewport: { width: 1600, height: 1000 },
  });
  return context.newPage();
}

/** Every request the page sends to the server's API from now on, as `METHOD path`. */
export function recordApiRequests(page: Page): string[] {
  const sent: string[] = [];
  page.on("request", (request) => {
    const { pathname } = new URL(request.url());
    if (pathname.startsWith("/api/")) {
      sent.push(`${request.method()} ${pathname}`);
    }
  });
  return sent;
}

/** Saves the online shop as its owner, with a table more and a column more in `orders`. */
export async function saveWithGiftCards(ownerRequest: APIRequestContext): Promise<void> {
  const shop = JSON.parse(onlineShopText);
  const users = shop.schema.tables.find((table: { id: string }) => table.id === "users");
  const orders = shop.schema.tables.find((table: { id: string }) => table.id === "orders");
  shop.schema.tables.push({
    ...users,
    id: "gift_cards",
    name: "gift_cards",
    group_id: null,
    columns: [{ ...users.columns[0], id: "gift_card_id" }],
    indexes: [],
    checks: [],
  });
  orders.columns.push({ ...orders.columns.at(-1), id: "gift_code", name: "gift_code" });
  // Over the orders, so it is in view wherever they are.
  shop.layout.tables.gift_cards = { ...shop.layout.tables.orders };
  const answer = await ownerRequest.put(`/api/diagrams/${onlineShopId}?base_revision=1`, {
    data: JSON.stringify(shop),
    headers: { "Content-Type": "application/json" },
  });
  expect(answer.status()).toBe(200);
}

/** Says to the page that its tab was hidden or shown, which a headless browser never does. */
export async function setPageVisibility(
  page: Page,
  visibility: DocumentVisibilityState,
): Promise<void> {
  await page.evaluate((visibilityState) => {
    Object.defineProperty(document, "visibilityState", {
      configurable: true,
      get: () => visibilityState,
    });
    document.dispatchEvent(new Event("visibilitychange"));
  }, visibility);
}
