// Links that hold a schema on the server build (PG-04), against the real binary: a draft the
// server gets only with the first Save, and whose text no request holds before that.
import type { Page } from "@playwright/test";

import {
  linkChanges,
  linkDbml,
  linkHash,
  linkMarker,
  linkSql,
  readBrowserStorageText,
  watchRequestTexts,
} from "../e2e/diagram-links-pages";
import { codeRegion, showView, wholeCode } from "../e2e/code-mode-pages";
import { saveInBrowser } from "../e2e/diagram-files";
import { expectTablesInStatusBar } from "../e2e/import-dialog-pages";
import { admin, setUpThroughApi } from "./account-steps";
import { setPlaygroundOpen } from "./playground-pages";
import { expect, test } from "./server-fixture";

/** A server diagram's editor, not the playground's. */
const editorAddress = /^http:\/\/[^/]+\/d\/[^/?#]+$/;
const playgroundEditorAddress = /\/draw\/d\/[^/?#]+$/;

async function diagramsOnServer(page: Page): Promise<unknown[]> {
  const answer = await page.request.get("/api/diagrams");
  expect(answer.status()).toBe(200);
  return (await answer.json()) as unknown[];
}

async function expectLinkOpened(page: Page, address = editorAddress) {
  await expect(page).toHaveURL(address);
  await expectTablesInStatusBar(page, 2);
}

async function signInOnTheForm(page: Page) {
  await page.getByLabel("Email").fill(admin.email);
  await page.getByLabel("Password").fill(admin.password);
  await page.getByRole("button", { name: "Sign in" }).click();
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

for (const { linkName, addressEnd } of [
  { linkName: "SQL", addressEnd: `?driver=pgsql${linkHash("ddl", linkSql)}` },
  { linkName: "changes", addressEnd: `?driver=pgsql${linkHash("patch", linkChanges)}` },
]) {
  test(`PG-04.4 PG-04.6 signed out, a link with ${linkName} on / opens in the playground, unsaved until Save`, async ({
    page,
    request,
  }) => {
    await setUpThroughApi(request);
    const requestTexts = watchRequestTexts(page);
    await page.goto(`/${addressEnd}`);
    await expectLinkOpened(page, playgroundEditorAddress);
    await expect(
      page.getByRole("button", { name: "Dialect: PostgreSQL. Change the dialect" }),
    ).toBeVisible();
    await expect(page.getByTestId("saved-state")).toHaveText("not saved yet");
    expect(await readBrowserStorageText(page)).not.toContain(linkMarker);

    await saveInBrowser(page);
    expect(await readBrowserStorageText(page)).toContain(linkMarker);
    await page.reload();
    await expectLinkOpened(page, playgroundEditorAddress);
    expect(requestTexts.filter((text) => text.includes(linkMarker))).toEqual([]);
  });
}

test("PG-04.4 signed in, a link on /draw opens in the playground and not on the server", async ({
  page,
}) => {
  await setUpThroughApi(page.request);
  await page.goto(`/draw${linkHash("ddl", linkSql)}`);
  await expectLinkOpened(page, playgroundEditorAddress);
  await saveInBrowser(page);
  expect(await diagramsOnServer(page)).toEqual([]);
});

for (const path of ["/", "/draw"]) {
  test(`PG-04.4 PG-04.6 with the playground closed, a link on ${path} waits through signing in and no request holds its text`, async ({
    page,
    request,
  }) => {
    await setUpThroughApi(request);
    await setPlaygroundOpen(request, false);
    const requestTexts = watchRequestTexts(page);
    const playgroundAnswer = page.waitForResponse("**/api/playground");
    await page.goto(`${path}?driver=pgsql${linkHash("ddl", linkSql)}`);
    await playgroundAnswer;
    await expect(page).toHaveURL(/\/login\?/);
    await signInOnTheForm(page);
    await expectLinkOpened(page);
    expect(requestTexts.filter((text) => text.includes(linkMarker))).toEqual([]);
  });
}

test("CM-11.1 CM-11.3 a DBML link opens as the same code on the server, copies again, and no request holds its text", async ({
  page,
  context,
}) => {
  await context.grantPermissions(["clipboard-read", "clipboard-write"]);
  await setUpThroughApi(page.request);
  const requestTexts = watchRequestTexts(page);
  const code = `// Kept, 100% & more\n${linkDbml}`;
  await page.goto(`/?driver=pgsql${linkHash("dbml", code)}`);
  await expectLinkOpened(page);
  await showView(page, "Code");
  expect(await wholeCode(page)).toBe(code);

  await codeRegion(page).getByRole("button", { name: "More code actions" }).click();
  await page.getByRole("menuitem", { name: "Copy DBML link" }).click();
  await expect(page.getByText("DBML link copied")).toBeVisible();
  const link = await page.evaluate(() => navigator.clipboard.readText());
  expect(link).toBe(`${new URL(page.url()).origin}/?driver=pgsql${linkHash("dbml", code)}`);
  const opened = await context.newPage();
  await opened.goto(link);
  await expectLinkOpened(opened);
  await showView(opened, "Code");
  expect(await wholeCode(opened)).toBe(code);
  expect(requestTexts.filter((text) => text.includes(linkMarker))).toEqual([]);
  expect(await diagramsOnServer(page)).toEqual([]);
});
