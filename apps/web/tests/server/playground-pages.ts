// Steps of the playground's specs (PG-01) on the server build.
import type { APIRequestContext, Page, Request } from "@playwright/test";

import { expect } from "./server-fixture";

/**
 * What a playground page may ask the server's API: what its settings say (PG-01.5), and the
 * running server's source link that every page shows (SV-09.3).
 */
export const allowedApiPaths = ["/api/playground", "/api/instance/public"];

/** Every request the page sends to a server from now on (not `blob:` and `data:` addresses). */
export function recordRequests(page: Page): Request[] {
  const requests: Request[] = [];
  page.context().on("request", (request) => {
    if (request.url().startsWith("http")) {
      requests.push(request);
    }
  });
  return requests;
}

/** The requests that are neither the app's files nor allowed ones, as `METHOD address`. */
export function unexpectedRequests(requests: Request[], serverOrigin: string): string[] {
  return requests
    .filter((sent) => {
      const address = new URL(sent.url());
      const isAllowedPath =
        !address.pathname.startsWith("/api/") || allowedApiPaths.includes(address.pathname);
      return address.origin !== serverOrigin || sent.method() !== "GET" || !isAllowedPath;
    })
    .map((sent) => `${sent.method()} ${sent.url()}`);
}

/** Turns the setting `playground_open` on or off with the admin's `request` (PG-01.5). */
export async function setPlaygroundOpen(
  request: APIRequestContext,
  isOpen: boolean,
): Promise<void> {
  const answer = await request.put("/api/instance/settings", {
    data: { playground_open: isOpen },
  });
  expect(answer.status()).toBe(200);
}

/** Sets `playground_table_cap` with the admin's `request` (PG-02.1); null is no cap. */
export async function setPlaygroundTableCap(
  request: APIRequestContext,
  tableCap: number | null,
): Promise<void> {
  const answer = await request.put("/api/instance/settings", {
    data: { playground_table_cap: tableCap },
  });
  expect(answer.status()).toBe(200);
}
