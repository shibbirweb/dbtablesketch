// The docs from one end to the other against the real binary (DC-01 to DC-07, EX-09.3): the same
// steps as on the static build, and the PDF of a public diagram for a visitor.
import {
  checkDocsFromEditorAndBack,
  downloadPdfButton,
  downloadPdfFromDocs,
  expectOnlyOwnHost,
  recordRequests,
} from "../e2e/docs-pdf-pages";
import { onlineShopId, openOnlineShopFromServer, storeOnlineShop } from "./diagram-steps";
import { expect, test } from "./server-fixture";
import { openVisitorPage, shareOnlineShop } from "./sharing-steps";

test.use({ viewport: { width: 1600, height: 1000 } });

test("DC-05.1 EX-09.3 from the editor to the docs, a link, the search, the PDF and back", async ({
  page,
}) => {
  await openOnlineShopFromServer(page);
  await checkDocsFromEditorAndBack(page, `/d/${onlineShopId}`);
});

test("DC-05.1 EX-09.3 a visitor downloads a public diagram's PDF, which the server has no part in", async ({
  page,
  browser,
  server,
}) => {
  await storeOnlineShop(page);
  const shareId = await shareOnlineShop(page.request);
  const visitor = await openVisitorPage(browser, server.origin);
  await visitor.goto(`/s/${shareId}/docs`);
  await expect(downloadPdfButton(visitor)).toBeVisible();
  const requests = recordRequests(visitor);
  await downloadPdfFromDocs(visitor);
  expectOnlyOwnHost(visitor, requests);
  expect(requests.filter((address) => new URL(address).pathname.startsWith("/api/"))).toEqual([]);

  await visitor.goto(`/embed/${shareId}/docs`);
  await expect(visitor.getByRole("heading", { level: 1, name: "Online shop" })).toBeVisible();
  await expect(downloadPdfButton(visitor)).toHaveCount(0);
});
