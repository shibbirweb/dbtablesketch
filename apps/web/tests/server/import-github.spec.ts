// Import from GitHub on the server build (IM-16.3), against the real binary: the browser asks
// GitHub itself, never through the app's server. The test answers GitHub's addresses.
import { expectStep, importDialog, showReview } from "../e2e/import-dialog-pages";
import {
  answerGithub,
  enterGithubAddress,
  githubFilesHost,
  watchRequestedHosts,
} from "../e2e/import-github-pages";
import { openOnlineShopFromServer } from "./diagram-steps";
import { expect, test } from "./server-fixture";

test("IM-16.3 on the server build the browser fetches a file from GitHub itself", async ({
  page,
}) => {
  await answerGithub(page, {
    "octocat/shop/HEAD/db/structure.sql": "CREATE TABLE gift_cards (id serial PRIMARY KEY);",
  });
  await openOnlineShopFromServer(page);
  const requestedHosts = watchRequestedHosts(page);
  const serverRequests: string[] = [];
  page.on("request", (request) => {
    if (new URL(request.url()).host !== githubFilesHost) {
      serverRequests.push(`${request.url()} ${request.postData() ?? ""}`);
    }
  });
  await page.keyboard.press("ControlOrMeta+i");
  const dialog = importDialog(page);
  await enterGithubAddress(dialog, "https://github.com/octocat/shop");
  await expectStep(dialog, "Options");
  await showReview(dialog);
  await expect(dialog.locator("[data-import-github-location]")).toHaveText(
    "octocat/shop, default branch: db/structure.sql",
  );
  const serverHost = new URL(page.url()).host;
  expect([...requestedHosts].filter((host) => host !== serverHost)).toEqual([githubFilesHost]);
  expect(serverRequests.filter((request) => request.includes("octocat"))).toEqual([]);
});
