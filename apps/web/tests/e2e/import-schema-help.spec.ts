import { expect, test, type Locator, type Page } from "@playwright/test";

import { openSample, sides } from "./canvas-behavior-pages";
import {
  backButton,
  expectStep,
  importDialog,
  nextButton,
  pasteAndGoNext,
} from "./import-dialog-pages";

// "How to get your schema" on the import dialog's Source step (IM-08.1, IM-08.2): the same steps on
// the design preview and the real editor, each on the online shop (PostgreSQL).

const prismaCommand =
  "npx prisma@7 migrate diff --from-empty --to-schema prisma/schema.prisma --script";

const helpButton = (dialog: Locator) =>
  dialog.getByRole("button", { name: "How to get your schema" });
const listedCommands = (dialog: Locator) => dialog.locator("[data-schema-command]");
const announcement = (dialog: Locator) => dialog.locator("[data-schema-copy-announcement]");

async function openImportDialog(page: Page) {
  await page.keyboard.press("ControlOrMeta+i");
  const dialog = importDialog(page);
  await expectStep(dialog, "Source");
  return dialog;
}

for (const side of sides) {
  test.describe(`import schema help on the ${side} page`, () => {
    test(`IM-08.1 the help starts closed, lists every source with the diagram's database first, and stays as it is left (${side})`, async ({
      page,
    }) => {
      await openSample(page, side);
      const dialog = await openImportDialog(page);
      await expect(helpButton(dialog)).toHaveAttribute("aria-expanded", "false");
      await expect(listedCommands(dialog)).toHaveCount(0);

      await helpButton(dialog).click();
      await expect(helpButton(dialog)).toHaveAttribute("aria-expanded", "true");
      await expect(listedCommands(dialog)).toHaveCount(9);
      await expect(listedCommands(dialog).first()).toContainText("pg_dump --schema-only");
      await expect(
        listedCommands(dialog).first().locator("[data-schema-command-dialects]"),
      ).toHaveText("PostgreSQL");
      const scriptSteps = dialog.locator('[data-schema-command="sqlserver-generate-scripts"]');
      await expect(scriptSteps).toContainText("Generate Scripts");
      await expect(scriptSteps.getByRole("button")).toHaveCount(0);

      await pasteAndGoNext(dialog, "CREATE TABLE gift_cards (id bigint PRIMARY KEY);");
      await expectStep(dialog, "Options");
      await backButton(dialog).click();
      await expect(listedCommands(dialog)).toHaveCount(9);

      await page.keyboard.press("Escape");
      await expect(dialog).toBeHidden();
      await openImportDialog(page);
      await expect(listedCommands(dialog)).toHaveCount(0);
    });

    test(`IM-08.1 the open help leaves the text field and Next in view on a screen 360 px wide (${side})`, async ({
      page,
    }) => {
      await openSample(page, side);
      const dialog = await openImportDialog(page);
      await page.setViewportSize({ width: 360, height: 640 });
      await helpButton(dialog).click();
      await expect(listedCommands(dialog)).toHaveCount(9);
      await expect(nextButton(dialog)).toBeInViewport({ ratio: 1 });
      const field = await dialog.locator("textarea").boundingBox();
      expect(field!.height).toBeGreaterThanOrEqual(120);
      await listedCommands(dialog).last().scrollIntoViewIfNeeded();
      await expect(listedCommands(dialog).last()).toBeInViewport();
      await expect(nextButton(dialog)).toBeInViewport({ ratio: 1 });
      const isCutOff = await dialog.evaluate((element) =>
        [element, ...element.querySelectorAll("form > div, [data-schema-command]")].some(
          (part) => part.scrollWidth > part.clientWidth,
        ),
      );
      expect(isCutOff).toBe(false);
    });

    test(`IM-08.2 Copy puts the exact command on the clipboard and shows Copied (${side})`, async ({
      page,
      context,
    }) => {
      await context.grantPermissions(["clipboard-read", "clipboard-write"]);
      await openSample(page, side);
      const dialog = await openImportDialog(page);
      await helpButton(dialog).click();
      const entries = await listedCommands(dialog).all();
      let copiedCommands = 0;
      for (const entry of entries) {
        const copyButton = entry.getByRole("button", { name: /^Copy / });
        if ((await copyButton.count()) === 0) {
          continue;
        }
        const command = await entry.locator("code").textContent();
        await copyButton.click();
        await expect(entry.getByRole("button", { name: /^Copied / })).toBeVisible();
        await expect(announcement(dialog)).toHaveText("Copied");
        expect(await page.evaluate(() => navigator.clipboard.readText())).toBe(command);
        copiedCommands += 1;
      }
      expect(copiedCommands).toBe(8);
      const prisma = dialog.locator('[data-schema-command="prisma-migrate-diff"]');
      await expect(prisma.locator("code")).toHaveText(prismaCommand);
      await expect(dialog.getByRole("button", { name: /^Copied / })).toHaveCount(0);
      await expectStep(dialog, "Source");
    });

    test(`IM-08.2 a browser that refuses the clipboard gets the command selected (${side})`, async ({
      page,
    }) => {
      await openSample(page, side);
      const dialog = await openImportDialog(page);
      await helpButton(dialog).click();
      await page.evaluate(() => {
        navigator.clipboard.writeText = () => Promise.reject(new Error("refused"));
      });
      const prisma = dialog.locator('[data-schema-command="prisma-migrate-diff"]');
      await prisma.getByRole("button", { name: /^Copy / }).click();
      await expect(announcement(dialog)).toContainText("copy it by hand");
      expect(await page.evaluate(() => getSelection()?.toString())).toBe(prismaCommand);
      await expect(prisma.getByRole("button", { name: /^Copied / })).toHaveCount(0);
    });
  });
}
