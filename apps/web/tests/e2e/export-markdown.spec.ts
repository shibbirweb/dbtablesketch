// File > Export as Markdown for AI on the real editor (EX-10): the file the core writes, for the
// whole diagram and for the selected tables.
import { readFileSync } from "node:fs";

import { expect, test, type Page } from "@playwright/test";

import { clickHeader, openSample } from "./canvas-behavior-pages";

const exportDialog = (page: Page) => page.getByRole("dialog", { name: "Export" });

/** Opens the export dialog, picks Markdown for AI and, if asked, the selected tables. */
async function openMarkdownExport(page: Page, scopeName: "Whole diagram" | "Selected tables") {
  await page.keyboard.press("ControlOrMeta+e");
  const dialog = exportDialog(page);
  await dialog.getByText(scopeName, { exact: true }).click();
  await dialog.getByText("Markdown for AI", { exact: true }).click();
  return dialog;
}

/** Clicks Download and returns the file's name and text. */
async function downloadMarkdown(page: Page) {
  const downloadPromise = page.waitForEvent("download");
  await exportDialog(page).getByRole("button", { name: "Download" }).click();
  const download = await downloadPromise;
  return {
    fileName: download.suggestedFilename(),
    text: readFileSync(await download.path(), "utf8"),
  };
}

/** The table headings (`### name`) under `## Tables`, sorted. */
function tableHeadings(markdown: string): string[] {
  const tablesSection = markdown.split("\n## Tables\n")[1]?.split("\n## ")[0] ?? "";
  return [...tablesSection.matchAll(/^### (.+)$/gm)].map((match) => match[1]!).sort();
}

test.describe("Markdown for AI export", () => {
  test("EX-10.1 the sample downloads as <diagram>-for-ai.md with its tables", async ({ page }) => {
    await openSample(page, "real");
    await openMarkdownExport(page, "Whole diagram");

    const file = await downloadMarkdown(page);

    expect(file.fileName).toBe("online-shop-for-ai.md");
    expect(file.text).toMatch(/^# Online shop\n\nDatabase: PostgreSQL\n/);
    expect(file.text).toContain("\n## Tables\n");
  });

  test("EX-10.5 the selected tables' Markdown has their headings and no other", async ({
    page,
  }) => {
    await openSample(page, "real");
    await clickHeader(page, "products");
    await clickHeader(page, "reviews", ["Shift"]);
    await openMarkdownExport(page, "Selected tables");

    const file = await downloadMarkdown(page);

    expect(tableHeadings(file.text)).toEqual(["products", "reviews"]);
  });
});
