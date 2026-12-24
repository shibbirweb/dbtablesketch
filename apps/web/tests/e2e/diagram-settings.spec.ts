// Diagram settings (DM-05): the design preview's dialog, and the real editor rendering the same
// view in static mode, where Apply writes every field as one undo step that a Save keeps, and the
// default table color and column type shape new tables and columns, and Table comments collapsed
// hides comments for everyone who opens the diagram.
import { expect, test, type Locator, type Page } from "@playwright/test";

import { openSample, sides } from "./canvas-behavior-pages";
import { tableNode } from "./canvas-diagrams";
import {
  addColumnTo,
  addTableWithShortcut,
  applyCommentsCollapsed,
  applySettings,
  applyWithEnter,
  chooseDefaultColumnType,
  chooseDefaultTableColor,
  expectBlankNameRefused,
  expectInvalidParamsRefused,
  lastColumnType,
  openBlogIn,
  openDiagramSettings,
  openSavedCommentedShop,
  pressHistoryKey,
  readShownSettings,
  rememberedCommentsShown,
  savedTableColors,
  showCommentsButton,
  tableColorNames,
  usersComment,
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
  codeRelationships: "Separate",
  autosave: null,
};

const changedSettings: ShownSettings = {
  name: "Shop orders",
  description: "Orders and payments",
  lineNotation: "Crow's foot",
  tableColor: "Teal",
  columnType: "varchar(100)",
  areCommentsCollapsed: true,
  codeRelationships: "In the column",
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

/** The 13 Default table color choices: Auto and the 12 colors of TB-04.1. */
async function expectTableColorChoices(dialog: Locator) {
  const tableColor = dialog.getByRole("group", { name: "Default table color" });
  await expect(tableColor.getByRole("radio")).toHaveCount(13);
  for (const colorName of ["Auto", ...tableColorNames]) {
    await expect(tableColor.getByRole("radio", { name: colorName, exact: true })).toHaveCount(1);
  }
}

const headerColor = (page: Page, tableName: string) =>
  tableNode(page, tableName).locator(".table-header");

test("DM-05.3 Default table color offers Auto and the 12 colors; the next new table takes the chosen one", async ({
  page,
}) => {
  await openBlogIn(page, "postgresql");
  const dialog = await openDiagramSettings(page);
  await expectTableColorChoices(dialog);
  await chooseDefaultTableColor(page, dialog, "Green");
  await applyWithEnter(dialog);

  // Green for every new table while it is the default.
  await addTableWithShortcut(page);
  await addTableWithShortcut(page);
  await expect(headerColor(page, "table_1")).toHaveCSS("border-top-color", "rgb(22, 163, 74)");
  await expect(headerColor(page, "table_2")).toHaveCSS("border-top-color", "rgb(22, 163, 74)");

  // Auto again: the next colors in turn after the last table's (TB-04.3), never grey.
  const autoDialog = await openDiagramSettings(page);
  await chooseDefaultTableColor(page, autoDialog, "Auto");
  await applyWithEnter(autoDialog);
  await addTableWithShortcut(page);
  await addTableWithShortcut(page);
  await expect(headerColor(page, "table_3")).toHaveCSS("border-top-color", "rgb(101, 163, 13)");
  await expect(headerColor(page, "table_4")).toHaveCSS("border-top-color", "rgb(217, 119, 6)");

  expect(await savedTableColors(page, ["table_1", "table_2", "table_3", "table_4"])).toEqual([
    "#16a34a",
    "#16a34a",
    "#65a30d",
    "#d97706",
  ]);
});

test("DM-05.3 the preview's dialog offers the same 13 color choices", async ({ page }) => {
  await openSample(page, "preview");
  await expectTableColorChoices(await openDiagramSettings(page));
});

test("DM-05.4 Default column type offers the dialect's types; a new column and a new table's id use it", async ({
  page,
}) => {
  await openBlogIn(page, "mysql");
  const dialog = await openDiagramSettings(page);
  const columnType = dialog.getByRole("combobox", { name: "Default column type" });
  for (const typeName of ["bigint", "varchar", "decimal"]) {
    await expect(columnType.locator(`option[value="${typeName}"]`)).toHaveCount(1);
  }
  await chooseDefaultColumnType(dialog, "varchar", "100");
  await applyWithEnter(dialog);

  await addColumnTo(page, "users");
  await expect(lastColumnType(page, "users")).toHaveText("varchar(100)");
  await addTableWithShortcut(page);
  const idRow = tableNode(page, "table_1").locator("[data-column-row]");
  await expect(idRow).toHaveCount(1);
  await expect(idRow.first()).toContainText("id");
  await expect(idRow.first().getByTestId("column-type")).toHaveText("varchar(100)");

  // Precision and scale, shown as the canvas writes a type.
  const decimalDialog = await openDiagramSettings(page);
  await chooseDefaultColumnType(decimalDialog, "decimal", "10, 2");
  await applyWithEnter(decimalDialog);
  await addColumnTo(page, "users");
  await expect(lastColumnType(page, "users")).toHaveText("decimal(10, 2)");
});

for (const side of sides) {
  test(`DM-05.4 params the type does not allow keep Apply disabled with a message (${side})`, async ({
    page,
  }) => {
    await openSample(page, side);
    await expectInvalidParamsRefused(await openDiagramSettings(page));
  });
}

test("DM-05.5 comments collapsed hides comments at once and on every opening, whatever the remembered choice", async ({
  page,
}) => {
  await openSavedCommentedShop(page, { areCommentsCollapsed: false });
  // Autosave off (PG-17.2), so the diagram is saved only by Save.
  await fileMenuButton(page).click();
  await page.getByRole("menuitemcheckbox", { name: "Autosave" }).click();
  await page.keyboard.press("Escape");

  // The person shows comments: their remembered choice is on.
  await showCommentsButton(page).click();
  await expect(usersComment(page)).toBeVisible();
  await expect(showCommentsButton(page)).toHaveAttribute("aria-pressed", "true");
  expect(await rememberedCommentsShown(page)).toBe(true);

  // Collapsed on: comments hide at once, and the remembered choice stays on.
  await applyCommentsCollapsed(await openDiagramSettings(page), true);
  await expect(usersComment(page)).toHaveCount(0);
  await expect(showCommentsButton(page)).toHaveAttribute("aria-pressed", "false");
  expect(await rememberedCommentsShown(page)).toBe(true);

  // Saved and opened again: still hidden, although the remembered choice is on.
  await saveStatus(page).click();
  await expect(saveStatus(page)).toHaveText("saved now · in this browser");
  await page.reload();
  await expect(page.getByTestId("editor-title")).toHaveText("Online shop");
  await expect(page.locator("[data-table-node]").first()).toBeVisible();
  await expect(usersComment(page)).toHaveCount(0);
  await expect(showCommentsButton(page)).toHaveAttribute("aria-pressed", "false");
  expect(await rememberedCommentsShown(page)).toBe(true);
});

test("DM-05.5 collapsed off keeps the remembered choice", async ({ page }) => {
  // The person's remembered choice is to show comments.
  await page.addInitScript(() =>
    localStorage.setItem("dbtablesketch.editor-layout", JSON.stringify({ areCommentsShown: true })),
  );
  await openSavedCommentedShop(page, { areCommentsCollapsed: true });
  await expect(usersComment(page)).toHaveCount(0);
  await expect(showCommentsButton(page)).toHaveAttribute("aria-pressed", "false");

  // Collapsed off: the remembered choice is back at once.
  await applyCommentsCollapsed(await openDiagramSettings(page), false);
  await expect(usersComment(page)).toBeVisible();
  await expect(showCommentsButton(page)).toHaveAttribute("aria-pressed", "true");

  // Undo and redo follow at once too.
  await pressHistoryKey(page, "ControlOrMeta+z");
  await expect(usersComment(page)).toHaveCount(0);
  await pressHistoryKey(page, "ControlOrMeta+Shift+z");
  await expect(usersComment(page)).toBeVisible();
});
