import { expect, type Page, test } from "@playwright/test";

import { openSample } from "./canvas-behavior-pages";

const tableColorNames = [
  "Blue",
  "Sky",
  "Cyan",
  "Teal",
  "Green",
  "Lime",
  "Amber",
  "Orange",
  "Rose",
  "Pink",
  "Violet",
  "Slate",
];

async function openDiagramSettings(page: Page) {
  await page
    .getByRole("navigation", { name: "Menu" })
    .getByRole("button", { name: "File" })
    .click();
  await page.getByRole("menuitem", { name: "Diagram settings" }).click();
  const dialog = page.getByRole("dialog", { name: "Diagram settings" });
  await expect(dialog).toBeVisible();
  return dialog;
}

test("DM-05.1 the design preview's Diagram settings shows every field", async ({ page }) => {
  await openSample(page, "preview");
  const title = page.getByTestId("editor-title");
  const sampleName = (await title.textContent())?.trim() ?? "";
  expect(sampleName).not.toBe("");

  const dialog = await openDiagramSettings(page);
  const name = dialog.getByRole("textbox", { name: "Name" });
  const description = dialog.getByRole("textbox", { name: "Description" });
  const lineNotation = dialog.getByRole("group", { name: "Line notation" });
  const tableColor = dialog.getByRole("group", { name: "Default table color" });
  const columnType = dialog.getByRole("combobox", { name: "Default column type" });
  const columnTypeParams = dialog.getByRole("textbox", { name: "Default column type params" });
  const commentsCollapsed = dialog.getByRole("switch", { name: "Table comments collapsed" });
  const apply = dialog.getByRole("button", { name: "Apply" });

  await expect(name).toHaveValue(sampleName);
  await expect(description).toHaveValue("");
  await expect(lineNotation.getByRole("radio")).toHaveCount(2);
  await expect(lineNotation.getByRole("radio", { name: "Crow's foot" })).toBeChecked();
  await expect(tableColor.getByRole("radio")).toHaveCount(13);
  await expect(tableColor.getByRole("radio", { name: "Auto" })).toBeChecked();
  for (const colorName of tableColorNames) {
    await expect(tableColor.getByRole("radio", { name: colorName, exact: true })).toHaveCount(1);
  }
  await expect(columnType).toHaveValue("bigint");
  await expect(columnTypeParams).toHaveCount(0);
  await expect(commentsCollapsed).not.toBeChecked();
  await expect(dialog.getByRole("checkbox", { name: "Autosave" })).toHaveCount(0);
  await expect(apply).toBeDisabled();

  // Every field changed, then one Apply.
  await name.fill("Shop orders");
  await description.fill("Orders and payments");
  await lineNotation.getByRole("radio", { name: "Labels (1, 0..*)" }).check();
  // The swatch is the radio's visible face, so the click lands on its label.
  await tableColor
    .locator("label", { has: page.getByRole("radio", { name: "Teal", exact: true }) })
    .click();
  await expect(tableColor.getByRole("radio", { name: "Teal", exact: true })).toBeChecked();
  await columnType.selectOption("varchar");
  await expect(columnTypeParams).toHaveValue("255");
  await columnTypeParams.fill("100");
  await commentsCollapsed.check();
  await expect(apply).toBeEnabled();
  await apply.click();
  await expect(dialog).toBeHidden();
  await expect(title).toHaveText("Shop orders");

  const changedDialog = await openDiagramSettings(page);
  await expect(changedDialog.getByRole("textbox", { name: "Name" })).toHaveValue("Shop orders");
  await expect(changedDialog.getByRole("textbox", { name: "Description" })).toHaveValue(
    "Orders and payments",
  );
  await expect(
    changedDialog.getByRole("group", { name: "Default table color" }).getByRole("radio", {
      name: "Teal",
      exact: true,
    }),
  ).toBeChecked();
  await expect(changedDialog.getByRole("combobox", { name: "Default column type" })).toHaveValue(
    "varchar",
  );
  await expect(
    changedDialog.getByRole("textbox", { name: "Default column type params" }),
  ).toHaveValue("100");
  await page.keyboard.press("Escape");
  await expect(changedDialog).toBeHidden();

  // One undo step restores every field.
  await page.keyboard.press("ControlOrMeta+z");
  await expect(title).toHaveText(sampleName);
  const restoredDialog = await openDiagramSettings(page);
  await expect(restoredDialog.getByRole("textbox", { name: "Name" })).toHaveValue(sampleName);
  await expect(restoredDialog.getByRole("textbox", { name: "Description" })).toHaveValue("");
  await expect(
    restoredDialog
      .getByRole("group", { name: "Line notation" })
      .getByRole("radio", { name: "Crow's foot" }),
  ).toBeChecked();
  await expect(
    restoredDialog
      .getByRole("group", { name: "Default table color" })
      .getByRole("radio", { name: "Auto" }),
  ).toBeChecked();
  await expect(restoredDialog.getByRole("combobox", { name: "Default column type" })).toHaveValue(
    "bigint",
  );
  await expect(
    restoredDialog.getByRole("switch", { name: "Table comments collapsed" }),
  ).not.toBeChecked();
});
