// An enum with no values is listed in the Issues panel (CO-09.6), the same steps on the design
// preview and on the real editor (CV-19): the online shop's coupons.kind (a PostgreSQL named
// enum with no values), a new named enum, and a MySQL enum on the blog. And a rule both pages
// share: fitting a table's width counts the AI and `=` badges, so no column name is cut (TB-11.4).
import { expect, test, type Locator, type Page } from "@playwright/test";

import { card, clickHeader, openSample, sides } from "./canvas-behavior-pages";

test.use({ viewport: { width: 1600, height: 1000 } });

const issuesPanel = (page: Page) => page.getByRole("complementary", { name: "Issues" });

/** The Issues panel's entry about one column's empty enum. */
const emptyEnumIssue = (page: Page, columnText: string) =>
  issuesPanel(page).locator("li", { hasText: `${columnText} is an enum with no values yet` });

/** Opens the Issues panel when it is closed. */
async function openIssuesPanel(page: Page) {
  const issuesToggle = page.getByRole("button", { name: "Toggle the issues panel" });
  if ((await issuesToggle.getAttribute("aria-pressed")) !== "true") {
    await issuesToggle.click();
  }
  await expect(issuesPanel(page)).toBeVisible();
}

/** Opens a column in the Tables list from a double-click on its canvas row. */
async function editColumn(page: Page, tableId: string, columnId: string) {
  await card(page, tableId).locator(`[data-column-row="${columnId}"]`).dblclick();
  await expect(page.locator(`[data-column-type="${columnId}"]`)).toBeVisible();
}

/** Picks a type in the Tables list with Enter, which moves on to the enum's values. */
async function pickType(page: Page, columnId: string, typeText: string) {
  const typeField = page.locator(`[data-column-type="${columnId}"]`);
  await typeField.fill(typeText);
  await typeField.press("Enter");
}

/** Types a column's type in the Tables list and leaves the field, which keeps the text. */
async function typeColumnType(page: Page, columnId: string, typeText: string) {
  const typeField = page.locator(`[data-column-type="${columnId}"]`);
  await typeField.fill(typeText);
  await typeField.press("Tab");
}

/** Whether the element shows all its text, not cut with an ellipsis. */
async function showsWholeText(locator: Locator): Promise<boolean> {
  return locator.evaluate((element) => element.scrollWidth <= element.clientWidth);
}

for (const side of sides) {
  test.describe(`The empty enum issue on the ${side} page`, () => {
    test(`CO-09.6 a PostgreSQL enum with no values is a warning in the Issues panel that shows its table, and adding a value clears it (${side})`, async ({
      page,
    }) => {
      await openSample(page, side);
      await openIssuesPanel(page);

      // The online shop's coupon_kind has no values yet: coupons.kind is listed, as a warning
      // with no fix, pointing at coupons.
      const couponKind = emptyEnumIssue(page, "coupons.kind");
      await expect(couponKind).toHaveCount(1);
      await expect(couponKind.getByRole("img", { name: "Warning" })).toBeVisible();
      await expect(couponKind.getByRole("button")).toHaveCount(1);
      await expect(
        couponKind.getByRole("button", { name: "Show on canvas: coupons" }),
      ).toBeVisible();

      // Picking enum makes a new named enum with no values: listed until it gets one.
      const ordersStatus = emptyEnumIssue(page, "orders.status");
      await expect(ordersStatus).toHaveCount(0);
      await editColumn(page, "orders", "orders.status");
      await pickType(page, "orders.status", "enum");
      await expect(ordersStatus).toHaveCount(1);
      await expect(ordersStatus.getByRole("img", { name: "Warning" })).toBeVisible();
      await expect(
        ordersStatus.getByRole("button", { name: "Show on canvas: orders" }),
      ).toBeVisible();

      const valueField = page.getByRole("textbox", { name: "Add a value to status" });
      await expect(valueField).toBeFocused();
      await valueField.fill("paid");
      await valueField.press("Enter");
      await expect(ordersStatus).toHaveCount(0);
      await expect(couponKind).toHaveCount(1);
    });

    test(`CO-09.6 a MySQL enum with no values is a warning in the Issues panel until it gets a value (${side})`, async ({
      page,
    }) => {
      await openSample(page, side, "blog");
      await openIssuesPanel(page);
      const nameIssue = emptyEnumIssue(page, "users.display_name");
      await expect(nameIssue).toHaveCount(0);

      await editColumn(page, "users", "users.display_name");
      await pickType(page, "users.display_name", "enum");
      await expect(nameIssue).toHaveCount(1);
      await expect(nameIssue.getByRole("img", { name: "Warning" })).toBeVisible();
      await expect(nameIssue.getByRole("button")).toHaveCount(1);
      await expect(nameIssue.getByRole("button", { name: "Show on canvas: users" })).toBeVisible();

      const valueField = page.getByRole("textbox", { name: "Add a value to display_name" });
      await expect(valueField).toBeFocused();
      await valueField.fill("guest");
      await valueField.press("Enter");
      await expect(nameIssue).toHaveCount(0);
    });

    test(`TB-11.4 double-clicking a corner fits a table's width with the AI and = badges counted, so no column name is cut (${side})`, async ({
      page,
    }) => {
      await openSample(page, side, "blog");
      // users.created_at keeps its `=` badge through a type change; with `timestamp(6)` it is the
      // widest row only with the badge counted, so a fit that left the badge out cut its name.
      const createdAtRow = card(page, "users").locator('[data-column-row="users.created_at"]');
      await createdAtRow.dblclick();
      await typeColumnType(page, "users.created_at", "timestamp(6)");
      await expect(createdAtRow.getByTestId("column-type")).toHaveText("timestamp(6)");
      await expect(createdAtRow.locator("[data-default-value]")).toHaveCount(1);

      await clickHeader(page, "users");
      const widthBefore = (await card(page, "users").boundingBox())!.width;
      await card(page, "users").locator('[data-table-resize-corner="right"]').last().dblclick();
      await expect
        .poll(async () => (await card(page, "users").boundingBox())!.width)
        .not.toBe(widthBefore);
      // The name and the type sit side by side, neither cut; the AI row keeps its name too.
      expect(await showsWholeText(createdAtRow.getByText("created_at", { exact: true }))).toBe(
        true,
      );
      expect(await showsWholeText(createdAtRow.getByTestId("column-type"))).toBe(true);
      const idRow = card(page, "users").locator('[data-column-row="users.id"]');
      await expect(idRow.locator("[data-auto-increment]")).toHaveCount(1);
      expect(await showsWholeText(idRow.getByText("id", { exact: true }))).toBe(true);
    });
  });
}
