// PostgreSQL named enums, the same steps on the design preview and on the real editor (CV-19), on
// the online shop: picking enum makes `<table>_<column>`, renamable and unique; the type picker
// lists the diagram's enums in an Enums group; every column using one shares its values; the
// canvas shows the name with the values in a tooltip (CO-09.5). The values row edits the named
// enum (CO-09.3, PostgreSQL side).
import { expect, test, type Locator, type Page } from "@playwright/test";

import { card, openSample, sides } from "./canvas-behavior-pages";

test.use({ viewport: { width: 1600, height: 1000 } });

const canvasType = (page: Page, tableId: string, columnId: string) =>
  card(page, tableId).locator(`[data-column-row="${columnId}"]`).getByTestId("column-type");

const chipsOf = (page: Page, columnName: string) =>
  page.getByRole("list", { name: `Values of ${columnName}` }).locator("[data-enum-chip]");

const enumNameField = (page: Page, columnName: string) =>
  page.getByRole("textbox", { name: `Enum type name of ${columnName}` });

/** Opens a column in the Tables list from a double-click on its canvas row. */
async function editColumn(page: Page, tableId: string, columnId: string) {
  await card(page, tableId).locator(`[data-column-row="${columnId}"]`).dblclick();
  await expect(page.locator(`[data-column-type="${columnId}"]`)).toBeVisible();
}

/** Types a column's type in the Tables list and leaves the field, which keeps the text. */
async function typeColumnType(page: Page, columnId: string, typeText: string) {
  const typeField = page.locator(`[data-column-type="${columnId}"]`);
  await typeField.fill(typeText);
  await typeField.press("Tab");
}

/** Renames the enum in a column's values row by leaving its name field. */
async function renameEnum(field: Locator, enumName: string) {
  await field.fill(enumName);
  await field.press("Tab");
}

/** Pastes text into a field as the clipboard would. */
async function pasteInto(field: Locator, text: string) {
  await field.evaluate((element, pastedText) => {
    const clipboardData = new DataTransfer();
    clipboardData.setData("text/plain", pastedText);
    element.dispatchEvent(
      new ClipboardEvent("paste", { clipboardData, bubbles: true, cancelable: true }),
    );
  }, text);
}

/** Undoes the last change with the keyboard, from outside any field or chip. */
async function undo(page: Page) {
  await page.evaluate(() => (document.activeElement as HTMLElement | null)?.blur());
  await page.keyboard.press("ControlOrMeta+z");
}

for (const side of sides) {
  test.describe(`PostgreSQL named enums on the ${side} page`, () => {
    test(`CO-09.5 picking enum makes a named enum <table>_<column>, renamable, a taken name refused and the next free name numbered (${side})`, async ({
      page,
    }) => {
      await openSample(page, side);
      await editColumn(page, "orders", "orders.status");
      const typeField = page.locator('[data-column-type="orders.status"]');
      await typeField.fill("enum");
      await typeField.press("Enter");

      // The new enum is named after the table and the column; its values come next.
      const nameField = enumNameField(page, "status");
      await expect(nameField).toHaveValue("orders_status");
      const valueField = page.getByRole("textbox", { name: "Add a value to status" });
      await expect(valueField).toBeFocused();
      await valueField.fill("paid");
      await valueField.press("Enter");
      await expect(chipsOf(page, "status")).toHaveText(["paid"]);
      const statusType = canvasType(page, "orders", "orders.status");
      await expect(statusType).toHaveText("orders_status");
      await expect(statusType).toHaveAttribute("title", "orders_status: paid");

      // Back to text and enum again: orders_status is still there, so the new one is numbered.
      await typeColumnType(page, "orders.status", "text");
      await expect(nameField).toHaveCount(0);
      await expect(statusType).toHaveText("text");
      await typeColumnType(page, "orders.status", "enum");
      await expect(nameField).toHaveValue("orders_status_2");
      await expect(chipsOf(page, "status")).toHaveCount(0);
      await expect(statusType).toHaveText("orders_status_2");

      // A name another enum has, in any case, is refused and the old one kept.
      await renameEnum(nameField, "Payment_Method");
      await expect(
        page.getByText("Another enum is named Payment_Method. The old name is kept."),
      ).toBeVisible();
      await expect(nameField).toHaveValue("orders_status_2");

      // A free name renames it, and the canvas shows the new name; undo brings the old one back.
      await renameEnum(nameField, "order_state");
      await expect(statusType).toHaveText("order_state");
      await expect(nameField).toHaveValue("order_state");
      await undo(page);
      await expect(statusType).toHaveText("orders_status_2");
      await expect(nameField).toHaveValue("orders_status_2");
    });

    test(`CO-09.5 the type picker lists the diagram's enums in an Enums group, a column picking one shares its values, and the canvas shows the name with the values in a tooltip (${side})`, async ({
      page,
    }) => {
      await openSample(page, side);
      const methodType = canvasType(page, "payments", "payments.method");
      await expect(methodType).toHaveText("payment_method");
      await expect(methodType).toHaveAttribute(
        "title",
        "payment_method: card, bank_transfer, wallet",
      );
      await expect(canvasType(page, "coupons", "coupons.kind")).toHaveAttribute(
        "title",
        "coupon_kind: no values yet",
      );

      await editColumn(page, "orders", "orders.status");
      await page.locator('[data-column-type="orders.status"]').click();
      const typeList = page.getByRole("listbox", { name: "Column types" });
      await expect(typeList.getByText("Enums", { exact: true })).toBeVisible();
      const enumOptions = typeList.getByRole("option").filter({
        hasText: /^(fulfillment_status|payment_method|coupon_kind)/,
      });
      await expect(enumOptions).toHaveCount(3);
      await expect(enumOptions.nth(0)).toContainText(
        "pending, packed, shipped, delivered, returned",
      );
      await expect(enumOptions.nth(1)).toContainText("card, bank_transfer, wallet");
      await expect(enumOptions.nth(2)).toContainText("no values yet");

      // Picking one links the column to it: the same values, shared by both columns.
      await enumOptions.nth(1).click();
      const statusType = canvasType(page, "orders", "orders.status");
      await expect(statusType).toHaveText("payment_method");
      await expect(chipsOf(page, "status")).toHaveText(["card", "bank_transfer", "wallet"]);
      await expect(enumNameField(page, "status")).toHaveValue("payment_method");
      await expect(page.getByText("shared by 2 columns")).toBeVisible();

      // A value added on one column is there for every column using the enum.
      const valueField = page.getByRole("textbox", { name: "Add a value to status" });
      await valueField.fill("cash");
      await valueField.press("Enter");
      await expect(methodType).toHaveAttribute(
        "title",
        "payment_method: card, bank_transfer, wallet, cash",
      );
      await expect(statusType).toHaveAttribute(
        "title",
        "payment_method: card, bank_transfer, wallet, cash",
      );
      await undo(page);
      await expect(methodType).toHaveAttribute(
        "title",
        "payment_method: card, bank_transfer, wallet",
      );
      await expect(chipsOf(page, "status")).toHaveText(["card", "bank_transfer", "wallet"]);
    });

    test(`CO-09.3 on PostgreSQL the values row edits the column's named enum: a comma and a paste add, a repeat is refused, x and Backspace remove, Alt+Right reorders, each one undo step (${side})`, async ({
      page,
    }) => {
      await openSample(page, side);
      await editColumn(page, "payments", "payments.method");
      const chips = chipsOf(page, "method");
      await expect(chips).toHaveText(["card", "bank_transfer", "wallet"]);
      await expect(enumNameField(page, "method")).toHaveValue("payment_method");
      const methodType = canvasType(page, "payments", "payments.method");

      const valueField = page.getByRole("textbox", { name: "Add a value to method" });
      await valueField.fill("cash");
      await valueField.press(",");
      await expect(chips).toHaveText(["card", "bank_transfer", "wallet", "cash"]);
      await pasteInto(valueField, "voucher, crypto");
      await expect(chips).toHaveText([
        "card",
        "bank_transfer",
        "wallet",
        "cash",
        "voucher",
        "crypto",
      ]);
      await valueField.fill("card");
      await valueField.press("Enter");
      await expect(page.getByText("card is already in the list.")).toBeVisible();
      await expect(methodType).toHaveAttribute(
        "title",
        "payment_method: card, bank_transfer, wallet, cash, voucher, crypto",
      );

      await valueField.fill("");
      await valueField.press("Backspace");
      await expect(chips).toHaveText(["card", "bank_transfer", "wallet", "cash", "voucher"]);
      await page
        .getByRole("list", { name: "Values of method" })
        .getByRole("button", { name: "Remove value wallet" })
        .click();
      await expect(chips).toHaveText(["card", "bank_transfer", "cash", "voucher"]);
      await chips.first().focus();
      await page.keyboard.press("Alt+ArrowRight");
      await expect(chips).toHaveText(["bank_transfer", "card", "cash", "voucher"]);
      await expect(methodType).toHaveAttribute(
        "title",
        "payment_method: bank_transfer, card, cash, voucher",
      );

      await undo(page);
      await expect(chips).toHaveText(["card", "bank_transfer", "cash", "voucher"]);
      await undo(page);
      await expect(chips).toHaveText(["card", "bank_transfer", "wallet", "cash", "voucher"]);
      await undo(page);
      await expect(chips).toHaveText([
        "card",
        "bank_transfer",
        "wallet",
        "cash",
        "voucher",
        "crypto",
      ]);
      await undo(page);
      await expect(chips).toHaveText(["card", "bank_transfer", "wallet", "cash"]);
      await undo(page);
      await expect(chips).toHaveText(["card", "bank_transfer", "wallet"]);
      await expect(methodType).toHaveAttribute(
        "title",
        "payment_method: card, bank_transfer, wallet",
      );
    });
  });
}
