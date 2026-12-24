// The SQL formatter's page on the server build (TL-01), against the real binary: it works signed
// out, and the server never gets the SQL.
import { linkMarker, linkSql, watchRequestTexts } from "../e2e/diagram-links-pages";
import { toolDialect, toolProblem, toolText } from "../e2e/tools-pages";
import {
  copyButton,
  expectTurnedIntoDiagramText,
  sqlOutput,
} from "../e2e/tools-sql-formatter-pages";
import { setUpThroughApi } from "./account-steps";
import { expect, test } from "./server-fixture";

test("TL-01.1 TL-01.2 TL-01.5 TL-01.6 signed out, the page formats, copies, remembers its options and leads to a diagram", async ({
  page,
  context,
  playwright,
  server,
}) => {
  const adminRequest = await playwright.request.newContext({ baseURL: server.origin });
  await setUpThroughApi(adminRequest);
  await adminRequest.dispose();
  await context.grantPermissions(["clipboard-read", "clipboard-write"]);
  const requestTexts = watchRequestTexts(page);

  await page.goto("/tools");
  await page.getByRole("link", { name: "SQL formatter" }).click();
  await expect(page).toHaveURL(/\/tools\/sql-formatter$/);
  await toolDialect(page).selectOption("PostgreSQL");
  await page.getByLabel("Keyword case").selectOption("lower case");
  await page.reload();
  await expect(toolDialect(page)).toHaveValue("postgresql");
  await expect(page.getByLabel("Keyword case")).toHaveValue("lower");

  await toolText(page).fill("select 'one");
  await expect(toolProblem(page)).toHaveText("Line 1, column 8: This string is not closed");
  await toolText(page).fill(linkSql);
  await expect(sqlOutput(page)).toHaveValue(new RegExp(`^create table ${linkMarker}`));
  await copyButton(page).click();
  await expect(copyButton(page)).toHaveText("Copied");
  expect(await page.evaluate(() => navigator.clipboard.readText())).toBe(
    await sqlOutput(page).inputValue(),
  );
  await expectTurnedIntoDiagramText(page, "postgresql");
  expect(requestTexts.filter((text) => text.includes(linkMarker))).toEqual([]);
});
