// Steps on the SQL formatter (TL-01), shared by the specs of the static and the server build.
import { expect, type Page } from "@playwright/test";

import { toolDialect, toolText } from "./tools-pages";

/** SQL that every option changes. */
export const sqlToFormat =
  "create table Marks (Id int);\nselect count(Id) from Marks where a=1 and b=2;";

export const formattedSql = [
  "create table Marks (",
  "  Id int",
  ");",
  "",
  "select",
  "  count(Id)",
  "from",
  "  Marks",
  "where",
  "  a = 1",
  "  and b = 2;",
  "",
].join("\n");

export const sqlOutput = (page: Page) => page.getByRole("textbox", { name: "Formatted SQL" });
export const copyButton = (page: Page) => page.getByRole("button", { name: /^(Copy|Copied)$/ });
export const turnIntoDiagramButton = (page: Page) =>
  page.getByRole("button", { name: "Turn this into a diagram" });
export const showMoreOptions = (page: Page) => page.getByText("More options").click();

/** Turn this into a diagram opens SQL to diagram with the output and the dialect, and Back returns. */
export async function expectTurnedIntoDiagramText(page: Page, dialect: string): Promise<void> {
  const enteredText = await toolText(page).inputValue();
  const output = await sqlOutput(page).inputValue();
  const formatterAddress = page.url();
  await turnIntoDiagramButton(page).click();
  await expect(page).toHaveURL(/\/tools\/sql-to-diagram$/);
  await expect(toolText(page)).toHaveValue(output);
  await expect(toolDialect(page)).toHaveValue(dialect);
  await page.goBack();
  await expect(page).toHaveURL(formatterAddress);
  await expect(toolText(page)).toHaveValue(enteredText);
  await expect(sqlOutput(page)).toHaveValue(output);
}
