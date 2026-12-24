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
import { setPlaygroundOpen } from "./playground-pages";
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

test("PG-06.2 IM-12.3 signed out, SQL becomes a diagram in the playground", async ({
  page,
  request,
}) => {
  await setUpThroughApi(request);
  const requestTexts = watchRequestTexts(page);

  // The way back from the tools leads to the playground's list.
  await page.goto("/draw");
  await page.getByRole("link", { name: "Tools", exact: true }).click();
  await expect(page.getByRole("link", { name: "Your diagrams" })).toHaveAttribute("href", "/draw");

  const playgroundAnswer = page.waitForResponse("**/api/playground");
  await page.getByRole("link", { name: "SQL to diagram" }).click();
  await playgroundAnswer;
  await toolText(page).fill(linkSql);
  await expect(toolCounts(page)).toContainText("2 tables");
  await expect(page.locator("[data-needs-signing-in]")).toHaveCount(0);
  await createDiagramButton(page).click();
  await expect(page).toHaveURL(/\/draw\/d\/[^/?#]+$/);
  await expectTablesInStatusBar(page, 2);
  await expect(page.getByTestId("saved-state")).toHaveText(/^saved .*in this browser$/);
  // Saved at once, as on the static build, so a reload opens it again.
  await page.reload();
  await expectTablesInStatusBar(page, 2);

  expect(requestTexts.filter((text) => text.includes(linkMarker))).toEqual([]);
  const serverAnswer = await request.get("/api/diagrams");
  expect(await serverAnswer.json()).toEqual([]);
});

test("IM-12.1 IM-12.2 IM-12.3 signed out with the playground closed, the page reads the text and keeps it while signing in", async ({
  page,
  request,
}) => {
  await setUpThroughApi(request);
  await setPlaygroundOpen(request, false);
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
