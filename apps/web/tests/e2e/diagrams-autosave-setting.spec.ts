// Static mode keeps autosave out of Diagram settings (DM-05.6): there autosave is the File menu's
// switch (PG-17.2), and only the server build shows it as a setting of the diagram
// (tests/server/diagrams-save-status.spec.ts).
import { expect, test } from "@playwright/test";

import { chooseMenuItem, openDiagramFile } from "./canvas-diagrams";
import { blogFileText } from "./diagram-files";

test("DM-05.6 static mode's Diagram settings has no Autosave, which stays in the File menu", async ({
  page,
}) => {
  await openDiagramFile(page, { id: JSON.parse(blogFileText).id, text: blogFileText }, "blog");
  await chooseMenuItem(page, "File", "Diagram settings");
  const dialog = page.getByRole("dialog", { name: "Diagram settings" });
  await expect(dialog.getByRole("textbox", { name: "Name" })).toBeVisible();
  await expect(dialog.getByRole("checkbox", { name: "Autosave" })).toHaveCount(0);
  await expect(dialog.getByRole("radiogroup", { name: "Save at least every" })).toHaveCount(0);
  await dialog.getByRole("button", { name: "Cancel" }).click();
  await expect(dialog).toBeHidden();

  await page
    .getByRole("navigation", { name: "Menu" })
    .getByRole("button", { name: "File" })
    .click();
  await expect(page.getByRole("menuitemcheckbox", { name: "Autosave" })).toBeVisible();
});
