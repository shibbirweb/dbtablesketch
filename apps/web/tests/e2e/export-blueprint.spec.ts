// File > Export as Laravel Blueprint on the real editor (EX-04): the draft.yaml the core writes, for
// the whole diagram and for one group.
import { readFileSync } from "node:fs";

import { expect, test, type Page } from "@playwright/test";

import { openSample } from "./canvas-behavior-pages";

const exportDialog = (page: Page) => page.getByRole("dialog", { name: "Export" });

/** Opens the export dialog and picks Laravel Blueprint and the scope. */
async function openBlueprintExport(page: Page, scopeName: "Whole diagram" | "A group") {
  await page.keyboard.press("ControlOrMeta+e");
  const dialog = exportDialog(page);
  await dialog.getByText(scopeName, { exact: true }).click();
  await dialog.getByText("Laravel Blueprint", { exact: true }).click();
  return dialog;
}

/** Clicks Download and returns the file's name and text. */
async function downloadDraft(page: Page) {
  const downloadPromise = page.waitForEvent("download");
  await exportDialog(page).getByRole("button", { name: "Download" }).click();
  const download = await downloadPromise;
  return {
    fileName: download.suggestedFilename(),
    text: readFileSync(await download.path(), "utf8"),
  };
}

/** The model names under `models:`, sorted. */
function modelNames(draft: string): string[] {
  const modelsSection = draft.split("\nmodels:\n")[1] ?? "";
  return [...modelsSection.matchAll(/^ {2}(\w+):$/gm)].map((match) => match[1]!).sort();
}

test.describe("Laravel Blueprint export", () => {
  test("EX-04.1 the sample downloads as draft.yaml with its models", async ({ page }) => {
    await openSample(page, "real");
    await openBlueprintExport(page, "Whole diagram");

    const file = await downloadDraft(page);

    expect(file.fileName).toBe("draft.yaml");
    expect(modelNames(file.text)).toContain("User");
    expect(modelNames(file.text)).toContain("OrderItem");
  });

  test("EX-04.6 one group's draft has its models and no other", async ({ page }) => {
    await openSample(page, "real");
    const dialog = await openBlueprintExport(page, "A group");
    await dialog.getByRole("combobox", { name: "Group to export" }).selectOption("sales");

    const file = await downloadDraft(page);

    expect(modelNames(file.text)).toEqual(["Order", "OrderItem"]);
    // The key to `users`, which is outside the group, stays as a plain column.
    expect(file.text).toMatch(/^ {4}user_id: uuid$/m);
    expect(file.text).not.toContain("foreign:users");
  });
});
