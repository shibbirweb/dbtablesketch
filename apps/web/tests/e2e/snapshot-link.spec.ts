// The link that holds a diagram on the static build (PG-07.1, PG-07.2, SH-01.9): Share in the top
// bar of the design preview and the real editor, and what opening such a link does.
import { readFileSync } from "node:fs";

import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "@playwright/test";

import { basePath } from "../../playwright.config";
import { openSample, sides, tableCount } from "./canvas-behavior-pages";
import { generateDiagram } from "./canvas-diagrams";
import { pasteCode, putCursorBehind, showView } from "./code-mode-pages";
import { readBrowserStorageText, watchRequestTexts } from "./diagram-links-pages";
import {
  blogFileText,
  openBlogFromTheList,
  renameDiagram,
  saveAsDialog,
  withoutFileSystemAccess,
} from "./diagram-files";
import { allowClipboard, clipboardText, shareButton, toastText } from "./manage-access-pages";
import {
  copyButton,
  documentInLink,
  openSnapshotDialog,
  snapshotDialog,
  snapshotLinkField,
} from "./snapshot-link-pages";

test.use({ viewport: { width: 1600, height: 1000 } });

const editorAddress = new RegExp(`${basePath}/d/[^/?#]+$`);
const listAddress = new RegExp(`${basePath}/$`);
const linkPattern = new RegExp(`^http://[^/]+${basePath}/#snapshot=[\\w-]+$`);
const linkProblem = (page: Page) => page.locator("[data-link-problem]");

/** Copies the open dialog's link and gives it. */
async function copyShownLink(page: Page): Promise<string> {
  await copyButton(page).click();
  await expect(toastText(page, "Snapshot link copied")).toBeVisible();
  const link = await clipboardText(page);
  expect(link).toMatch(linkPattern);
  return link;
}

/** Hex digits in lines, the same in every run: half of them are left when compressed. */
function noiseLines(lineCount: number): string {
  let state = 1;
  const digit = () => {
    state = (state * 48_271) % 2_147_483_647;
    return (state % 16).toString(16);
  };
  return Array.from({ length: lineCount }, () => Array.from({ length: 80 }, digit).join("")).join(
    "\n",
  );
}

for (const side of sides) {
  test.describe(`the snapshot link of the ${side} page`, () => {
    test(`PG-07.1 SH-01.9 Share opens Snapshot link, and the copied link opens the diagram in a new page (${side})`, async ({
      page,
    }) => {
      await allowClipboard(page);
      await openSample(page, side);
      await expect(shareButton(page)).toHaveCount(1);
      await openSnapshotDialog(page);
      await expect(page.getByRole("menu")).toHaveCount(0);
      await expect(copyButton(page)).toBeVisible();
      // Before the pointer is on Copy: the hovered color is lighter.
      const axeResults = await new AxeBuilder({ page }).include("[role=dialog]").analyze();
      expect(axeResults.violations).toEqual([]);
      const link = await copyShownLink(page);
      await expect(snapshotLinkField(page)).toHaveValue(link);
      await page.keyboard.press("Escape");
      await expect(snapshotDialog(page)).toHaveCount(0);
      await expect(shareButton(page)).toBeFocused();

      const opened = await page.context().newPage();
      await opened.goto(link);
      await expect(opened).toHaveURL(editorAddress);
      await expect(tableCount(opened)).toContainText("17 tables");
      await expect(opened.getByTestId("saved-state")).toHaveText("not saved yet");
    });

    test(`PG-07.1 without the clipboard the link is selected to copy by hand (${side})`, async ({
      page,
    }) => {
      await page.addInitScript(() => {
        Object.defineProperty(navigator, "clipboard", { value: undefined });
      });
      await openSample(page, side);
      await openSnapshotDialog(page);
      await copyButton(page).click();
      await expect(toastText(page, "The link was not copied")).toBeVisible();
      await expect(snapshotLinkField(page)).toBeFocused();
    });

    test(`PG-07.2 a diagram too large for a link is sent with Save as instead (${side})`, async ({
      page,
    }) => {
      await openSample(page, side);
      await showView(page, "Split");
      await putCursorBehind(page, null);
      await pasteCode(
        page,
        `\nTable measurements {\n  id int [pk]\n  Note: '''\n${noiseLines(1500)}\n'''\n}\n`,
      );
      await expect(tableCount(page)).toContainText("18 tables");
      await openSnapshotDialog(page);
      await expect(
        snapshotDialog(page).getByText("This diagram is too large for a link."),
      ).toBeVisible();
      await expect(snapshotLinkField(page)).toHaveCount(0);
      await expect(copyButton(page)).toHaveCount(0);
      await snapshotDialog(page).getByRole("button", { name: "Save as" }).click();
      await expect(snapshotDialog(page)).toHaveCount(0);
      await expect(saveAsDialog(page)).toBeVisible();
    });
  });
}

test("PG-07.1 the opened diagram equals the shared one apart from its id, and only Save stores it", async ({
  page,
}) => {
  await allowClipboard(page);
  await withoutFileSystemAccess(page);
  await openBlogFromTheList(page);
  // A change that is not saved is in the link; one made after it is not.
  await renameDiagram(page, "Shared blog");
  await openSnapshotDialog(page);
  const link = await copyShownLink(page);
  await page.keyboard.press("Escape");
  await renameDiagram(page, "Later name");
  const shared = await documentInLink(link);
  expect(shared.name).toBe("Shared blog");
  expect(shared.schema).toEqual((JSON.parse(blogFileText) as { schema: unknown }).schema);

  // Its own browser, as another person's.
  const visitorContext = await page.context().browser()!.newContext();
  const visitor = await visitorContext.newPage();
  await withoutFileSystemAccess(visitor);
  const requestTexts = watchRequestTexts(visitor);
  await visitor.goto(link);
  await expect(visitor).toHaveURL(editorAddress);
  await expect(visitor.getByTestId("editor-title")).toHaveText("Shared blog");
  await expect(visitor.getByTestId("saved-state")).toHaveText("not saved yet");
  expect(await readBrowserStorageText(visitor)).not.toContain("Shared blog");
  const data = new URL(link).hash.replace("#snapshot=", "");
  expect(requestTexts.length).toBeGreaterThan(0);
  expect(requestTexts.filter((text) => text.includes(data.slice(0, 40)))).toEqual([]);

  await visitor.keyboard.press("ControlOrMeta+Shift+s");
  await saveAsDialog(visitor).getByText("Download", { exact: true }).click();
  const downloading = visitor.waitForEvent("download");
  await saveAsDialog(visitor).getByRole("button", { name: "Save", exact: true }).click();
  const saved = JSON.parse(readFileSync(await (await downloading).path(), "utf8")) as Record<
    string,
    unknown
  >;
  expect(saved.id).not.toBe(shared.id);
  expect({ ...saved, id: null, meta: null }).toEqual({ ...shared, id: null, meta: null });
  await visitorContext.close();
});

test("PG-07.1 a link that was cut says so, leaves the address and creates no diagram", async ({
  page,
}) => {
  await allowClipboard(page);
  await openSample(page, "real");
  await openSnapshotDialog(page);
  const link = await copyShownLink(page);
  const visitor = await page.context().newPage();
  await visitor.goto(link.slice(0, -200));
  await expect(linkProblem(visitor)).toHaveText(
    "This link could not be opened. Part of it may be missing: copy the whole link and try again.",
  );
  await expect(visitor).toHaveURL(listAddress);
});

test("PG-07.2 the large diagram has no link, and one just inside the limit opens", async ({
  page,
}) => {
  await allowClipboard(page);
  await withoutFileSystemAccess(page);
  const openGenerated = async (tableTotal: number) => {
    const { text } = generateDiagram(tableTotal);
    await page.goto(`${basePath}/`);
    const chooser = page.waitForEvent("filechooser");
    await page.getByRole("button", { name: "Open file" }).click();
    await (
      await chooser
    ).setFiles({
      name: "large.dbts.json",
      mimeType: "application/json",
      buffer: Buffer.from(text),
    });
    await expect(tableCount(page)).toContainText(`${tableTotal} tables`);
  };
  await openGenerated(2000);
  await openSnapshotDialog(page);
  await expect(
    snapshotDialog(page).getByText("This diagram is too large for a link."),
  ).toBeVisible();

  // The link holds the code's text too, so 1000 tables do not fit.
  await openGenerated(700);
  await openSnapshotDialog(page);
  const link = await copyShownLink(page);
  expect(link.length).toBeGreaterThan(45_000);
  expect(link.length).toBeLessThanOrEqual(64_000);
  const opened = await page.context().newPage();
  await opened.goto(link);
  await expect(tableCount(opened)).toContainText("700 tables");
  await expect(opened).toHaveURL(editorAddress);
});

test("PG-07.6 the static build asks a server for nothing when it shares", async ({ page }) => {
  await allowClipboard(page);
  const requestTexts = watchRequestTexts(page);
  await openSample(page, "real");
  await openSnapshotDialog(page);
  await copyShownLink(page);
  expect(requestTexts.filter((text) => text.includes("/api/"))).toEqual([]);
});
