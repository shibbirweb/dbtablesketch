// Compare mode on the real editor matches the design preview pixel for pixel (VH-05.2, VH-08.1), bar,
// canvas and list, light and dark: the online shop pair of the core's `diff` fixtures, the older file as a
// version and the newer one as the open diagram. The preview makes the same pair from its sample.
import { readFileSync } from "node:fs";

import { expect, test, type Page } from "@playwright/test";

import { basePath } from "../../playwright.config";
import {
  compareElements,
  expectNoDifferences,
  parityPageOptions,
  themes,
  type Comparison,
} from "./design-parity-pages";
import { saveInBrowser, withoutFileSystemAccess } from "./diagram-files";
import {
  changeList,
  compareCounts,
  comparedChange,
  compareView,
  expectComparison,
  nextChange,
} from "./version-compare-pages";
import { readStoredVersions, replaceVersionDocument, tagVersion } from "./version-pages";

const pairFile = (side: "base" | "other") =>
  readFileSync(
    new URL(
      `../../../../packages/core-protocol/fixtures/document-diff/online-shop.${side}.dbts.json`,
      import.meta.url,
    ),
    "utf8",
  );
const newerText = pairFile("other");
const shopId = (JSON.parse(newerText) as { id: string }).id;

/** The newer shop saved in this browser, with the older one as its version "First draft". */
async function openRealComparison(page: Page): Promise<void> {
  await withoutFileSystemAccess(page);
  await page.goto(`${basePath}/`);
  const choosing = page.waitForEvent("filechooser");
  await page.getByRole("button", { name: "Open file" }).click();
  await (
    await choosing
  ).setFiles({
    name: "online-shop.dbts.json",
    mimeType: "application/json",
    buffer: Buffer.from(newerText),
  });
  await expect(page).toHaveURL(new RegExp(`${basePath}/d/${shopId}$`));
  // Save does nothing until the diagram is open.
  await expect(page.getByTestId("editor-title")).toHaveText("Online shop");
  await saveInBrowser(page);
  await tagVersion(page, "First draft");
  const [version] = await readStoredVersions(page);
  await replaceVersionDocument(page, version?.id ?? "", pairFile("base"));
  await page.goto(`${basePath}/d/${shopId}?compare=${version?.id}`);
}

/** The screen is still: its canvas or list drawn, its fonts loaded, the pointer away and no toast. */
async function settle(page: Page): Promise<void> {
  // The canvas is not visible below the list.
  if ((await changeList(page).count()) === 0) {
    await expectComparison(page, "First draft");
  }
  await expect(page.locator("[data-sonner-toast]")).toHaveCount(0);
  await page.mouse.move(0, 0);
  await page.evaluate(async () => {
    // The two pages tagged their versions at different times.
    for (const choice of document.querySelectorAll("[data-compare-mode] option")) {
      choice.textContent = (choice.textContent ?? "").replace(/, tagged .*$/s, "");
    }
    await document.fonts.ready;
    // Both canvases are drawn afresh: after a move Chrome keeps parts drawn at an earlier place, and
    // a line's end is then smoothed a little differently from one page to the other.
    const nextFrame = () => new Promise((resolve) => requestAnimationFrame(resolve));
    const canvasArea = document.querySelector<HTMLElement>("[data-compare-mode] main")!;
    canvasArea.style.contentVisibility = "hidden";
    await nextFrame();
    await nextFrame();
    canvasArea.style.contentVisibility = "";
    await nextFrame();
  });
  await page.waitForTimeout(400);
}

test.use(parityPageOptions);

for (const theme of themes) {
  test(`VH-05.2, VH-08.1 and CV-19.4 comparing the online shop pair matches the design preview in the ${theme} theme`, async ({
    page: real,
    context,
  }, testInfo) => {
    test.setTimeout(120_000);
    const preview = await context.newPage();
    for (const page of [real, preview]) {
      await page.emulateMedia({ colorScheme: theme, reducedMotion: "reduce" });
    }
    await openRealComparison(real);
    await preview.goto(`${basePath}/d/online-shop?compare=first-draft`);

    const comparisons: Comparison[] = [];
    const compareScreens = async (label: string) => {
      for (const page of [preview, real]) {
        await page.bringToFront();
        await settle(page);
      }
      const screen = "[data-compare-mode]";
      comparisons.push(
        await compareElements(testInfo, { page: preview }, { page: real }, label, screen, screen),
      );
    };
    await compareScreens(`compare mode ${theme}`);
    for (const page of [preview, real]) {
      await expect(compareCounts(page)).toHaveText("9 added, 9 changed, 6 removed");
      await nextChange(page).click();
      await nextChange(page).click();
      await expect(comparedChange(page)).toContainText("Column last_seen_at in users, added");
    }
    await compareScreens(`compare mode at a change ${theme}`);
    for (const page of [preview, real]) {
      await compareView(page, "List").click();
      await expect(changeList(page)).toBeVisible();
    }
    await compareScreens(`compare mode as a list ${theme}`);
    expectNoDifferences(comparisons);
  });
}
