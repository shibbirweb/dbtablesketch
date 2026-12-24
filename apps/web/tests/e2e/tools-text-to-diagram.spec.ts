// The tools pages on the static build (IM-12): SQL and DBML become a diagram saved in this browser.
import { expect, test, type Page } from "@playwright/test";

import { basePath } from "../../playwright.config";
import {
  linkDbml,
  linkMarker,
  linkSql,
  readBrowserStorageText,
  watchRequestTexts,
} from "./diagram-links-pages";
import { expectTablesInStatusBar } from "./import-dialog-pages";
import { createDiagramButton, toolCounts, toolDialect, toolProblem, toolText } from "./tools-pages";

const editorAddress = new RegExp(`${basePath}/d/[^/?#]+$`);

const dialectButton = (page: Page, dialectName: string) =>
  page.getByRole("button", { name: `Dialect: ${dialectName}. Change the dialect` });

async function expectDescription(page: Page, description: RegExp) {
  await expect(page.locator('meta[name="description"]')).toHaveCount(1);
  await expect(page.locator('meta[name="description"]')).toHaveAttribute("content", description);
}

test("IM-12.4 the diagram list links to the tools, each with its own title and description", async ({
  page,
}) => {
  await page.goto(`${basePath}/`);
  await page.getByRole("link", { name: "Tools", exact: true }).click();
  await expect(page).toHaveURL(`${basePath}/tools`);
  await expect(page).toHaveTitle("Tools | DBTableSketch");
  await expectDescription(page, /SQL or DBML/);
  const tools = page.getByRole("list", { name: "Tools" }).getByRole("listitem");
  await expect(tools.nth(0)).toContainText("Paste CREATE TABLE statements");
  await expect(tools.nth(1)).toContainText("Paste a schema written in DBML");
  await expect(tools.nth(2)).toContainText("clean line breaks and indentation");

  await page.getByRole("link", { name: "SQL to diagram" }).click();
  await expect(page).toHaveTitle("SQL to diagram | DBTableSketch");
  await expectDescription(page, /^Paste SQL/);
  await page.getByRole("link", { name: "All tools" }).click();
  await page.getByRole("link", { name: "DBML to diagram" }).click();
  await expect(page).toHaveTitle("DBML to diagram | DBTableSketch");
  await expectDescription(page, /^Paste a DBML schema/);
  await page.getByRole("link", { name: "All tools" }).click();
  await page.getByRole("link", { name: "SQL formatter" }).click();
  await expect(page).toHaveTitle("SQL formatter | DBTableSketch");
  await expectDescription(page, /^Format SQL/);
});

for (const [pageName, title] of [
  ["sql-to-diagram", "SQL to diagram"],
  ["dbml-to-diagram", "DBML to diagram"],
] as const) {
  for (const toolsPath of ["tools", "design-preview/tools"]) {
    test(`IM-12.1 /${toolsPath}/${pageName} opens directly with its text area, databases and button`, async ({
      page,
    }) => {
      await page.goto(`${basePath}/${toolsPath}/${pageName}`);
      await expect(page.getByRole("heading", { level: 1, name: title })).toBeVisible();
      await expect(toolText(page)).toBeVisible();
      await expect(toolDialect(page).getByRole("option")).toHaveText([
        "Auto-detect",
        "MySQL",
        "MariaDB",
        "PostgreSQL",
        "SQL Server",
        "SQLite",
      ]);
      await expect(createDiagramButton(page)).toBeDisabled();
    });
  }
}

test("IM-12.1 the design preview reads the text but creates no diagram", async ({ page }) => {
  await page.goto(`${basePath}/design-preview/tools`);
  await page.getByRole("link", { name: "SQL to diagram" }).click();
  await toolText(page).fill(linkSql);
  await expect(toolCounts(page)).toContainText("2 tables");
  await createDiagramButton(page).click();
  await expect(page.getByText("no diagram is created")).toBeVisible();
  await expect(page).toHaveURL(`${basePath}/design-preview/tools/sql-to-diagram`);
});

test("IM-12.2 the page shows the counts and the skipped statements with their lines", async ({
  page,
}) => {
  await page.goto(`${basePath}/tools/sql-to-diagram`);
  await toolText(page).fill(`${linkSql}\nCREATE VIEW names AS SELECT id FROM posts;`);
  await expect(toolCounts(page)).toContainText("2 tables");
  await expect(toolCounts(page)).toContainText("1 relationship");
  await expect(page.locator("[data-tool-dialect]")).toHaveText("Read as PostgreSQL");
  await expect(page.locator("[data-import-log]")).toContainText("Line 3");
  await expect(page.locator("[data-import-log]")).toContainText("CREATE VIEW names");
  await expect(createDiagramButton(page)).toBeEnabled();
});

test("IM-12.2 text that cannot be read shows its line and column and creates nothing", async ({
  page,
}) => {
  await page.goto(`${basePath}/tools/dbml-to-diagram`);
  await toolText(page).fill("Table users {\n  id int [pk\n}");
  await expect(toolProblem(page)).toHaveText(/^Line \d+, column \d+: /);
  await expect(createDiagramButton(page)).toBeDisabled();
  await toolText(page).fill(linkDbml);
  await expect(toolProblem(page)).toHaveCount(0);
  await expect(createDiagramButton(page)).toBeEnabled();
});

test("IM-12.3 SQL becomes a diagram in the detected database, saved in this browser", async ({
  page,
}) => {
  const requestTexts = watchRequestTexts(page);
  await page.goto(`${basePath}/tools/sql-to-diagram`);
  await toolText(page).fill(linkSql);
  await expect(toolCounts(page)).toContainText("2 tables");
  expect(await readBrowserStorageText(page)).not.toContain(linkMarker);
  await createDiagramButton(page).click();
  await expect(page).toHaveURL(editorAddress);
  await expect(dialectButton(page, "PostgreSQL")).toBeVisible();
  await expectTablesInStatusBar(page, 2);
  await expect(page.getByTestId("saved-state")).toHaveText(/^saved/);
  // Saved at once, so a reload opens it again.
  await page.reload();
  await expectTablesInStatusBar(page, 2);
  expect(requestTexts.filter((text) => text.includes(linkMarker))).toEqual([]);
});

test("IM-12.3 DBML becomes a diagram in the chosen database", async ({ page }) => {
  await page.goto(`${basePath}/tools/dbml-to-diagram`);
  await toolDialect(page).selectOption("SQLite");
  await toolText(page).fill(linkDbml);
  await createDiagramButton(page).click();
  await expect(page).toHaveURL(editorAddress);
  await expect(dialectButton(page, "SQLite")).toBeVisible();
  await expectTablesInStatusBar(page, 2);
});

test("IM-12.1 the pages fit a screen 360 px wide", async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 740 });
  for (const path of ["", "tools", "tools/sql-to-diagram", "tools/dbml-to-diagram"]) {
    await page.goto(`${basePath}/${path}`);
    await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
    const { contentWidth, screenWidth } = await page.evaluate(() => ({
      contentWidth: document.documentElement.scrollWidth,
      screenWidth: document.documentElement.clientWidth,
    }));
    expect(contentWidth, `/${path}`).toBeLessThanOrEqual(screenWidth);
  }
});
