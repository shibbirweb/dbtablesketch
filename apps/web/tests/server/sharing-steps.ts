// Steps of the sharing specs on the server build: a diagram made public or private through the API,
// and visitors in browsers of their own.
import type { APIRequestContext, Browser, Page } from "@playwright/test";

import { answeredStorageState } from "../e2e/first-visit-answered";
import { onlineShopId } from "./diagram-steps";
import { expect } from "./server-fixture";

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
