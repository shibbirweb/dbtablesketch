// GitHub as the import dialog's source, shared by the specs of the static and the server build
// (IM-16): the test answers every address of raw.githubusercontent.com, so none reaches GitHub.
import type { Locator, Page } from "@playwright/test";

import { isInMemoryUrl } from "./offline-pages";

export const githubFilesHost = "raw.githubusercontent.com";

/** The address after `https://raw.githubusercontent.com/`, and the file's text. */
export type GithubFiles = Record<string, string>;

/** Answers with these files, and with `otherStatus` for any other; all four paths of a 200 exist. */
export async function answerGithub(
  page: Page,
  files: GithubFiles,
  { otherStatus = 404 }: { otherStatus?: number } = {},
): Promise<void> {
  await page.unrouteAll();
  await page.route(`https://${githubFilesHost}/**`, async (route) => {
    const address = decodeURIComponent(new URL(route.request().url()).pathname.slice(1));
    const text = files[address];
    await route.fulfill({
      status: text === undefined ? otherStatus : 200,
      contentType: "text/plain; charset=utf-8",
      headers: { "access-control-allow-origin": "*" },
      body: text ?? "",
    });
  });
}

/** The hosts the page's own scripts ask from now on (a live set). */
export function watchRequestedHosts(page: Page): Set<string> {
  const requestedHosts = new Set<string>();
  page.context().on("request", (request) => {
    if (!isInMemoryUrl(request.url())) {
      requestedHosts.add(new URL(request.url()).host);
    }
  });
  return requestedHosts;
}

export const githubAddressField = (dialog: Locator) =>
  dialog.getByLabel("Repository or file address");

/** Chooses GitHub on the Source step, enters the address and presses Enter, as Next does. */
export async function enterGithubAddress(dialog: Locator, address: string): Promise<void> {
  await dialog.getByText("GitHub", { exact: true }).click();
  await githubAddressField(dialog).fill(address);
  await githubAddressField(dialog).press("Enter");
}
