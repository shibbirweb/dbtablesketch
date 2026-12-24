// Snapshot links of the playground on the server build, against the real binary (PG-07.3 to PG-07.6,
// PG-05.3, PG-02.3, PG-01.5). `request` is the admin's, `page` draws at /draw signed out, and
// visitors come in browsers of their own.
import { join } from "node:path";
import { DatabaseSync } from "node:sqlite";

import type { APIRequestContext, Page } from "@playwright/test";

import { playgroundDiagrams } from "../e2e/browser-diagrams";
import {
  blogFileText,
  openBlogFromTheList,
  renameDiagram,
  withoutFileSystemAccess,
} from "../e2e/diagram-files";
import { expectTablesInStatusBar } from "../e2e/import-dialog-pages";
import {
  allowClipboard,
  clipboardText,
  expectNoAxeViolations,
  shareButton,
  toastText,
} from "../e2e/manage-access-pages";
import {
  expectFitsAPhone,
  expectNoAxeViolationsInBothThemes,
  expectSharedShopIsReadOnly,
  expectSharedView,
  expectTablePanelWithoutInputs,
  sharedMessage,
} from "../e2e/shared-view-pages";
import { copyButton, openSnapshotDialog, snapshotDialog } from "../e2e/snapshot-link-pages";
import {
  createLinkButton,
  createSnapshotLink,
  expectSnapshotBar,
  openCopyButton,
} from "../e2e/snapshot-view-pages";
import { admin, openInstanceSettings, setUpThroughApi, signInPage } from "./account-steps";
import { onlineShopText, openOnlineShopFromServer } from "./diagram-steps";
import { setPlaygroundOpen, setPlaygroundTableCap } from "./playground-pages";
import { expect, test } from "./server-fixture";
import { openVisitorPage, recordApiRequests } from "./sharing-steps";

test.use({ viewport: { width: 1600, height: 1000 } });

const snapshotIdPattern = /^[\w-]{22}$/;
const unknownId = "AAAAAAAAAAAAAAAAAAAAAA";
const draftAddress = /^http:\/\/[^/]+\/d\/[^/?#]+$/;
const playgroundEditorAddress = /\/draw\/d\/[^/?#]+$/;

const capMessage = (page: Page) =>
  page.getByText(
    "This instance allows 1 table per diagram in the playground. Save it to an account to add more.",
    { exact: true },
  );

async function openBlog(page: Page): Promise<void> {
  await withoutFileSystemAccess(page);
  await openBlogFromTheList(page, playgroundDiagrams);
}

/** Makes a snapshot through the API, without a session's rights; answers its id. */
async function storeSnapshot(request: APIRequestContext, document: string): Promise<string> {
  const answer = await request.post("/api/snapshots", {
    data: document,
    headers: { "Content-Type": "application/json" },
  });
  expect(answer.status()).toBe(201);
  const { snapshot_id: snapshotId } = (await answer.json()) as { snapshot_id: string };
  expect(snapshotId).toMatch(snapshotIdPattern);
  return snapshotId;
}

const snapshotIdOf = (link: string) => new URL(link).pathname.replace("/snapshot/", "");

test("PG-07.3 PG-07.4 Create snapshot link on /draw copies a link to a copy that never changes", async ({
  page,
  request,
  server,
  browser,
}) => {
  await setUpThroughApi(request);
  await allowClipboard(page);
  await openBlog(page);
  await renameDiagram(page, "Shared blog");
  const sent = recordApiRequests(page);

  // Nothing is sent before it is asked for.
  await openSnapshotDialog(page);
  await expect(createLinkButton(page)).toBeVisible();
  await expect(copyButton(page)).toHaveCount(0);
  await expectNoAxeViolations(page, "Snapshot link before one is made");
  await page.keyboard.press("Escape");
  await expect(snapshotDialog(page)).toHaveCount(0);
  await expect(shareButton(page)).toBeFocused();
  expect(sent.filter((path) => path.includes("snapshots"))).toEqual([]);

  const link = await createSnapshotLink(page);
  expect(link.startsWith(`${server.origin}/snapshot/`)).toBe(true);
  expect(snapshotIdOf(link)).toMatch(snapshotIdPattern);
  await expectNoAxeViolations(page, "Snapshot link with a link");
  await copyButton(page).click();
  await expect(toastText(page, "Snapshot link copied")).toBeVisible();
  expect(await clipboardText(page)).toBe(link);
  await page.keyboard.press("Escape");
  await expect(snapshotDialog(page)).toHaveCount(0);

  const readDocument = async (snapshotLink: string) => {
    const answer = await request.get(`/api/snapshots/${snapshotIdOf(snapshotLink)}`);
    return ((await answer.json()) as { document: { name: string; schema: unknown } }).document;
  };
  const shared = await readDocument(link);
  expect(shared.name).toBe("Shared blog");
  expect(shared.schema).toEqual((JSON.parse(blogFileText) as { schema: unknown }).schema);

  await renameDiagram(page, "Later name");
  const laterLink = await createSnapshotLink(page);
  expect(laterLink).not.toBe(link);
  expect((await readDocument(laterLink)).name).toBe("Later name");
  expect(await readDocument(link)).toEqual(shared);

  const visitor = await openVisitorPage(browser, server.origin);
  await visitor.goto(link);
  await expectSharedView(visitor, "Shared blog");
});

test("PG-07.3 signed in, /draw offers the snapshot link too", async ({ page }) => {
  await setUpThroughApi(page.request);
  await openBlog(page);
  expect(snapshotIdOf(await createSnapshotLink(page))).toMatch(snapshotIdPattern);
});

test("PG-07.5 signed out, a snapshot is read once and is only looked at", async ({
  page,
  request,
}) => {
  await setUpThroughApi(request);
  const snapshotId = await storeSnapshot(request, onlineShopText);
  await page.clock.install();
  const sent = recordApiRequests(page);
  const pageAnswer = await page.goto(`/snapshot/${snapshotId}`);
  expect(pageAnswer?.headers()["x-robots-tag"]).toBe("noindex");
  await expectSharedView(page, "Online shop");
  await expect(page).toHaveTitle(/^Online shop \| /);
  await expectSnapshotBar(page);
  await expectSharedShopIsReadOnly(page);
  await expectTablePanelWithoutInputs(page);
  // The shared view would ask again by now (SH-03.6), and each reading moves the expiry.
  await page.clock.runFor(65_000);
  expect(sent.filter((path) => path !== "GET /api/instance/public")).toEqual([
    `GET /api/snapshots/${snapshotId}`,
  ]);
});

test("PG-07.5 a snapshot passes axe in both themes and fits a phone", async ({ page, request }) => {
  await setUpThroughApi(request);
  await page.goto(`/snapshot/${await storeSnapshot(request, onlineShopText)}`);
  await expectSharedView(page, "Online shop");
  await expectNoAxeViolationsInBothThemes(page, "a snapshot");
  await expectFitsAPhone(page);
  await expect(openCopyButton(page)).toBeInViewport({ ratio: 1 });
});

test("PG-07.5 signed out, Open a copy opens a playground diagram, not saved yet", async ({
  page,
  request,
}) => {
  await setUpThroughApi(request);
  await page.goto(`/snapshot/${await storeSnapshot(request, blogFileText)}`);
  await expectSharedView(page, "Blog");
  await openCopyButton(page).click();
  await expect(page).toHaveURL(playgroundEditorAddress);
  await expect(page.getByTestId("editor-title")).toHaveText("Blog");
  await expectTablesInStatusBar(page, 2);
  await expect(page.getByTestId("saved-state")).toHaveText("not saved yet");
  // A diagram of its own, not the shared one's.
  const { id: sharedId } = JSON.parse(blogFileText) as { id: string };
  expect(page.url().endsWith(`/${sharedId}`)).toBe(false);
});

test("PG-07.5 signed in, Open a copy opens a draft that only Save creates on the server", async ({
  page,
}) => {
  await setUpThroughApi(page.request);
  const diagramsOnServer = async () =>
    (await (await page.request.get("/api/diagrams")).json()) as unknown[];
  await page.goto(`/snapshot/${await storeSnapshot(page.request, blogFileText)}`);
  await expectSharedView(page, "Blog");
  await openCopyButton(page).click();
  await expect(page).toHaveURL(draftAddress);
  await expectTablesInStatusBar(page, 2);
  expect(await diagramsOnServer()).toEqual([]);
  await page.keyboard.press("ControlOrMeta+s");
  await expect(page.getByTestId("saved-state")).toHaveText(/^saved /);
  expect(await diagramsOnServer()).toHaveLength(1);
});

test("PG-07.5 with the playground closed, Open a copy signs in first and comes back", async ({
  page,
  request,
}) => {
  await setUpThroughApi(request);
  const snapshotId = await storeSnapshot(request, blogFileText);
  await setPlaygroundOpen(request, false);
  await page.goto(`/snapshot/${snapshotId}`);
  await expectSharedView(page, "Blog");
  await openCopyButton(page).click();
  await expect(page).toHaveURL(`/login?next=${encodeURIComponent(`/snapshot/${snapshotId}`)}`);
  await page.getByLabel("Email").fill(admin.email);
  await page.getByLabel("Password").fill(admin.password);
  await page.getByRole("button", { name: "Sign in" }).click();
  await expect(page).toHaveURL(`/snapshot/${snapshotId}`);
  await expectSharedView(page, "Blog");
  await openCopyButton(page).click();
  await expect(page).toHaveURL(draftAddress);
  await expectTablesInStatusBar(page, 2);
});

test("PG-07.5 an unknown id and a malformed one say the same", async ({ page, request }) => {
  await setUpThroughApi(request);
  for (const snapshotId of [unknownId, "not-an-id"]) {
    await page.goto(`/snapshot/${snapshotId}`);
    await expect(sharedMessage(page)).toHaveText("This snapshot link does not open anything.");
    await expect(page.getByRole("button")).toHaveCount(0);
  }
  await expectNoAxeViolationsInBothThemes(page, "an unknown snapshot");
});

test("PG-05.1 PG-05.3 the admin turns expiry on, and a link past its date says it has expired", async ({
  page,
  request,
  server,
  browser,
}) => {
  await setUpThroughApi(request);
  const snapshotId = await storeSnapshot(request, blogFileText);
  // The server's clock is the computer's, so the snapshot is made older instead.
  const database = new DatabaseSync(join(server.dataFolder, "dbtablesketch.sqlite3"));
  database.exec("PRAGMA busy_timeout = 5000");
  database
    .prepare("UPDATE snapshots SET created_at = ?, expires_at = ? WHERE id = ?")
    .run("2026-01-01T00:00:00Z", "2026-01-31T00:00:00Z", snapshotId);

  await signInPage(page, admin);
  await openInstanceSettings(page);
  const expirySwitch = page.getByRole("switch", { name: "Snapshot links expire" });
  await expect(expirySwitch).not.toBeChecked();
  await expirySwitch.check();
  await page.getByRole("button", { name: "Save" }).click();
  await expect(page.getByTestId("settings-saved")).toHaveText("Settings saved.");
  await page.reload();
  await expect(expirySwitch).toBeChecked();
  await expectNoAxeViolations(page, "/settings/instance with the expiry on");

  const visitor = await openVisitorPage(browser, server.origin);
  await visitor.goto(`/snapshot/${snapshotId}`);
  await expect(sharedMessage(visitor)).toHaveText("This snapshot link has expired.");
  await expect(visitor.getByRole("button")).toHaveCount(0);
  await expectNoAxeViolationsInBothThemes(visitor, "an expired snapshot");
  const documents = database
    .prepare("SELECT count(*) AS total FROM snapshot_documents WHERE snapshot_id = ?")
    .get(snapshotId);
  expect(documents?.total).toBe(0);
  database.close();
});

test("PG-02.3 with a cap, a snapshot's copy opens nothing and Create snapshot link is refused", async ({
  page,
  request,
  server,
  browser,
}) => {
  await setUpThroughApi(request);
  const snapshotId = await storeSnapshot(request, blogFileText);
  await openBlog(page);
  await setPlaygroundTableCap(request, 1);

  await openSnapshotDialog(page);
  await createLinkButton(page).click();
  await expect(snapshotDialog(page).getByRole("alert")).toContainText(
    "This diagram has more tables than this server's playground takes.",
  );
  await expect(createLinkButton(page)).toBeVisible();

  const visitor = await openVisitorPage(browser, server.origin);
  await visitor.goto(`/snapshot/${snapshotId}`);
  await expectSharedView(visitor, "Blog");
  await openCopyButton(visitor).click();
  await expect(capMessage(visitor)).toBeVisible();
  await expect(visitor).toHaveURL(`/snapshot/${snapshotId}`);
});

test("PG-01.5 a playground closed meanwhile makes no snapshot link", async ({ page, request }) => {
  await setUpThroughApi(request);
  await openBlog(page);
  await setPlaygroundOpen(request, false);
  await openSnapshotDialog(page);
  await createLinkButton(page).click();
  await expect(snapshotDialog(page).getByRole("alert")).toContainText(
    "Drawing without an account is closed on this instance.",
  );
});

test("PG-07.3 a diagram too large for the server is offered as a file", async ({
  page,
  request,
}) => {
  await setUpThroughApi(request);
  await openBlog(page);
  await page.route("**/api/snapshots", (route) =>
    route.fulfill({
      status: 413,
      json: { error: { code: "diagram_too_large", message: "Too large." } },
    }),
  );
  await openSnapshotDialog(page);
  await createLinkButton(page).click();
  await expect(
    snapshotDialog(page).getByText("This diagram is too large for this server."),
  ).toBeVisible();
  await snapshotDialog(page).getByRole("button", { name: "Save as" }).click();
  await expect(page.getByRole("dialog", { name: "Save as" })).toBeVisible();
});

test("PG-07.6 Share on /d/<id> is the menu, without a snapshot link", async ({ page }) => {
  const sent = recordApiRequests(page);
  await openOnlineShopFromServer(page);
  await expect(shareButton(page)).toHaveCount(1);
  await shareButton(page).click();
  await expect(page.getByRole("menu").getByRole("menuitem")).toHaveText([
    "Manage access",
    "Copy link",
    "Copy as Markdown",
    "Embed",
  ]);
  await expect(page.getByText(/snapshot/i)).toHaveCount(0);
  expect(sent.filter((path) => path.includes("snapshots"))).toEqual([]);
});
