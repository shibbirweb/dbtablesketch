// The data dictionary's PDF as people get it (DC-05, EX-09), the same steps on the design preview and
// on a diagram of this browser: from the docs' bar and from File > Export. What is on its pages is
// tested where it is written (write-data-dictionary.test.ts).
import { expect, test, type Page } from "@playwright/test";

import { basePath } from "../../playwright.config";
import { clickHeader, openSample, sides } from "./canvas-behavior-pages";
import {
  docsAddress,
  onlineShopDiagram,
  openOnlineShopDocs,
  openSavedDocs,
  saveDocumentInBrowser,
} from "./docs-pages";
import {
  checkDocsFromEditorAndBack,
  downloadPdfButton,
  downloadPdfFromDocs,
  downloadPdfFromEditor,
  expectOnlyOwnHost,
  firstWords,
  recordRequests,
  tableNames,
} from "./docs-pdf-pages";
import { toastText } from "./manage-access-pages";
import { goOfflineAfterPrefetch } from "./offline-pages";

test.use({ viewport: { width: 1600, height: 1000 } });

const isOfThePdf = (address: string) =>
  /data-dictionary-worker|ibm-plex|noto-sans-math/.test(address);
const isScript = (address: string) => /\.js$/.test(new URL(address).pathname);

/** Keeps the media type of each file that becomes a download. */
async function recordMediaTypes(page: Page): Promise<() => Promise<string[]>> {
  await page.addInitScript(() => {
    const mediaTypes: string[] = [];
    (window as unknown as { mediaTypes: string[] }).mediaTypes = mediaTypes;
    const createObjectURL = URL.createObjectURL.bind(URL);
    URL.createObjectURL = (file: Blob | MediaSource) => {
      mediaTypes.push((file as Blob).type);
      return createObjectURL(file);
    };
  });
  return () => page.evaluate(() => (window as unknown as { mediaTypes: string[] }).mediaTypes);
}

for (const side of sides) {
  test(`EX-09.1 Export writes the data dictionary with a page for each table, ${side}`, async ({
    page,
  }) => {
    const mediaTypes = await recordMediaTypes(page);
    await openSample(page, side);
    const pdf = await downloadPdfFromEditor(page);
    expect(pdf.title).toContain("Online shop");
    expect(pdf.pages).toHaveLength(tableNames.length + 2);
    expect(firstWords(pdf)).toEqual(tableNames);
    expect((await mediaTypes()).at(-1)).toBe("application/pdf");
  });

  test(`EX-09.2 the selected tables' data dictionary has no other table, ${side}`, async ({
    page,
  }) => {
    await openSample(page, side);
    await clickHeader(page, "orders");
    const pdf = await downloadPdfFromEditor(page, "Selected tables");
    expect(firstWords(pdf)).toEqual(["orders"]);
  });

  test(`DC-05.1 Download PDF in the docs gives the file of the whole diagram, ${side}`, async ({
    page,
  }) => {
    await openOnlineShopDocs(page, side);
    const pdf = await downloadPdfFromDocs(page);
    expect(firstWords(pdf)).toEqual(tableNames);
    await expect(
      toastText(page, "Downloaded online-shop-data-dictionary.pdf").first(),
    ).toBeVisible();
    await expect(downloadPdfButton(page)).toBeEnabled();

    // The same as the export dialog's, page by page.
    await openSample(page, side);
    const exported = await downloadPdfFromEditor(page);
    expect(pdf.pages.map(({ text }) => text)).toEqual(exported.pages.map(({ text }) => text));
  });
}

test("DC-05.4 EX-09.3 the PDF's writer and fonts are asked for with the first PDF, from the app's own host", async ({
  page,
}) => {
  const requests = recordRequests(page);
  await openSavedDocs(page, onlineShopDiagram);
  await expect(page.locator("html")).toHaveAttribute("data-app-code-prefetched", "true");
  const before = [...requests];
  expect(before.some(isScript)).toBe(true);
  expect(before.filter(isOfThePdf)).toEqual([]);

  await downloadPdfFromDocs(page);
  const after = requests.slice(before.length);
  expect(after.filter(isOfThePdf).length).toBeGreaterThan(1);
  // The page's side of it is a chunk of its own as well, beside the worker's.
  const newScripts = after.filter((address) => isScript(address) && !before.includes(address));
  expect(newScripts.filter((address) => !isOfThePdf(address)).length).toBeGreaterThan(0);
  expectOnlyOwnHost(page, requests);
});

test("DC-05.4 a first PDF without a connection says so, and the page goes on", async ({ page }) => {
  await openSavedDocs(page, onlineShopDiagram);
  await goOfflineAfterPrefetch(page);
  await downloadPdfButton(page).click();
  await expect(
    toastText(
      page,
      "The PDF could not be written. If you are offline, connect and try again.",
    ).first(),
  ).toBeVisible();
  await expect(downloadPdfButton(page)).toHaveAttribute("aria-disabled", "false");
  await page.context().setOffline(false);
  await downloadPdfFromDocs(page);
});

test("DC-05.1 there is no PDF of a diagram without tables", async ({ page }) => {
  const { schema } = onlineShopDiagram;
  await openSavedDocs(page, {
    ...onlineShopDiagram,
    schema: { ...schema, tables: [], relationships: [], groups: [] },
  });
  await expect(downloadPdfButton(page)).toHaveCount(0);
});

test("DC-05.3 the fonts' license is served beside the app", async ({ request }) => {
  const answer = await request.get(`${basePath}/licenses/pdf-fonts.txt`);
  expect(answer.status()).toBe(200);
  expect(await answer.text()).toContain("SIL OPEN FONT LICENSE");
});

test("DC-01.3 DC-03.1 DC-04.1 DC-05.1 from the editor to the docs, a link, the search, the PDF and back", async ({
  page,
}) => {
  await page.goto(`${basePath}/`);
  await expect(page.getByText("No diagrams in this browser yet")).toBeVisible();
  await saveDocumentInBrowser(page, onlineShopDiagram);
  const editorPath = docsAddress(onlineShopDiagram.id).replace(/\/docs$/, "");
  await page.goto(editorPath);
  await expect(page.locator("[data-table-node]").first()).toBeVisible();
  await checkDocsFromEditorAndBack(page, editorPath);
});
