// What the code editor itself does (CM-06.3) and how the keyboard goes in and out of it, on the
// design preview and the real editor.
import { expect, test, type Page } from "@playwright/test";

import { openSample, sides } from "./canvas-behavior-pages";
import { codeRegion, codeText, showView } from "./code-mode-pages";

test.use({ viewport: { width: 1600, height: 900 } });

/** Clicks behind the text of the line that holds `lineText`. */
async function clickLineEnd(page: Page, lineText: string): Promise<void> {
  await codeRegion(page).locator(".cm-line", { hasText: lineText }).first().click();
  await page.keyboard.press("End");
}

for (const side of sides) {
  test.describe(`the code editor on the ${side} page`, () => {
    test("CM-06.3 a block folds from the gutter and opens again", async ({ page }) => {
      await openSample(page, side);
      await showView(page, "Code");
      await expect(codeText(page)).toContainText("shipped");
      // The first one is the comment with the syntax, and the next the enum below it.
      await codeRegion(page).getByTitle("Fold line", { exact: true }).nth(1).click();
      await expect(codeRegion(page).locator(".cm-foldPlaceholder")).toHaveCount(1);
      await expect(codeText(page)).not.toContainText("packed");
      await codeRegion(page).locator(".cm-foldPlaceholder").click();
      await expect(codeText(page)).toContainText("packed");
    });

    test("CM-06.3 the bracket at the cursor and its other one are marked", async ({ page }) => {
      await openSample(page, side);
      await showView(page, "Code");
      await clickLineEnd(page, "Enum fulfillment_status {");
      await expect(codeRegion(page).locator(".cm-matchingBracket")).toHaveText(["{", "}"]);
    });

    test("CM-06.3 Ctrl/Cmd+F finds in the editor and leaves the Tables search alone", async ({
      page,
    }) => {
      await openSample(page, side);
      await showView(page, "Split");
      await clickLineEnd(page, "Enum fulfillment_status {");
      await page.keyboard.press("ControlOrMeta+f");
      const find = codeRegion(page).getByRole("textbox", { name: "Find" });
      await expect(find).toBeFocused();
      // Typed, since the editor takes the text at a key.
      await find.pressSequentially("payment_method");
      await page.keyboard.press("Enter");
      await expect(codeRegion(page).locator(".cm-searchMatch-selected")).toHaveText(
        "payment_method",
      );
      await page.keyboard.press("Escape");
      await expect(find).toHaveCount(0);
      await expect(codeText(page)).toBeFocused();
    });

    test("F6 reaches the editor, Escape leaves it and Tab goes on behind it", async ({ page }) => {
      await openSample(page, side);
      await showView(page, "Split");
      await page.getByRole("tab", { name: "Tables" }).focus();
      await page.keyboard.press("F6");
      await expect(codeText(page)).toBeFocused();
      await page.keyboard.press("Escape");
      await expect(codeRegion(page)).toBeFocused();
      await page.keyboard.press("Tab");
      await expect(page.locator("[data-editor-region=canvas] :focus")).toHaveCount(1);
      // The divider is part of the editor's region.
      await page.getByRole("separator", { name: "Resize the code editor" }).focus();
      await page.keyboard.press("F6");
      await expect(page.locator("[data-editor-region=canvas]")).toBeFocused();
    });

    test("CM-06.3 replace and Ctrl/Cmd+/ change the text", async ({ page }) => {
      await openSample(page, side);
      await showView(page, "Code");
      // The first line under the comment that shows the syntax.
      const firstLine = codeRegion(page)
        .locator(".cm-line", { hasText: /Enum (fulfillment|delivery)_status \{/ })
        .first();
      await clickLineEnd(page, "Enum fulfillment_status {");
      await page.keyboard.press("ControlOrMeta+/");
      await expect(firstLine).toHaveText("// Enum fulfillment_status {");
      await expect(firstLine.locator(".code-comment").first()).toBeVisible();
      await expect(firstLine.locator(".code-keyword")).toHaveCount(0);
      await expect(page.getByRole("dialog")).toHaveCount(0);
      await page.keyboard.press("ControlOrMeta+/");
      await expect(firstLine).toHaveText("Enum fulfillment_status {");

      await page.keyboard.press("ControlOrMeta+f");
      await codeRegion(page)
        .getByRole("textbox", { name: "Find" })
        .pressSequentially("fulfillment_status");
      await codeRegion(page)
        .getByRole("textbox", { name: "Replace" })
        .pressSequentially("delivery_status");
      await codeRegion(page).getByRole("button", { name: "replace all" }).click();
      await expect(firstLine).toHaveText("Enum delivery_status {");
    });
  });
}
