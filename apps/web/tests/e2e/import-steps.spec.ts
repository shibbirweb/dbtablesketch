import { expect, test, type Locator } from "@playwright/test";

import { openSample, sides } from "./canvas-behavior-pages";
import { dropFile } from "./diagram-files";
import {
  backButton,
  backToOptions,
  choosePastedText,
  chooseUploadedFile,
  expectStep,
  expectTablesInStatusBar,
  importButton,
  importDialog,
  nextButton,
  pasteAndGoNext,
  pasteField,
  readPastedSql,
  showReview,
  tablesInStatusBar,
} from "./import-dialog-pages";

// The import dialog's three steps, Source, Options and Review (IM-14.1 to IM-14.6): the same
// steps on the design preview and the real editor, each on the online shop (PostgreSQL).

/** One new table and a view the importer skips, so nothing clashes. */
const giftCardsSql = `CREATE TABLE gift_cards (
  id serial PRIMARY KEY,
  code varchar(40) NOT NULL UNIQUE
);
CREATE VIEW unused_gift_cards AS SELECT * FROM gift_cards;
`;
const giftCardsCounts = "1 table, 2 columns, 0 relationships, 0 indexes";

/** A table named like the online shop's `orders`. */
const ordersSql = "CREATE TABLE orders (id bigint PRIMARY KEY);";

/** The `[` on line 3 is never closed. */
const dbmlWithAnError = `Table gift_cards {
  id bigint [pk]
  code varchar(40) [not null
}
`;
const dbmlProblem = "Line 3, column 20: This [ has no closing ].";

const formatSelect = (dialog: Locator) => dialog.getByRole("combobox", { name: /^Format/ });
const dialectSelect = (dialog: Locator) => dialog.getByRole("combobox", { name: /^SQL dialect/ });
const counts = (dialog: Locator) => dialog.locator("[data-import-counts]");
const problem = (dialog: Locator) => dialog.locator("[data-import-problem]");
const announcement = (dialog: Locator) => dialog.locator("[data-import-step-announcement]");
const override = (dialog: Locator) => dialog.getByRole("radio", { name: /^Override existing/ });

for (const side of sides) {
  test.describe(`import steps on the ${side} page`, () => {
    test(`IM-14.1 the indicator names three steps and marks the open one, and Next is off while the source is empty (${side})`, async ({
      page,
    }) => {
      await openSample(page, side);
      await page.keyboard.press("ControlOrMeta+i");
      const dialog = importDialog(page);
      const steps = dialog.getByRole("list", { name: "Steps" }).getByRole("listitem");
      await expect(steps).toHaveText([/Source/, /Options/, /Review/]);
      await expectStep(dialog, "Source");
      await expect(announcement(dialog)).toHaveText("Step 1 of 3: Source");
      await expect(dialog.getByRole("radio")).toHaveCount(3);
      await expect(dialog.getByRole("radio", { name: /^Paste text/ })).toBeChecked();
      await expect(backButton(dialog)).toHaveCount(0);

      await expect(nextButton(dialog)).toBeDisabled();
      await pasteField(dialog).fill("  \n ");
      await expect(nextButton(dialog)).toBeDisabled();
      await pasteField(dialog).fill(giftCardsSql);
      await expect(nextButton(dialog)).toBeEnabled();
      await dialog.getByText("Upload a file", { exact: true }).click();
      await expect(nextButton(dialog)).toBeDisabled();
      await dialog.getByText("GitHub", { exact: true }).click();
      await expect(nextButton(dialog)).toBeDisabled();
      await dialog.getByLabel("Repository or file address").fill("https://github.com/octocat/shop");
      await expect(nextButton(dialog)).toBeEnabled();
      await dialog.getByText("Paste text", { exact: true }).click();
      await expect(pasteField(dialog)).toHaveValue(giftCardsSql);

      await nextButton(dialog).click();
      await expectStep(dialog, "Options");
      await expect(announcement(dialog)).toHaveText("Step 2 of 3: Options");
      await nextButton(dialog).click();
      await expectStep(dialog, "Review");
      await expect(announcement(dialog)).toHaveText("Step 3 of 3: Review");
      await expect(nextButton(dialog)).toHaveCount(0);
    });

    test(`IM-14.2 an input that cannot be read keeps the dialog on Source with the line and column (${side})`, async ({
      page,
    }) => {
      await openSample(page, side);
      const dialog = await choosePastedText(page, dbmlWithAnError);

      await expect(problem(dialog)).toHaveText(dbmlProblem);
      await expect(dialog.getByRole("alert")).toHaveCount(1);
      await expectStep(dialog, "Source");
      await expect(pasteField(dialog)).toBeFocused();
      await expect(pasteField(dialog)).toHaveValue(dbmlWithAnError);

      await pasteAndGoNext(dialog, giftCardsSql);
      await expectStep(dialog, "Options");
      await expect(problem(dialog)).toHaveCount(0);
    });

    test(`IM-14.3 Options has the format and dialect, the clashes only when there are some, and reads again when one changes (${side})`, async ({
      page,
    }) => {
      await openSample(page, side);
      const dialog = await readPastedSql(page, giftCardsSql);
      await expect(formatSelect(dialog)).toHaveValue("sql");
      await expect(dialectSelect(dialog)).toHaveValue("postgresql");
      await expect(dialog.getByRole("heading", { name: "Name clashes" })).toHaveCount(0);
      await expect(dialog.getByRole("radio")).toHaveCount(0);
      await expect(counts(dialog)).toHaveCount(0);

      // A format it cannot be read as says so here, and can be changed back.
      await formatSelect(dialog).selectOption("dbtablesketch");
      await expect(problem(dialog)).toBeVisible();
      await expectStep(dialog, "Options");
      await expect(formatSelect(dialog)).toHaveValue("dbtablesketch");
      await expect(nextButton(dialog)).toBeDisabled();
      await formatSelect(dialog).selectOption("sql");
      await expect(problem(dialog)).toHaveCount(0);
      await expect(dialectSelect(dialog)).toHaveValue("postgresql");

      await dialectSelect(dialog).selectOption("mysql");
      await showReview(dialog);
      await expect(dialog.locator("[data-import-log]")).toContainText(
        "The input is MySQL and the diagram is PostgreSQL",
      );

      await backToOptions(dialog);
      await backButton(dialog).click();
      await pasteAndGoNext(dialog, ordersSql);
      await expect(dialog.getByRole("heading", { name: "Name clashes" })).toBeVisible();
      await expect(dialog.locator("[data-import-conflicts]")).toHaveText(
        "These tables already exist: orders",
      );
      await expect(dialog.getByRole("radio", { name: /^Keep both/ })).toBeChecked();
    });

    test(`IM-14.4 Review shows the counts and the log, and Import applies them and closes the dialog (${side})`, async ({
      page,
    }) => {
      await openSample(page, side);
      const tablesBefore = await tablesInStatusBar(page);
      const dialog = await readPastedSql(page, giftCardsSql);
      await expect(importButton(dialog)).toHaveCount(0);
      await nextButton(dialog).click();

      await expect(counts(dialog)).toHaveText(giftCardsCounts);
      const logLines = dialog.locator("[data-import-log]").getByRole("listitem");
      await expect(logLines).toHaveCount(1);
      await expect(logLines).toContainText("Line 5");
      await expect(logLines).toContainText("Skipped: CREATE VIEW unused_gift_cards");
      await expectTablesInStatusBar(page, tablesBefore);

      await importButton(dialog).click();
      await expect(dialog).toBeHidden();
      await expect(page.getByText("Imported 1 table")).toBeVisible();
      await expectTablesInStatusBar(page, tablesBefore + 1);
    });

    test(`IM-14.4 an input with nothing to import says so, with Import off (${side})`, async ({
      page,
    }) => {
      await openSample(page, side);
      const dialog = await readPastedSql(page, "INSERT INTO settings VALUES (1);");
      await showReview(dialog);
      await expect(dialog.getByText("Nothing to import:")).toBeVisible();
      await expect(importButton(dialog)).toBeDisabled();
      await expect(backButton(dialog)).toBeFocused();
    });

    test(`IM-14.5 Back keeps the text, the dialect and the clash choice, and a changed text is read as detected (${side})`, async ({
      page,
    }) => {
      await openSample(page, side);
      const dialog = await readPastedSql(page, ordersSql);
      await dialectSelect(dialog).selectOption("mysql");
      await dialog.getByText("Override existing", { exact: true }).click();
      await showReview(dialog);

      await backToOptions(dialog);
      await expect(dialectSelect(dialog)).toHaveValue("mysql");
      await expect(override(dialog)).toBeChecked();
      await backButton(dialog).click();
      await expectStep(dialog, "Source");
      await expect(pasteField(dialog)).toHaveValue(ordersSql);

      await nextButton(dialog).click();
      await expect(dialectSelect(dialog)).toHaveValue("mysql");
      await expect(override(dialog)).toBeChecked();

      await backButton(dialog).click();
      await pasteAndGoNext(dialog, `${ordersSql}\n${giftCardsSql}`);
      await expect(dialectSelect(dialog)).toHaveValue("postgresql");
      await expect(dialog.getByRole("radio", { name: /^Keep both/ })).toBeChecked();
    });

    test(`IM-14.5 Back keeps the chosen file, and another file is read on Next (${side})`, async ({
      page,
    }) => {
      await openSample(page, side);
      await page.keyboard.press("ControlOrMeta+i");
      const dialog = importDialog(page);
      await chooseUploadedFile(page, dialog, { name: "gift-cards.sql", content: giftCardsSql });
      await nextButton(dialog).click();
      await expectStep(dialog, "Options");
      await backButton(dialog).click();
      await expect(dialog.getByRole("radio", { name: /^Upload a file/ })).toBeChecked();
      await expect(dialog.locator("[data-import-file-name]")).toHaveText("gift-cards.sql");

      await chooseUploadedFile(page, dialog, { name: "orders.sql", content: ordersSql });
      await nextButton(dialog).click();
      await expect(dialog.locator("[data-import-conflicts]")).toContainText("orders");
    });

    test(`IM-14.5 closing on any step discards the reading and starts over (${side})`, async ({
      page,
    }) => {
      await openSample(page, side);
      const tablesBefore = await tablesInStatusBar(page);
      for (const closedOn of ["Source", "Options", "Review"] as const) {
        const dialog = await readPastedSql(page, giftCardsSql);
        if (closedOn === "Source") {
          await backButton(dialog).click();
        }
        if (closedOn === "Review") {
          await nextButton(dialog).click();
        }
        await expectStep(dialog, closedOn);
        await dialog.getByRole("button", { name: "Cancel" }).click();
        await expect(dialog).toBeHidden();

        await page.keyboard.press("ControlOrMeta+i");
        await expectStep(dialog, "Source");
        await expect(pasteField(dialog)).toHaveValue("");
        await expect(nextButton(dialog)).toBeDisabled();
        await page.keyboard.press("Escape");
        await expect(dialog).toBeHidden();
      }
      await expectTablesInStatusBar(page, tablesBefore);
    });

    test(`IM-14.6 a dropped file opens the dialog on Options, read, and one that cannot be read on Source (${side})`, async ({
      page,
    }) => {
      await openSample(page, side);
      await dropFile(page, { name: "gift-cards.sql", text: giftCardsSql });
      const dialog = importDialog(page);
      await expectStep(dialog, "Options");
      await expect(dialog.locator("[data-import-file-name]")).toHaveText("gift-cards.sql");
      await expect(formatSelect(dialog)).toHaveValue("sql");
      await expect(formatSelect(dialog)).toBeFocused();
      await page.keyboard.press("Escape");
      await expect(dialog).toBeHidden();

      await dropFile(page, { name: "gift-cards.dbml", text: dbmlWithAnError });
      await expect(problem(dialog)).toHaveText(dbmlProblem);
      await expectStep(dialog, "Source");
      await expect(dialog.locator("[data-import-file-name]")).toHaveText("gift-cards.dbml");
      await expect(dialog.getByRole("radio", { name: /^Upload a file/ })).toBeFocused();
    });

    test(`IM-14.6 the keyboard goes through every step, with focus on the first control of each (${side})`, async ({
      page,
    }) => {
      await openSample(page, side);
      const tablesBefore = await tablesInStatusBar(page);
      await page.keyboard.press("ControlOrMeta+i");
      const dialog = importDialog(page);
      const pasteText = dialog.getByRole("radio", { name: /^Paste text/ });
      await expect(pasteText).toBeFocused();
      await pasteField(dialog).fill(giftCardsSql);
      await nextButton(dialog).press("Enter");
      await expect(formatSelect(dialog)).toBeFocused();
      await nextButton(dialog).press("Enter");
      await expect(importButton(dialog)).toBeFocused();

      await backButton(dialog).press("Enter");
      await expect(formatSelect(dialog)).toBeFocused();
      await backButton(dialog).press("Enter");
      await expect(pasteText).toBeFocused();

      // Enter in a one-line field goes on, as Next does.
      await page.keyboard.press("Enter");
      await expect(formatSelect(dialog)).toBeFocused();
      await nextButton(dialog).press("Enter");
      await expect(importButton(dialog)).toBeFocused();
      await page.keyboard.press("Enter");
      await expect(dialog).toBeHidden();
      await expectTablesInStatusBar(page, tablesBefore + 1);
    });

    test(`IM-14.1 the dialog keeps its height on every step and fits a screen 360 px wide (${side})`, async ({
      page,
    }) => {
      await openSample(page, side);
      const dialog = await readPastedSql(page, ordersSql);
      await page.setViewportSize({ width: 360, height: 640 });
      const sizeOf = async () => {
        await dialog.evaluate((element) =>
          Promise.all(element.getAnimations().map((animation) => animation.finished)),
        );
        const box = await dialog.boundingBox();
        const isCutOff = await dialog.evaluate(
          (element) => element.scrollWidth > element.clientWidth,
        );
        expect(isCutOff).toBe(false);
        expect(box!.x).toBeGreaterThanOrEqual(0);
        expect(box!.x + box!.width).toBeLessThanOrEqual(360);
        expect(box!.y).toBeGreaterThanOrEqual(0);
        expect(box!.y + box!.height).toBeLessThanOrEqual(640);
        return Math.round(box!.height);
      };
      const optionsHeight = await sizeOf();
      await showReview(dialog);
      expect(await sizeOf()).toBe(optionsHeight);
      await backToOptions(dialog);
      await backButton(dialog).click();
      await expectStep(dialog, "Source");
      expect(await sizeOf()).toBe(optionsHeight);
    });
  });
}
