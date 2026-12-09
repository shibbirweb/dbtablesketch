// Steps for the offline tests (PG-10.2, D3 of the offline and deep links plan): wait for the app's
// prefetch, then block the network and record every request that still tries to leave, so a test
// can show nothing was fetched.
import { expect, type Page } from "@playwright/test";

/**
 * Waits until the app has loaded its on-demand code, blocks the network and returns the URLs of
 * requests that fail from then on (a live list; data: and blob: URLs are left out).
 */
export async function goOfflineAfterPrefetch(page: Page): Promise<string[]> {
  await expect(page.locator("html")).toHaveAttribute("data-app-code-prefetched", "true");
  const failedRequestUrls: string[] = [];
  page.context().on("requestfailed", (request) => {
    if (!isInMemoryUrl(request.url())) {
      failedRequestUrls.push(request.url());
    }
  });
  await page.context().setOffline(true);
  return failedRequestUrls;
}

/** data: and blob: URLs never reach the network. */
export function isInMemoryUrl(url: string): boolean {
  return url.startsWith("data:") || url.startsWith("blob:");
}
