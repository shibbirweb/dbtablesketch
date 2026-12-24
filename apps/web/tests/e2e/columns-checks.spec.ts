// Check constraints, the same steps on the design preview and on the real editor (CV-19): a
// column's checks in its attributes row (CO-20.1), a table's in their section (CO-20.2), the CK
// badge on the canvas (CO-20.3) and their issues in the Issues panel (CO-20.6, CO-20.7).
import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "@playwright/test";

import { card, openSample, sides } from "./canvas-behavior-pages";
import {
  attributesToggle,
  canvasRow,
  checkBadge,
  checkSection,
  enterCheck,
  expressionField,
  nameField,
  openColumnChecks,
  openTableCheckDraft,
  tablesList,
} from "./columns-checks-pages";
import { issueAbout, openIssuesPanel, undo } from "./issues-pages";

test.use({ viewport: { width: 1600, height: 1000 } });

const priceId = "products.price_cents";
const liveRegion = (page: Page) => page.locator("p.sr-only[aria-live=polite]");

async function expectNoAxeViolations(page: Page) {
  await expect(page.locator("[data-bits-floating-content-wrapper]")).toHaveCount(0);
  const { violations } = await new AxeBuilder({ page }).analyze();
  expect(violations, JSON.stringify(violations, null, 2)).toEqual([]);
}

for (const side of sides) {
  test.describe(`checks on the ${side} page`, () => {
    test(`CO-20.1 CO-20.3 a column takes several checks, each with an optional name, that light the toggle and show the badge, one undo step each (${side})`, async ({
      page,
    }) => {
      await openSample(page, side);
      const badge = checkBadge(page, "products", priceId);
      await expect(badge).toHaveCount(0);
      const row = await openColumnChecks(page, "products", "price_cents");
      await expect(attributesToggle(page, priceId)).toHaveAttribute("title", "Attributes");

      const addCheck = row.getByRole("button", { name: "Add check to price_cents" });
      await addCheck.click();
      await enterCheck(row, "price_cents", 1, "price_cents > 0");
      await expect(liveRegion(page)).toHaveText("Check added to products.price_cents");
      await expect(badge).toHaveText("CK");
      await expect(badge).toHaveAttribute("title", "Check price_cents > 0");
      // Focus is back on Add check, so the keyboard adds the next one.
      await expect(addCheck).toBeFocused();
      await addCheck.press("Enter");
      await enterCheck(row, "price_cents", 2, "price_cents < 100000", "sane_price");
      await expect(nameField(row, "price_cents", 1)).toHaveValue("");
      await expect(nameField(row, "price_cents", 2)).toHaveValue("sane_price");
      await expect(badge).toHaveAttribute("title", "Check price_cents > 0, price_cents < 100000");
      await expect(attributesToggle(page, priceId)).toHaveAttribute(
        "title",
        "Attributes: check price_cents > 0, check price_cents < 100000",
      );
      await expect(attributesToggle(page, priceId)).toHaveClass(/text-blueprint!/);

      await expressionField(row, "price_cents", 1).fill("price_cents >= 0");
      await expressionField(row, "price_cents", 1).press("Enter");
      await expect(badge).toHaveAttribute("title", "Check price_cents >= 0, price_cents < 100000");
      await nameField(row, "price_cents", 1).fill("not_negative");
      await nameField(row, "price_cents", 1).press("Tab");
      await expect(liveRegion(page)).toHaveText("Check changed on products.price_cents");
      await row.getByRole("button", { name: "Delete check 2 of price_cents" }).click();
      await expect(badge).toHaveAttribute("title", "Check price_cents >= 0");
      await expect(addCheck).toBeFocused();

      // Undo: the delete, the name, the expression, then each added check.
      await undo(page);
      await expect(nameField(row, "price_cents", 2)).toHaveValue("sane_price");
      await undo(page);
      await expect(nameField(row, "price_cents", 1)).toHaveValue("");
      await undo(page);
      await expect(expressionField(row, "price_cents", 1)).toHaveValue("price_cents > 0");
      await undo(page);
      await expect(expressionField(row, "price_cents", 2)).toHaveCount(0);
      await undo(page);
      await expect(badge).toHaveCount(0);
      await expect(attributesToggle(page, priceId)).toHaveAttribute("title", "Attributes");
    });

    test(`CO-20.1 a new check is added when it is left, dropped when empty or on Escape, and an emptied one keeps its text (${side})`, async ({
      page,
    }) => {
      await openSample(page, side);
      const row = await openColumnChecks(page, "products", "price_cents");
      const addCheck = row.getByRole("button", { name: "Add check to price_cents" });
      const badge = checkBadge(page, "products", priceId);
      const defaultField = row.getByRole("textbox", { name: "Default" });

      await addCheck.click();
      await expect(expressionField(row, "price_cents")).toBeFocused();
      await defaultField.click();
      await expect(expressionField(row, "price_cents")).toHaveCount(0);

      await addCheck.click();
      await expressionField(row, "price_cents").fill("price_cents > 1");
      await expressionField(row, "price_cents").press("Escape");
      await expect(expressionField(row, "price_cents")).toHaveCount(0);
      await expect(addCheck).toBeFocused();

      await addCheck.click();
      await expressionField(row, "price_cents").fill("price_cents > 2");
      await row.getByRole("button", { name: "Discard the new check" }).click();
      await expect(expressionField(row, "price_cents")).toHaveCount(0);
      await expect(badge).toHaveCount(0);

      await addCheck.click();
      await expressionField(row, "price_cents").fill("price_cents > 3");
      // From the expression to the name is not leaving the new check.
      await expressionField(row, "price_cents").press("Tab");
      await expect(nameField(row, "price_cents")).toBeFocused();
      await expect(badge).toHaveCount(0);
      await defaultField.click();
      await expect(badge).toHaveAttribute("title", "Check price_cents > 3");
      await expect(defaultField).toBeFocused();

      const expression = expressionField(row, "price_cents", 1);
      await expression.fill("");
      await expression.press("Enter");
      await expect(expression).toHaveValue("price_cents > 3");
      await expect(badge).toHaveAttribute("title", "Check price_cents > 3");
      // Only the one added check is there to undo.
      await undo(page);
      await expect(badge).toHaveCount(0);
    });

    test(`CO-20.2 a table's checks have a section under its indexes, hidden while there are none, and no badge (${side})`, async ({
      page,
    }) => {
      await openSample(page, side);
      await canvasRow(page, "products", priceId).dblclick();
      const section = checkSection(page, "products");
      await expect(section).toHaveCount(0);

      await openTableCheckDraft(page, "products");
      await expressionField(section, "products").press("Escape");
      await expect(section).toHaveCount(0);
      const menuButton = tablesList(page).getByRole("button", {
        name: "More actions for products",
        exact: true,
      });
      await expect(menuButton).toBeFocused();

      await openTableCheckDraft(page, "products");
      await enterCheck(section, "products", 1, "price_cents < 5000 OR name <> ''", "named_price");
      await section.getByRole("button", { name: "Add check to products" }).click();
      await enterCheck(section, "products", 2, "price_cents > 0");
      await expect(nameField(section, "products", 1)).toHaveValue("named_price");
      await expect(nameField(section, "products", 2)).toHaveValue("");
      await expect(card(page, "products").locator("[data-check-badge]")).toHaveCount(0);

      // Under the columns, above the buttons.
      const sectionBox = (await section.boundingBox())!;
      const columnsBox = (await tablesList(page)
        .getByRole("list", { name: "Columns of products" })
        .boundingBox())!;
      const buttonBox = (await tablesList(page)
        .getByRole("button", { name: "Add column" })
        .boundingBox())!;
      expect(sectionBox.y).toBeGreaterThanOrEqual(columnsBox.y + columnsBox.height);
      expect(sectionBox.y + sectionBox.height).toBeLessThanOrEqual(buttonBox.y);

      await section.getByRole("button", { name: "Delete check 2 of products" }).click();
      await expect(expressionField(section, "products", 2)).toHaveCount(0);
      await section.getByRole("button", { name: "Delete check 1 of products" }).click();
      await expect(section).toHaveCount(0);
      await expect(menuButton).toBeFocused();
      await undo(page);
      await expect(expressionField(section, "products", 1)).toHaveValue(
        "price_cents < 5000 OR name <> ''",
      );
      await undo(page);
      await expect(expressionField(section, "products", 2)).toHaveValue("price_cents > 0");
      await undo(page);
      await undo(page);
      await expect(section).toHaveCount(0);
    });

    test(`CO-20.6 CO-20.7 the Issues panel lists a shared check name and an unknown column, and shows their table (${side})`, async ({
      page,
    }) => {
      await openSample(page, side);
      const row = await openColumnChecks(page, "products", "price_cents");
      await row.getByRole("button", { name: "Add check to price_cents" }).click();
      await enterCheck(row, "price_cents", 1, "cost_cents > 0", "good_price");
      await openTableCheckDraft(page, "products");
      await enterCheck(
        checkSection(page, "products"),
        "products",
        1,
        "price_cents > 0",
        "Good_Price",
      );
      await openIssuesPanel(page);
      const unknownColumn = issueAbout(
        page,
        "Check good_price of table products names cost_cents, which is no column of the table",
      );
      await expect(unknownColumn.getByRole("img", { name: "Warning" })).toBeVisible();
      const sharedName = issueAbout(page, "Table products has 2 checks named good_price");
      await expect(sharedName.getByRole("img", { name: "Error" })).toBeVisible();
      await sharedName.getByRole("button", { name: /products/ }).click();
      await expect(card(page, "products")).toBeVisible();

      await expressionField(row, "price_cents", 1).fill("price_cents > 1");
      await expressionField(row, "price_cents", 1).press("Enter");
      await expect(unknownColumn).toHaveCount(0);
      await expect(sharedName).toHaveCount(1);
    });

    test(`CO-20.1 CO-20.2 the check fields have no axe violations in light and dark (${side})`, async ({
      page,
    }) => {
      test.setTimeout(90_000);
      await openSample(page, side);
      const row = await openColumnChecks(page, "products", "price_cents");
      await row.getByRole("button", { name: "Add check to price_cents" }).click();
      await enterCheck(row, "price_cents", 1, "price_cents > 0");
      await openTableCheckDraft(page, "products");
      await enterCheck(checkSection(page, "products"), "products", 1, "price_cents > 0", "priced");
      await row.getByRole("button", { name: "Add check to price_cents" }).click();
      await expect(expressionField(row, "price_cents")).toBeFocused();
      for (const colorScheme of ["light", "dark"] as const) {
        await page.emulateMedia({ colorScheme });
        await expectNoAxeViolations(page);
      }
    });

    test(`CO-20.1 CO-20.2 the check fields fit a screen 360 px wide (${side})`, async ({
      page,
    }) => {
      await openSample(page, side);
      const row = await openColumnChecks(page, "products", "price_cents");
      await row.getByRole("button", { name: "Add check to price_cents" }).click();
      const longExpression = "price_cents > 0 AND price_cents < 100000 AND price_cents <> 13";
      await enterCheck(row, "price_cents", 1, longExpression, "a_long_name_for_a_price_check");
      await openTableCheckDraft(page, "products");
      const section = checkSection(page, "products");
      await enterCheck(section, "products", 1, longExpression, "another_long_name_for_a_check");
      await page.setViewportSize({ width: 360, height: 760 });
      if (!(await tablesList(page).isVisible())) {
        await page.getByRole("button", { name: "Toggle the left panel" }).click();
      }
      for (const [scope, ownerName] of [
        [row, "price_cents"],
        [section, "products"],
      ] as const) {
        const deleteButton = scope.getByRole("button", { name: `Delete check 1 of ${ownerName}` });
        await deleteButton.scrollIntoViewIfNeeded();
        for (const control of [
          expressionField(scope, ownerName, 1),
          nameField(scope, ownerName, 1),
          deleteButton,
        ]) {
          const box = (await control.boundingBox())!;
          expect(box.x).toBeGreaterThanOrEqual(0);
          expect(box.x + box.width).toBeLessThanOrEqual(360);
          expect(box.width).toBeGreaterThanOrEqual(20);
        }
      }
    });
  });
}
