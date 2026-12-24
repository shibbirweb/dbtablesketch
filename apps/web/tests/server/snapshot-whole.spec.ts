// A snapshot link from end to end on a server's playground, against the real binary (PG-07.3 to
// PG-07.5), as tests/e2e/snapshot-whole.spec.ts does on the static build; and what a DBML link that
// is too long offers on a server (CM-11.2).
import type { Page } from "@playwright/test";

import { playgroundDiagrams } from "../e2e/browser-diagrams";
import { codeRegion, pasteCode, putCursorBehind, showView } from "../e2e/code-mode-pages";
import { openBlogFromTheList, withoutFileSystemAccess } from "../e2e/diagram-files";
import { expectSharedView } from "../e2e/shared-view-pages";
import { snapshotDialog } from "../e2e/snapshot-link-pages";
import { createLinkButton, createSnapshotLink, openCopyButton } from "../e2e/snapshot-view-pages";
import { drawClinic, drawTable, expectOnlyTables } from "../e2e/snapshot-whole-steps";
import { setUpThroughApi } from "./account-steps";
import { openOnlineShopFromServer } from "./diagram-steps";
import { expect, test } from "./server-fixture";
import { openVisitorPage } from "./sharing-steps";

test.use({ viewport: { width: 1600, height: 1000 } });

test("PG-07.3 PG-07.4 PG-07.5 a diagram drawn on /draw is shared, and changes of it and of a copy leave the snapshot as it was", async ({
  page,
  request,
  server,
  browser,
}) => {
  await setUpThroughApi(request);
  await drawClinic(page, playgroundDiagrams.listAddress);
  const link = await createSnapshotLink(page);
  await page.keyboard.press("Escape");
  await expect(snapshotDialog(page)).toHaveCount(0);
  const readSnapshot = async () =>
    (await request.get(new URL(link).pathname.replace("/snapshot/", "/api/snapshots/"))).text();
  const snapshotText = await readSnapshot();
  expect(snapshotText).toContain("patients");
  await drawTable(page, "invoices");

  const visitor = await openVisitorPage(browser, server.origin);
  await visitor.goto(link);
  await expectSharedView(visitor, "Clinic");
  await expectOnlyTables(visitor, ["patients"]);
  await openCopyButton(visitor).click();
  await expect(visitor.getByTestId("editor-title")).toHaveText("Clinic");
  await expectOnlyTables(visitor, ["patients"]);
  await drawTable(visitor, "doctors");
  await expectOnlyTables(visitor, ["patients", "doctors"]);
  await expectOnlyTables(page, ["patients", "invoices"]);

  await visitor.goto(link);
  await expectSharedView(visitor, "Clinic");
  await expectOnlyTables(visitor, ["patients"]);
  expect(await readSnapshot()).toBe(snapshotText);
});

/** Makes the open diagram's code too long for a link, and asks for one. */
async function copyTooLongLink(page: Page): Promise<void> {
  await showView(page, "Split");
  await putCursorBehind(page, null);
  await pasteCode(page, `// ${"long ".repeat(13_000)}\n`);
  await codeRegion(page).getByRole("button", { name: "More code actions" }).click();
  await page.getByRole("menuitem", { name: "Copy DBML link" }).click();
  await expect(page.locator("[data-sonner-toast]")).toContainText(
    "This diagram is too large for a link.",
  );
}

const messageButtons = (page: Page) => page.locator("[data-sonner-toast] [data-button]");

test("CM-11.2 on /draw a code too large for a link offers Save to file and a snapshot link", async ({
  page,
  request,
}) => {
  await setUpThroughApi(request);
  await withoutFileSystemAccess(page);
  await openBlogFromTheList(page, playgroundDiagrams);
  await copyTooLongLink(page);
  await expect(messageButtons(page)).toHaveText(["Save to file", "Snapshot link"]);
  await messageButtons(page).getByText("Snapshot link").click();
  await expect(createLinkButton(page)).toBeVisible();
});

test("CM-11.2 PG-07.6 on /d/<id> a code too large for a link offers Save to file alone", async ({
  page,
}) => {
  await openOnlineShopFromServer(page);
  await copyTooLongLink(page);
  await expect(messageButtons(page)).toHaveText(["Save to file"]);
});
