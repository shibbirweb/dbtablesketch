// The tools pages on the server build (IM-12), against the real binary: open without signing in,
// and a new diagram is a draft that only Save creates on the server.
import type { Page } from "@playwright/test";

import {
  linkDbml,
  linkMarker,
  linkSql,
  readBrowserStorageText,
  watchRequestTexts,
} from "../e2e/diagram-links-pages";
import { expectTablesInStatusBar } from "../e2e/import-dialog-pages";
import {
  createDiagramButton,
  toolCounts,
  toolDialect,
  toolProblem,
  toolText,
} from "../e2e/tools-pages";
import { admin, setUpThroughApi } from "./account-steps";
import { expect, test } from "./server-fixture";

const editorAddress = /\/d\/[^/?#]+$/;

async function diagramsOnServer(page: Page): Promise<unknown[]> {
  const answer = await page.request.get("/api/diagrams");
  expect(answer.status()).toBe(200);
  return (await answer.json()) as unknown[];
}

test("IM-12.3 IM-12.4 signed in, the dashboard leads to the tools and SQL becomes a draft until saved", async ({
  page,
}) => {
  await setUpThroughApi(page.request);
  const requestTexts = watchRequestTexts(page);
  await page.goto("/");
  await page.getByRole("link", { name: "Tools", exact: true }).click();
  await page.getByRole("link", { name: "SQL to diagram" }).click();
  await toolText(page).fill(linkSql);
  await expect(toolCounts(page)).toContainText("2 tables");
  await expect(page.locator("[data-needs-signing-in]")).toHaveCount(0);
  await createDiagramButton(page).click();
  await expect(page).toHaveURL(editorAddress);
  await expectTablesInStatusBar(page, 2);
  expect(requestTexts.filter((text) => text.includes(linkMarker))).toEqual([]);
  expect(await diagramsOnServer(page)).toEqual([]);

  await page.keyboard.press("ControlOrMeta+s");
  await expect(page.getByTestId("saved-state")).toHaveText(/^saved /);
  expect(await diagramsOnServer(page)).toHaveLength(1);
});

test("IM-12.1 IM-12.2 IM-12.3 signed out, the page reads the text and keeps it while signing in", async ({
  page,
  playwright,
  server,
}) => {
  const adminRequest = await playwright.request.newContext({ baseURL: server.origin });
  await setUpThroughApi(adminRequest);
  await adminRequest.dispose();
  const requestTexts = watchRequestTexts(page);

  await page.goto("/tools");
  await expect(page.getByRole("heading", { level: 1, name: "Tools" })).toBeVisible();
  await page.goto("/tools/dbml-to-diagram");
  await expect(page.locator("[data-needs-signing-in]")).toBeVisible();
  await toolText(page).fill("Table users {\n  id int [pk\n}");
  await expect(toolProblem(page)).toHaveText(/^Line \d+, column \d+: /);
  await toolText(page).fill(linkDbml);
  await toolDialect(page).selectOption("PostgreSQL");
  await expect(toolCounts(page)).toContainText("2 tables");
  expect(await readBrowserStorageText(page)).not.toContain(linkMarker);
  await createDiagramButton(page).click();

  await expect(page).toHaveURL(/\/login\?next=/);
  await page.getByLabel("Email").fill(admin.email);
  await page.getByLabel("Password").fill(admin.password);
  await page.getByRole("button", { name: "Sign in" }).click();
  await expect(page).toHaveURL(/\/tools\/dbml-to-diagram$/);
  await expect(toolText(page)).toHaveValue(linkDbml);
  await expect(toolDialect(page)).toHaveValue("postgresql");
  expect(await readBrowserStorageText(page)).not.toContain(linkMarker);

  await createDiagramButton(page).click();
  await expect(page).toHaveURL(editorAddress);
  await expectTablesInStatusBar(page, 2);
  expect(requestTexts.filter((text) => text.includes(linkMarker))).toEqual([]);
});
