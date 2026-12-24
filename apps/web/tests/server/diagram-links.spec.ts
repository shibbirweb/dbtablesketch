// Links that hold a schema on the server build (PG-04), against the real binary: a draft the
// server gets only with the first Save, and whose text no request holds before that.
import type { Page } from "@playwright/test";

import {
  linkChanges,
  linkHash,
  linkMarker,
  linkSql,
  readBrowserStorageText,
  watchRequestTexts,
} from "../e2e/diagram-links-pages";
import { expectTablesInStatusBar } from "../e2e/import-dialog-pages";
import { admin, setUpThroughApi } from "./account-steps";
import { expect, test } from "./server-fixture";

const editorAddress = /\/d\/[^/?#]+$/;

async function diagramsOnServer(page: Page): Promise<unknown[]> {
  const answer = await page.request.get("/api/diagrams");
  expect(answer.status()).toBe(200);
  return (await answer.json()) as unknown[];
}

async function expectLinkOpened(page: Page) {
  await expect(page).toHaveURL(editorAddress);
  await expectTablesInStatusBar(page, 2);
}

test("PG-04.4 PG-04.6 signed in, a link opens a draft that only Save creates on the server", async ({
  page,
}) => {
  await setUpThroughApi(page.request);
  const requestTexts = watchRequestTexts(page);
  await page.goto(`/${linkHash("ddl", linkSql)}`);
  await expectLinkOpened(page);
  expect(requestTexts.filter((text) => text.includes(linkMarker))).toEqual([]);
  expect(await readBrowserStorageText(page)).not.toContain(linkMarker);
  expect(await diagramsOnServer(page)).toEqual([]);

  await page.keyboard.press("ControlOrMeta+s");
  await expect(page.getByTestId("saved-state")).toHaveText(/^saved /);
  expect(await diagramsOnServer(page)).toHaveLength(1);
});

test("PG-04.3 PG-04.4 signed in, a link with changes opens a draft that only Save creates on the server", async ({
  page,
}) => {
  await setUpThroughApi(page.request);
  const requestTexts = watchRequestTexts(page);
  await page.goto(`/${linkHash("patch", linkChanges)}`);
  await expectLinkOpened(page);
  expect(requestTexts.filter((text) => text.includes(linkMarker))).toEqual([]);
  expect(await diagramsOnServer(page)).toEqual([]);

  await page.keyboard.press("ControlOrMeta+s");
  await expect(page.getByTestId("saved-state")).toHaveText(/^saved /);
  expect(await diagramsOnServer(page)).toHaveLength(1);
});

test("PG-04.5 on the server a reload after a link opens no second diagram", async ({ page }) => {
  await setUpThroughApi(page.request);
  await page.goto(`/${linkHash("ddl", linkSql)}`);
  await expectLinkOpened(page);
  await page.reload();
  await expect(page.getByText("This diagram is not on this server")).toBeVisible();
  await page.goto("/");
  await expect(page.getByRole("heading", { name: "Your diagrams", level: 1 })).toBeVisible();
  await expect(page).toHaveURL(/\/$/);
  expect(await diagramsOnServer(page)).toEqual([]);
});

test("PG-04.6 signed out, the link waits through signing in and no request holds its text", async ({
  page,
  playwright,
  server,
}) => {
  const adminRequest = await playwright.request.newContext({ baseURL: server.origin });
  await setUpThroughApi(adminRequest);
  await adminRequest.dispose();
  const requestTexts = watchRequestTexts(page);
  await page.goto(`/?driver=pgsql${linkHash("ddl", linkSql)}`);
  await expect(page).toHaveURL(/\/login\?/);
  await page.getByLabel("Email").fill(admin.email);
  await page.getByLabel("Password").fill(admin.password);
  await page.getByRole("button", { name: "Sign in" }).click();
  await expectLinkOpened(page);
  expect(requestTexts.filter((text) => text.includes(linkMarker))).toEqual([]);
});
