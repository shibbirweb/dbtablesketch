// The SQL formatter's page on the static build (TL-01).
import { expect, test } from "@playwright/test";

import { basePath } from "../../playwright.config";
import {
  linkMarker,
  linkSql,
  readBrowserStorageText,
  watchRequestTexts,
} from "./diagram-links-pages";
import { watchRequestedHosts } from "./import-github-pages";
import { toolCounts, toolDialect, toolProblem, toolText } from "./tools-pages";
import {
  copyButton,
  expectTurnedIntoDiagramText,
  formattedSql,
  showMoreOptions,
  sqlOutput,
  sqlToFormat,
  turnIntoDiagramButton,
} from "./tools-sql-formatter-pages";

for (const toolsPath of ["tools", "design-preview/tools"]) {
  test(`TL-01.1 /${toolsPath}/sql-formatter opens directly and formats what is entered`, async ({
    page,
  }) => {
    await page.goto(`${basePath}/${toolsPath}/sql-formatter`);
    await expect(page.getByRole("heading", { level: 1, name: "SQL formatter" })).toBeVisible();
    await expect(page).toHaveTitle("SQL formatter | DBTableSketch");
    await expect(toolDialect(page).getByRole("option")).toHaveText([
      "MySQL",
      "MariaDB",
      "PostgreSQL",
      "SQL Server",
      "SQLite",
    ]);
    await expect(copyButton(page)).toBeDisabled();
    await expect(turnIntoDiagramButton(page)).toBeDisabled();
    await toolText(page).fill(sqlToFormat);
    await expect(sqlOutput(page)).toHaveValue(formattedSql);
    await expect(sqlOutput(page)).not.toBeEditable();
    await expect(copyButton(page)).toBeEnabled();
  });

  test(`TL-01.6 /${toolsPath}/sql-formatter turns the output into a diagram's text, and Back returns`, async ({
    page,
  }) => {
    await page.goto(`${basePath}/${toolsPath}/sql-formatter`);
    await toolDialect(page).selectOption("PostgreSQL");
    await toolText(page).fill(linkSql);
    await expect(turnIntoDiagramButton(page)).toBeEnabled();
    await expectTurnedIntoDiagramText(page, "postgresql");
  });
}

test("TL-01.1 the SQL goes to no host and into no storage", async ({ page }) => {
  const requestTexts = watchRequestTexts(page);
  const requestedHosts = watchRequestedHosts(page);
  await page.goto(`${basePath}/tools/sql-formatter`);
  await toolText(page).fill(linkSql);
  await expect(sqlOutput(page)).toHaveValue(new RegExp(linkMarker));
  await turnIntoDiagramButton(page).click();
  await expect(toolCounts(page)).toContainText("2 tables");
  expect(page.url()).not.toContain(linkMarker);
  expect(await readBrowserStorageText(page)).not.toContain(linkMarker);
  expect(requestTexts.filter((text) => text.includes(linkMarker))).toEqual([]);
  expect([...requestedHosts]).toEqual([new URL(page.url()).host]);
});

test("TL-01.2 every option changes the output, and Reset options brings the defaults back", async ({
  page,
}) => {
  await page.goto(`${basePath}/tools/sql-formatter`);
  await toolText(page).fill(sqlToFormat);
  await expect(sqlOutput(page)).toHaveValue(formattedSql);
  await showMoreOptions(page);
  for (const [label, choice, expectedOutput] of [
    ["Indent", "Tabs", /\n\tcount\(Id\)\n/],
    ["Keyword case", "UPPER CASE", /^CREATE TABLE Marks/],
    ["Style", "Tabular (keywords in a column)", /\nselect {4}count\(Id\)\nfrom {6}Marks\n/],
    ["Data type case", "UPPER CASE", /\n {2}Id INT\n/],
    ["Function case", "UPPER CASE", /\n {2}COUNT\(Id\)\n/],
    ["Identifier case", "lower case", /^create table marks/],
    ["AND and OR", "Before the line break", /a = 1 and\n {2}b = 2;/],
    ["Semicolon", "On a line of its own", /b = 2\n;\n$/],
  ] as const) {
    await page.getByRole("combobox", { name: label }).selectOption(choice);
    await expect(sqlOutput(page), label).toHaveValue(expectedOutput);
    await page.getByRole("button", { name: "Reset options" }).click();
    await expect(sqlOutput(page), label).toHaveValue(formattedSql);
  }
  await page.getByLabel("Width", { exact: true }).fill("3");
  await expect(sqlOutput(page)).toHaveValue(/count\(\n {4}Id\n {2}\)/);
  await page.getByLabel("Blank lines between statements").fill("0");
  await expect(sqlOutput(page)).toHaveValue(/\);\nselect/);
  await page.getByLabel("Spaces around operators").uncheck();
  await expect(sqlOutput(page)).toHaveValue(/a=1\n {2}and b=2;/);
  await page.getByRole("button", { name: "Reset options" }).click();
  await expect(sqlOutput(page)).toHaveValue(formattedSql);
  await expect(page.getByLabel("Width", { exact: true })).toHaveValue("50");
});

test("TL-01.2 a number outside its range is brought into it when the field is left", async ({
  page,
}) => {
  await page.goto(`${basePath}/tools/sql-formatter`);
  const width = page.getByLabel("Width", { exact: true });
  for (const [entered, kept] of [
    ["5000", "1000"],
    ["9999", "1000"],
    ["-4", "0"],
    ["", "0"],
  ] as const) {
    await width.fill(entered);
    await width.blur();
    await expect(width).toHaveValue(kept);
  }
});

test("TL-01.2 the options and the database are there after a reload, the SQL is not", async ({
  page,
}) => {
  await page.goto(`${basePath}/tools/sql-formatter`);
  await toolDialect(page).selectOption("SQLite");
  await page.getByLabel("Keyword case").selectOption("UPPER CASE");
  await page.getByLabel("Width", { exact: true }).fill("80");
  await toolText(page).fill(sqlToFormat);
  await expect(sqlOutput(page)).toHaveValue(/^CREATE TABLE/);
  await page.reload();
  await expect(toolDialect(page)).toHaveValue("sqlite");
  await expect(page.getByLabel("Keyword case")).toHaveValue("upper");
  await expect(page.getByLabel("Width", { exact: true })).toHaveValue("80");
  await expect(toolText(page)).toHaveValue("");
});

test("TL-01.5 an unclosed string shows its place instead of an output", async ({ page }) => {
  await page.goto(`${basePath}/tools/sql-formatter`);
  await toolText(page).fill("select 1;\nselect 'one");
  await expect(toolProblem(page)).toHaveText("Line 2, column 8: This string is not closed");
  await expect(sqlOutput(page)).toHaveCount(0);
  await expect(copyButton(page)).toBeDisabled();
  await expect(turnIntoDiagramButton(page)).toBeDisabled();
  await page.getByRole("button", { name: "Go to line 2, column 8" }).click();
  await expect(toolText(page)).toBeFocused();
  const selectedText = await toolText(page).evaluate((element) => {
    const { value, selectionStart, selectionEnd } = element as HTMLTextAreaElement;
    return value.slice(selectionStart, selectionEnd);
  });
  expect(selectedText).toBe("'");
  await page.keyboard.press("End");
  await page.keyboard.type("';");
  await expect(toolProblem(page)).toHaveCount(0);
  await expect(sqlOutput(page)).toHaveValue(/'one';\n$/);
});

test("TL-01.6 Copy puts exactly the output on the clipboard and says so", async ({
  page,
  context,
}) => {
  await context.grantPermissions(["clipboard-read", "clipboard-write"]);
  await page.goto(`${basePath}/tools/sql-formatter`);
  await toolText(page).fill(sqlToFormat);
  await expect(sqlOutput(page)).toHaveValue(formattedSql);
  await copyButton(page).click();
  await expect(copyButton(page)).toHaveText("Copied");
  await expect(page.locator("[data-copy-status]")).toHaveText("Copied");
  expect(await page.evaluate(() => navigator.clipboard.readText())).toBe(formattedSql);
  await expect(copyButton(page)).toHaveText("Copy");
});

test("TL-01.6 without a clipboard the output is selected to copy by hand", async ({ page }) => {
  // As on a server reached without HTTPS.
  await page.addInitScript(() =>
    Object.defineProperty(navigator, "clipboard", { value: undefined, configurable: true }),
  );
  await page.goto(`${basePath}/tools/sql-formatter`);
  await toolText(page).fill(sqlToFormat);
  await expect(sqlOutput(page)).toHaveValue(formattedSql);
  await copyButton(page).click();
  await expect(page.locator("[data-copy-status]")).toContainText("copy it with your keyboard");
  await expect(sqlOutput(page)).toBeFocused();
  const selectedLength = await sqlOutput(page).evaluate((element) => {
    const { selectionStart, selectionEnd } = element as HTMLTextAreaElement;
    return selectionEnd - selectionStart;
  });
  expect(selectedLength).toBe(formattedSql.length);
});

test("TL-01.1 the texts are side by side, and one above the other 360 px wide", async ({
  page,
}) => {
  await page.goto(`${basePath}/tools/sql-formatter`);
  await showMoreOptions(page);
  await toolText(page).fill(`select '${"long ".repeat(100)}'`);
  await expect(sqlOutput(page)).toHaveValue(/long/);
  const boxes = async () => {
    const input = await toolText(page).boundingBox();
    const output = await sqlOutput(page).boundingBox();
    return { input: input!, output: output! };
  };
  await page.setViewportSize({ width: 1280, height: 800 });
  const wide = await boxes();
  expect(wide.output.x).toBeGreaterThanOrEqual(wide.input.x + wide.input.width);
  expect(Math.abs(wide.output.y - wide.input.y)).toBeLessThanOrEqual(1);

  await page.setViewportSize({ width: 360, height: 740 });
  const narrow = await boxes();
  expect(narrow.output.y).toBeGreaterThanOrEqual(narrow.input.y + narrow.input.height);
  const { contentWidth, screenWidth } = await page.evaluate(() => ({
    contentWidth: document.documentElement.scrollWidth,
    screenWidth: document.documentElement.clientWidth,
  }));
  expect(contentWidth).toBeLessThanOrEqual(screenWidth);
});
