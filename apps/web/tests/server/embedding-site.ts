// Another site's page that frames pages of the server under test (SH-03.4): served from
// `localhost`, which is another site than the server's `127.0.0.1`, so its frames get no cookie
// of the server that is not meant for other sites.
import { createServer } from "node:http";
import type { AddressInfo } from "node:net";

import type { Frame, Page } from "@playwright/test";

import { expect } from "./server-fixture";

export type EmbeddingSite = { origin: string; close: () => Promise<void> };

/** Serves one page with a frame per name, as Share > Embed writes them. */
export async function startEmbeddingSite(
  framedAddresses: Record<string, string>,
  { isFullScreenAllowed = true } = {},
): Promise<EmbeddingSite> {
  const permission = isFullScreenAllowed ? 'allow="fullscreen" allowfullscreen' : "";
  const frames = Object.entries(framedAddresses).map(
    ([name, address]) =>
      `<iframe name="${name}" src="${address}" title="${name}" width="100%" height="600" style="border: 0" ${permission}></iframe>`,
  );
  const site = createServer((_request, response) => {
    response.setHeader("Content-Type", "text/html; charset=utf-8");
    response.end(
      `<!doctype html><html lang="en"><title>Another site</title><body>${frames.join("")}</body></html>`,
    );
  });
  await new Promise<void>((resolve) => site.listen(0, "localhost", resolve));
  return {
    origin: `http://localhost:${(site.address() as AddressInfo).port}`,
    close: () =>
      new Promise((resolve) => {
        site.close(() => resolve());
        site.closeAllConnections();
      }),
  };
}

export async function frameNamed(page: Page, name: string): Promise<Frame> {
  await expect.poll(() => page.frame({ name }) !== null).toBe(true);
  return page.frame({ name })!;
}
