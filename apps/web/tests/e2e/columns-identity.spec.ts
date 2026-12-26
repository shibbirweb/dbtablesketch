// SQL Server's identity columns, the same steps on the design preview and on the real editor
// (CV-19): the Identity checkbox and the types that offer it (CO-07.1), the seed and increment
// fields (CO-07.2), the badge's tooltip (CO-07.3), a refused second identity (CO-07.4) and a
// switch to another database and back (CO-07.6).
import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "@playwright/test";

import { openSample, sides } from "./canvas-behavior-pages";
import {
  autoIncrementBadge,
  canvasRow,
  identityCheckbox,
  incrementField,
  numbersButton,
  openAttributesRow,
  seedField,
  switchDialect,
  typeColumnType,
} from "./columns-identity-pages";
import { closeIssuesPanel } from "./design-parity-pages";
import { issueAbout, openIssuesPanel, undo } from "./issues-pages";

test.use({ viewport: { width: 1600, height: 1000 } });

async function expectNoAxeViolations(page: Page) {
  await expect(page.locator("[data-bits-floating-content-wrapper]")).toHaveCount(0);
  const { violations } = await new AxeBuilder({ page }).analyze();
  expect(violations, JSON.stringify(violations, null, 2)).toEqual([]);
}

for (const side of sides) {
  test.describe(`identity columns on the ${side} page`, () => {
    test(`CO-07.1 CO-07.3 Identity is offered for whole numbers only, starts at (1,1) and shows on the badge, one undo step each way (${side})`, async ({
      page,
    }) => {
      await openSample(page, side, "blog");
      await switchDialect(page, "MySQL", "SQL Server");
      const badge = autoIncrementBadge(page, "users", "users.id");
      await expect(badge).toHaveText("AI");
      await expect(badge).toHaveAttribute("title", "IDENTITY(1,1)");

      const row = await openAttributesRow(page, "users", "id");
      await expect(identityCheckbox(row)).toBeChecked();
      await expect(numbersButton(row)).toHaveText("(1,1)");
      await identityCheckbox(row).uncheck();
      await expect(badge).toHaveCount(0);
      await expect(numbersButton(row)).toHaveCount(0);

      for (const [typeText, offeredCount] of [
        ["tinyint", 1],
        ["bigint", 1],
        ["decimal(10,0)", 1],
        ["decimal(10,2)", 0],
        ["float", 0],
        ["nvarchar(20)", 0],
        ["int", 1],
      ] as const) {
        await typeColumnType(page, "users.id", typeText);
        await expect(identityCheckbox(row), typeText).toHaveCount(offeredCount);
      }

      await identityCheckbox(row).check();
      await expect(badge).toHaveAttribute("title", "IDENTITY(1,1)");
      await undo(page);
      await expect(badge).toHaveCount(0);
      await expect(identityCheckbox(row)).not.toBeChecked();
    });

    test(`CO-07.2 CO-07.3 the seed and increment take whole numbers, refuse an increment of 0, and are saved as one undo step (${side})`, async ({
      page,
    }) => {
      await openSample(page, side, "blog");
      await switchDialect(page, "MySQL", "SQL Server");
      const badge = autoIncrementBadge(page, "users", "users.id");
      const row = await openAttributesRow(page, "users", "id");
      await numbersButton(row).click();
      await expect(seedField(row)).toBeFocused();
      await expect(seedField(row)).toHaveValue("1");
      await expect(incrementField(row)).toHaveValue("1");

      await seedField(row).fill("100");
      await incrementField(row).fill("0");
      await incrementField(row).press("Enter");
      await expect(row.getByRole("alert")).toHaveText("The increment cannot be 0");
      await expect(incrementField(row)).toHaveAttribute("aria-invalid", "true");
      await seedField(row).fill("1.5");
      await seedField(row).press("Enter");
      await expect(row.getByRole("alert")).toHaveText("The seed must be a whole number");
      await expect(badge).toHaveAttribute("title", "IDENTITY(1,1)");

      await seedField(row).fill("100");
      await incrementField(row).fill("5");
      await incrementField(row).press("Enter");
      await expect(numbersButton(row)).toHaveText("(100,5)");
      await expect(numbersButton(row)).toBeFocused();
      await expect(badge).toHaveAttribute("title", "IDENTITY(100,5)");
      await expect(row.getByRole("alert")).toHaveCount(0);

      // Leaving the fields saves them too; Escape keeps what there was.
      await numbersButton(row).click();
      await seedField(row).fill("-1");
      await incrementField(row).fill("-2");
      await row.getByRole("textbox", { name: "Default" }).focus();
      await expect(numbersButton(row)).toHaveText("(-1,-2)");
      await numbersButton(row).click();
      await seedField(row).fill("7");
      await seedField(row).press("Escape");
      await expect(numbersButton(row)).toHaveText("(-1,-2)");

      await undo(page);
      await expect(badge).toHaveAttribute("title", "IDENTITY(100,5)");
      await undo(page);
      await expect(badge).toHaveAttribute("title", "IDENTITY(1,1)");
    });

    test(`CO-07.4 a second identity is refused with a message, and its checkbox goes back to off (${side})`, async ({
      page,
    }) => {
      await openSample(page, side, "blog");
      await switchDialect(page, "MySQL", "SQL Server");
      const row = await openAttributesRow(page, "users", "display_name");
      await typeColumnType(page, "users.display_name", "int");
      await identityCheckbox(row).click();
      await expect(
        page.getByText(
          "Table users already has an identity column (id); a table can have only one",
        ),
      ).toBeVisible();
      await expect(identityCheckbox(row)).not.toBeChecked();
      await expect(autoIncrementBadge(page, "users", "users.display_name")).toHaveCount(0);
      await expect(autoIncrementBadge(page, "users", "users.id")).toHaveCount(1);
    });

    test(`CO-07.6 a switch to MySQL lists the seed and increment it loses, and the column still counts (${side})`, async ({
      page,
    }) => {
      await openSample(page, side, "blog");
      await switchDialect(page, "MySQL", "SQL Server");
      const row = await openAttributesRow(page, "users", "id");
      await numbersButton(row).click();
      await seedField(row).fill("100");
      await seedField(row).press("Enter");
      await expect(numbersButton(row)).toHaveText("(100,1)");
      await switchDialect(page, "SQL Server", "MySQL");
      await expect(autoIncrementBadge(page, "users", "users.id")).toHaveAttribute(
        "title",
        "Auto increment",
      );
      await expect(canvasRow(page, "users", "users.id").getByTestId("column-type")).toHaveText(
        "int",
      );
      await openIssuesPanel(page);
      await expect(
        issueAbout(page, "users.id changed from int identity(100,1) to int auto_increment"),
      ).toHaveCount(1);
    });

    test(`CO-07.2 the identity fields have no axe violations in light and dark (${side})`, async ({
      page,
    }) => {
      test.setTimeout(90_000);
      await openSample(page, side, "blog");
      await switchDialect(page, "MySQL", "SQL Server");
      const row = await openAttributesRow(page, "users", "id");
      await expect(numbersButton(row)).toBeVisible();
      await expectNoAxeViolations(page);
      await numbersButton(row).click();
      await incrementField(row).fill("0");
      await incrementField(row).press("Enter");
      await expect(row.getByRole("alert")).toBeVisible();
      for (const colorScheme of ["light", "dark"] as const) {
        await page.emulateMedia({ colorScheme });
        await expectNoAxeViolations(page);
      }
    });

    test(`CO-07.2 the identity fields fit a screen 360 px wide (${side})`, async ({ page }) => {
      await openSample(page, side, "blog");
      await switchDialect(page, "MySQL", "SQL Server");
      const row = await openAttributesRow(page, "users", "id");
      // On a phone the open right panel lies over the Tables list.
      await closeIssuesPanel(page);
      await page.setViewportSize({ width: 360, height: 760 });
      if (!(await page.getByRole("tabpanel", { name: "Tables" }).isVisible())) {
        await page.getByRole("button", { name: "Toggle the left panel" }).click();
      }
      await numbersButton(row).click();
      for (const control of [identityCheckbox(row), seedField(row), incrementField(row)]) {
        await control.scrollIntoViewIfNeeded();
        const box = (await control.boundingBox())!;
        expect(box.x).toBeGreaterThanOrEqual(0);
        expect(box.x + box.width).toBeLessThanOrEqual(360);
      }
    });
  });
}
