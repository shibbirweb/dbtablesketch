// Diagram settings (DM-05): the design preview's dialog, and the real editor rendering the same
// view in static mode, where Apply writes every field as one undo step that a Save keeps.
import { expect, test } from "@playwright/test";

import { openSample, sides } from "./canvas-behavior-pages";
import {
  applySettings,
  expectBlankNameRefused,
  openDiagramSettings,
  pressHistoryKey,
  readShownSettings,
  tableColorNames,
  type ShownSettings,
} from "./diagram-settings-steps";
import { fileMenuButton, openSavedShopEditor, saveStatus } from "./saving-editor-pages";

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

/** The real editor's saved diagram (the blog's document, named Online shop) as the dialog shows it. */
const savedShopSettings: ShownSettings = {
  name: "Online shop",
  description: "",
  lineNotation: "Labels",
  tableColor: "Auto",
  columnType: "bigint",
  areCommentsCollapsed: false,
  autosave: null,
};

const changedSettings: ShownSettings = {
  name: "Shop orders",
  description: "Orders and payments",
  lineNotation: "Crow's foot",
  tableColor: "Teal",
  columnType: "varchar(100)",
  areCommentsCollapsed: true,
  autosave: null,
};

test("DM-05.1 the real editor's dialog shows the same fields as the preview", async ({ page }) => {
  await openSavedShopEditor(page, "real");
  const dialog = await openDiagramSettings(page);

  await expect(dialog.getByRole("textbox", { name: "Name" })).toHaveValue("Online shop");
  await expect(dialog.getByRole("textbox", { name: "Description" })).toHaveCount(1);
  await expect(dialog.getByRole("group", { name: "Line notation" }).getByRole("radio")).toHaveCount(
    2,
  );
  const tableColor = dialog.getByRole("group", { name: "Default table color" });
  await expect(tableColor.getByRole("radio")).toHaveCount(13);
  for (const colorName of ["Auto", ...tableColorNames]) {
    await expect(tableColor.getByRole("radio", { name: colorName, exact: true })).toHaveCount(1);
  }
  await expect(dialog.getByRole("combobox", { name: "Default column type" })).toHaveCount(1);
  await expect(dialog.getByRole("switch", { name: "Table comments collapsed" })).toHaveCount(1);
  // Static mode keeps autosave in the File menu (PG-17.2), not in the dialog.
  await expect(dialog.getByRole("checkbox", { name: "Autosave" })).toHaveCount(0);
  await expect(dialog.getByRole("button", { name: "Apply" })).toBeDisabled();
  expect(await readShownSettings(dialog)).toEqual(savedShopSettings);
});

test("DM-05.2 Apply writes every field as one undo step, unsaved until saved, and back after a reload", async ({
  page,
}) => {
  await openSavedShopEditor(page, "real");
  const title = page.getByTestId("editor-title");
  // Autosave off (PG-17.2), so the unsaved state stays until Save.
  await fileMenuButton(page).click();
  await page.getByRole("menuitemcheckbox", { name: "Autosave" }).click();
  await page.keyboard.press("Escape");

  await applySettings(page, await openDiagramSettings(page), changedSettings);
  await expect(title).toHaveText("Shop orders");
  await expect(saveStatus(page)).toHaveText("unsaved changes · in this browser");
  const appliedDialog = await openDiagramSettings(page);
  expect(await readShownSettings(appliedDialog)).toEqual(changedSettings);
  await page.keyboard.press("Escape");
  await expect(appliedDialog).toBeHidden();

  // One undo restores every field.
  await pressHistoryKey(page, "ControlOrMeta+z");
  await expect(title).toHaveText("Online shop");
  const undoneDialog = await openDiagramSettings(page);
  expect(await readShownSettings(undoneDialog)).toEqual(savedShopSettings);
  await page.keyboard.press("Escape");
  await expect(undoneDialog).toBeHidden();

  // Redo, Save, reload: the dialog shows the new values.
  await pressHistoryKey(page, "ControlOrMeta+Shift+z");
  await expect(title).toHaveText("Shop orders");
  await saveStatus(page).click();
  await expect(saveStatus(page)).toHaveText("saved now · in this browser");
  await page.reload();
  await expect(title).toHaveText("Shop orders");
  await expect(page.locator("[data-table-node]").first()).toBeVisible();
  expect(await readShownSettings(await openDiagramSettings(page))).toEqual(changedSettings);
});

for (const side of sides) {
  test(`DM-08.3 a blank name keeps Apply disabled with a message (${side})`, async ({ page }) => {
    await openSample(page, side);
    await expectBlankNameRefused(await openDiagramSettings(page));
  });
}
