// The code in and out of the editor: an import in Split (CM-09.3), the `.dbml` file (CM-10) and the
// DBML link (CM-11), with the same steps on the design preview and the real editor.
import { readFileSync } from "node:fs";

import { expect, test, type Page } from "@playwright/test";

import { basePath } from "../../playwright.config";
import { emptyCanvasPoint, openSample, sides, tableCount } from "./canvas-behavior-pages";
import {
  codeErrorCount,
  codeRegion,
  pasteCode,
  putCursorBehind,
  showView,
  wholeCode,
} from "./code-mode-pages";
import { saveAsDialog } from "./diagram-files";
import {
  choosePastedText,
  expectTablesInStatusBar,
  importButton,
  showReview,
} from "./import-dialog-pages";
import { shareButton } from "./manage-access-pages";
import { snapshotDialog, snapshotLinkField } from "./snapshot-link-pages";

test.use({
  viewport: { width: 2300, height: 1000 },
  permissions: ["clipboard-read", "clipboard-write"],
});

const comment = "// Gift cards: 100% & more, é 😀 #1\n";
const giftCards = `${comment}Table gift_cards {\n  id int [pk]\n}\n`;
const toastText = (page: Page, text: string) => page.locator("[data-sonner-toast]").getByText(text);

async function leaveCode(page: Page): Promise<void> {
  const { x, y } = await emptyCanvasPoint(page);
  await page.mouse.click(x, y);
}

/** What a click downloads: its name and its text. */
async function downloadFrom(page: Page, click: () => Promise<void>) {
  const downloading = page.waitForEvent("download");
  await click();
  const download = await downloading;
  return {
    fileName: download.suggestedFilename(),
    text: readFileSync(await download.path(), "utf8"),
  };
}

const downloadCode = (page: Page) =>
  downloadFrom(page, () =>
    codeRegion(page).getByRole("button", { name: "Download the code" }).click(),
  );

/** Mod+E, DBML, Download. */
async function exportDbml(page: Page) {
  await page.keyboard.press("ControlOrMeta+e");
  const dialog = page.getByRole("dialog", { name: "Export" });
  await dialog.getByText("DBML", { exact: true }).click();
  return downloadFrom(page, () => dialog.getByRole("button", { name: "Download" }).click());
}

async function copyLinkFromMenu(page: Page): Promise<void> {
  await codeRegion(page).getByRole("button", { name: "More code actions" }).click();
  await page.getByRole("menuitem", { name: "Copy DBML link" }).click();
}

const clipboardText = (page: Page) => page.evaluate(() => navigator.clipboard.readText());

for (const side of sides) {
  test.describe(`the code in and out of the ${side} page`, () => {
    test(`CM-09.3 imported SQL is in the code and on the canvas at once, and one undo takes it from both (${side})`, async ({
      page,
    }) => {
      await openSample(page, side);
      await showView(page, "Split");
      await putCursorBehind(page, null);
      await pasteCode(page, "\n// The end\n");
      const textBefore = await wholeCode(page);
      // The editor has a use of its own for Mod+I.
      await leaveCode(page);
      const dialog = await choosePastedText(
        page,
        "CREATE TABLE gift_cards (id bigint PRIMARY KEY);\nCREATE TABLE gift_uses (id bigint PRIMARY KEY, card_id bigint REFERENCES gift_cards (id));",
      );
      await showReview(dialog);
      await importButton(dialog).click();
      await expectTablesInStatusBar(page, 19);
      await expect.poll(() => wholeCode(page)).toMatch(/^Table gift_cards /m);
      expect(await wholeCode(page)).toMatch(/^Table gift_uses /m);
      expect(await wholeCode(page)).toContain("// The end");

      await leaveCode(page);
      await page.keyboard.press("ControlOrMeta+z");
      await expectTablesInStatusBar(page, 17);
      await expect.poll(() => wholeCode(page)).not.toContain("gift_");
      // An undo on the preview is a change of its diagram, which can leave a blank line.
      const comparable = (text: string) => (side === "real" ? text : text.replace(/\n{2,}/g, "\n"));
      expect(comparable(await wholeCode(page))).toBe(comparable(textBefore));
    });

    test(`CM-10.1 Export > DBML gives the code as the editor shows it (${side})`, async ({
      page,
    }) => {
      await openSample(page, side);
      // Never edited as code: the writer's text, which the editor then shows under the comment with
      // the syntax (CM-14.4).
      const written = await exportDbml(page);
      expect(written.fileName).toBe("online-shop.dbml");
      await showView(page, "Split");
      const shown = await wholeCode(page);
      expect(shown.endsWith(`\n\n${written.text}`)).toBe(true);
      expect(shown.slice(0, -written.text.length)).toMatch(/^(\/\/.*\n)+\n$/);

      await putCursorBehind(page, null);
      await pasteCode(page, giftCards);
      const typed = await wholeCode(page);
      // At once: what was typed is sent first.
      expect((await exportDbml(page)).text).toBe(typed);
      await expect(tableCount(page)).toContainText("18 tables");
      await showView(page, "Canvas");
      expect((await exportDbml(page)).text).toBe(typed);
    });

    test(`CM-10.2 Download gives the same file, and with errors says how many (${side})`, async ({
      page,
    }) => {
      await openSample(page, side);
      await showView(page, "Split");
      await putCursorBehind(page, null);
      await pasteCode(page, giftCards);
      expect(await downloadCode(page)).toEqual({
        fileName: "online-shop.dbml",
        text: await wholeCode(page),
      });
      await expect(toastText(page, "Downloaded online-shop.dbml")).toBeVisible();

      await pasteCode(page, "Table broken {\n");
      await expect(codeErrorCount(page)).toHaveText("1 error");
      const withError = await downloadCode(page);
      expect(withError.text).toBe(await wholeCode(page));
      expect(withError.text.endsWith("Table broken {\n")).toBe(true);
      await expect(
        toastText(page, "Downloaded online-shop.dbml. The code has 1 error."),
      ).toBeVisible();
    });

    test(`CM-11.1 Copy DBML link opens a new diagram with the same code and schema (${side})`, async ({
      page,
    }) => {
      await openSample(page, side);
      await showView(page, "Split");
      await putCursorBehind(page, null);
      await pasteCode(page, giftCards);
      await expect(tableCount(page)).toContainText("18 tables");
      const text = await wholeCode(page);
      const counts = /\d+ tables.*?\d+ relationships/s.exec(await tableCount(page).innerText())![0];
      await copyLinkFromMenu(page);
      await expect(toastText(page, "DBML link copied")).toBeVisible();
      const link = await clipboardText(page);
      expect(link).toBe(
        `${new URL(page.url()).origin}${basePath}/?driver=pgsql#dbml=${encodeURIComponent(text)}`,
      );

      // The palette copies the same, also while no editor shows the code.
      await showView(page, "Canvas");
      await page.evaluate(() => navigator.clipboard.writeText(""));
      await page.keyboard.press("ControlOrMeta+k");
      const palette = page.getByRole("dialog", { name: "Command palette" });
      await palette.getByRole("combobox").fill("Copy DBML link");
      await palette.getByRole("option", { name: /^Copy DBML link/ }).click();
      await expect.poll(() => clipboardText(page)).toBe(link);

      const opened = await page.context().newPage();
      await opened.goto(link);
      await expect(opened).toHaveURL(new RegExp(`${basePath}/d/[^/?#]+$`));
      await expect(tableCount(opened)).toContainText("18 tables");
      expect(await tableCount(opened).innerText()).toContain(counts);
      await showView(opened, "Code");
      expect(await wholeCode(opened)).toBe(text);
    });

    test(`CM-11.2 a code too large for a link offers Save to file and a snapshot link instead (${side})`, async ({
      page,
    }) => {
      await openSample(page, side);
      await showView(page, "Split");
      await putCursorBehind(page, null);
      await pasteCode(page, `// ${"long ".repeat(13_000)}\n`);
      await copyLinkFromMenu(page);
      await expect(toastText(page, "This diagram is too large for a link.")).toBeVisible();
      expect(await clipboardText(page)).not.toContain("#dbml=");
      await page
        .locator("[data-sonner-toast]")
        .getByRole("button", { name: "Save to file" })
        .click();
      await expect(saveAsDialog(page)).toBeVisible();
      await page.keyboard.press("Escape");
      await expect(saveAsDialog(page)).toHaveCount(0);

      await copyLinkFromMenu(page);
      await page
        .locator("[data-sonner-toast]")
        .getByRole("button", { name: "Snapshot link" })
        .click();
      // The same diagram fits there, since that link is compressed.
      await expect(snapshotLinkField(page)).toHaveValue(/#snapshot=/);
      await page.keyboard.press("Escape");
      await expect(snapshotDialog(page)).toHaveCount(0);
      await expect(shareButton(page)).toBeFocused();
    });
  });
}
