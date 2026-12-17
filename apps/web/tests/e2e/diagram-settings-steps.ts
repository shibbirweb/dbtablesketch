// Shared steps for the Diagram settings tests (DM-05) on the design preview, the real editor in
// static mode and the server build: open the dialog, read what every field shows, and change
// every field the same way.
import { expect, type Locator, type Page } from "@playwright/test";

export const tableColorNames = [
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

/** File > Diagram settings; resolves with the open dialog. */
export async function openDiagramSettings(page: Page): Promise<Locator> {
  await page
    .getByRole("navigation", { name: "Menu" })
    .getByRole("button", { name: "File" })
    .click();
  await page.getByRole("menuitem", { name: "Diagram settings" }).click();
  const dialog = page.getByRole("dialog", { name: "Diagram settings" });
  await expect(dialog).toBeVisible();
  return dialog;
}

/** Undoes or redoes the last change with the keyboard, from outside any field. */
export async function pressHistoryKey(
  page: Page,
  key: "ControlOrMeta+z" | "ControlOrMeta+Shift+z",
): Promise<void> {
  await page.evaluate(() => (document.activeElement as HTMLElement | null)?.blur());
  await page.keyboard.press(key);
}

/** What the dialog shows; `autosave` is null where the dialog has no autosave (static mode). */
export type ShownSettings = {
  name: string;
  description: string;
  lineNotation: "Labels" | "Crow's foot";
  tableColor: string;
  columnType: string;
  areCommentsCollapsed: boolean;
  autosave: string | null;
};

/** Reads every field of the open dialog. */
export async function readShownSettings(dialog: Locator): Promise<ShownSettings> {
  const lineNotation = dialog.getByRole("group", { name: "Line notation" });
  const tableColor = dialog.getByRole("group", { name: "Default table color" });
  const columnTypeParams = dialog.getByRole("textbox", { name: "Default column type params" });
  const autosave = dialog.getByRole("checkbox", { name: "Autosave" });

  let checkedColor = "";
  for (const colorName of ["Auto", ...tableColorNames]) {
    if (await tableColor.getByRole("radio", { name: colorName, exact: true }).isChecked()) {
      checkedColor = colorName;
    }
  }
  const typeName = await dialog.getByRole("combobox", { name: "Default column type" }).inputValue();
  const params = (await columnTypeParams.count()) > 0 ? await columnTypeParams.inputValue() : "";

  let shownAutosave: string | null = null;
  if ((await autosave.count()) > 0) {
    shownAutosave = "off";
    if (await autosave.isChecked()) {
      const interval = dialog
        .getByRole("radiogroup", { name: "Save at least every" })
        .getByRole("radio", { checked: true });
      shownAutosave = (await interval.locator("..").textContent())?.trim() ?? "";
    }
  }

  return {
    name: await dialog.getByRole("textbox", { name: "Name" }).inputValue(),
    description: await dialog.getByRole("textbox", { name: "Description" }).inputValue(),
    lineNotation: (await lineNotation.getByRole("radio", { name: "Crow's foot" }).isChecked())
      ? "Crow's foot"
      : "Labels",
    tableColor: checkedColor,
    columnType: params === "" ? typeName : `${typeName}(${params})`,
    areCommentsCollapsed: await dialog
      .getByRole("switch", { name: "Table comments collapsed" })
      .isChecked(),
    autosave: shownAutosave,
  };
}

/** Changes every field of the open dialog to the given values and applies them. */
export async function applySettings(
  page: Page,
  dialog: Locator,
  settings: ShownSettings,
): Promise<void> {
  await dialog.getByRole("textbox", { name: "Name" }).fill(settings.name);
  await dialog.getByRole("textbox", { name: "Description" }).fill(settings.description);
  await dialog
    .getByRole("group", { name: "Line notation" })
    .getByRole("radio", { name: settings.lineNotation === "Labels" ? /^Labels/ : "Crow's foot" })
    .check();
  // The swatch is the radio's visible face, so the click lands on its label.
  const tableColor = dialog.getByRole("group", { name: "Default table color" });
  await tableColor
    .locator("label", {
      has: page.getByRole("radio", { name: settings.tableColor, exact: true }),
    })
    .click();
  await expect(
    tableColor.getByRole("radio", { name: settings.tableColor, exact: true }),
  ).toBeChecked();
  const [, typeName = "", params = ""] = /^([^(]*)(?:\((.*)\))?$/.exec(settings.columnType) ?? [];
  await dialog.getByRole("combobox", { name: "Default column type" }).selectOption(typeName);
  const columnTypeParams = dialog.getByRole("textbox", { name: "Default column type params" });
  if (params !== "" || (await columnTypeParams.count()) > 0) {
    await columnTypeParams.fill(params);
  }
  await dialog
    .getByRole("switch", { name: "Table comments collapsed" })
    .setChecked(settings.areCommentsCollapsed);
  if (settings.autosave !== null) {
    const autosave = dialog.getByRole("checkbox", { name: "Autosave" });
    await autosave.setChecked(settings.autosave !== "off");
    if (settings.autosave !== "off") {
      await dialog
        .getByRole("radiogroup", { name: "Save at least every" })
        .getByRole("radio", { name: settings.autosave })
        .check();
    }
  }
  const apply = dialog.getByRole("button", { name: "Apply" });
  await expect(apply).toBeEnabled();
  await apply.click();
  await expect(dialog).toBeHidden();
}

/** DM-08.3: a name of spaces keeps Apply disabled and the field says why. */
export async function expectBlankNameRefused(dialog: Locator): Promise<void> {
  const name = dialog.getByRole("textbox", { name: "Name" });
  const apply = dialog.getByRole("button", { name: "Apply" });
  await name.fill("   ");
  await expect(dialog.getByText("A diagram needs a name.", { exact: true })).toBeVisible();
  await expect(name).toHaveAttribute("aria-invalid", "true");
  await expect(name).toHaveAccessibleDescription(/A diagram needs a name\./);
  await expect(apply).toBeDisabled();
  await dialog.getByRole("textbox", { name: "Description" }).fill("Still no name");
  await expect(apply).toBeDisabled();
  await name.fill("Named again");
  await expect(dialog.getByText("A diagram needs a name.", { exact: true })).toHaveCount(0);
  await expect(name).not.toHaveAttribute("aria-invalid", "true");
  await expect(apply).toBeEnabled();
}
