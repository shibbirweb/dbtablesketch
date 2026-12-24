// Save to account (PG-03) on the server build against the real binary: a playground diagram moves
// from this browser to the server, signed in, through signing in and through signing up, and a move
// that fails leaves everything in the browser.
import type { Page, Request } from "@playwright/test";

import { playgroundDiagrams } from "../e2e/browser-diagrams";
import { hasRecoveryDraft, readSavedDocumentText } from "../e2e/browser-storage";
import {
  chooseDeviceFile,
  putDeviceFile,
  readDeviceFile,
  useDeviceFiles,
} from "../e2e/device-files";
import {
  blogFileText,
  blogId,
  chooseFileMenuItem,
  openBlogFromTheList,
  renameDiagram,
  saveInBrowser,
  withoutFileSystemAccess,
} from "../e2e/diagram-files";
import { autosaveOffStorageState } from "../e2e/first-visit-answered";
import { historyTab, tagVersion } from "../e2e/version-pages";
import { admin, member, openSignUpThroughApi, setUpThroughApi, signInPage } from "./account-steps";
import { storedDocument } from "./diagram-steps";
import { expect, test } from "./server-fixture";

// Edits stay unsaved until the test saves them, as with Autosave off (PG-17.2).
test.use({
  storageState: async ({ server }, use) => {
    await use(autosaveOffStorageState(server.origin));
  },
});

const playgroundAddress = playgroundDiagrams.diagramAddress(blogId);
const signInAddress = `/login?next=${encodeURIComponent(`${playgroundAddress}?move=1`)}`;

const saveToAccountButton = (page: Page) =>
  page.getByRole("banner").getByRole("button", { name: "Save to account", exact: true });
const savedMessage = (page: Page) => page.getByText("Saved to your account", { exact: true });
const failedMessage = (page: Page) => page.getByText("Not saved to your account", { exact: true });

async function openBlogInPlayground(page: Page): Promise<void> {
  await withoutFileSystemAccess(page);
  await openBlogFromTheList(page, playgroundDiagrams);
}

/** Every `POST /api/diagrams` the page sends from now on. */
function recordCreates(page: Page): Request[] {
  const creates: Request[] = [];
  page.on("request", (request) => {
    if (request.method() === "POST" && new URL(request.url()).pathname === "/api/diagrams") {
      creates.push(request);
    }
  });
  return creates;
}

/** The document the server holds, in the file format's layout. */
async function storedText(page: Page, diagramId: string): Promise<string> {
  const { document } = await storedDocument(page, diagramId);
  return `${JSON.stringify(document, null, 2)}\n`;
}

async function expectNothingLeftInBrowser(page: Page): Promise<void> {
  expect(await readSavedDocumentText(page, blogId, playgroundDiagrams)).toBeNull();
  expect(await hasRecoveryDraft(page, blogId, playgroundDiagrams)).toBe(false);
}

test("PG-03.2 signed in, Save to account moves the saved diagram byte for byte", async ({
  page,
  request,
}) => {
  await setUpThroughApi(request);
  await signInPage(page, admin);
  await openBlogInPlayground(page);
  await saveInBrowser(page);
  const savedText = await readSavedDocumentText(page, blogId, playgroundDiagrams);
  expect(savedText).not.toBeNull();

  await saveToAccountButton(page).click();
  await expect(page).toHaveURL(`/d/${blogId}`);
  await expect(savedMessage(page)).toBeVisible();
  await expect(page.getByTestId("editor-title")).toHaveText("Blog");

  expect(await storedText(page, blogId)).toBe(savedText);
  await expectNothingLeftInBrowser(page);
  await page.goto("/draw");
  await expect(page.getByText("No diagrams in this browser yet")).toBeVisible();
});

test("PG-03.2 an id the server holds already moves under a new one", async ({ page, request }) => {
  await setUpThroughApi(request);
  await signInPage(page, admin);
  const created = await page.request.post("/api/diagrams", {
    data: blogFileText,
    headers: { "Content-Type": "application/json" },
  });
  expect(created.status()).toBe(201);
  await openBlogInPlayground(page);
  await saveInBrowser(page);
  const savedText = await readSavedDocumentText(page, blogId, playgroundDiagrams);

  await chooseFileMenuItem(page, "Save to account");
  await expect(savedMessage(page)).toBeVisible();
  await expect(page).toHaveURL(/\/d\/[^/]+$/);
  const newId = new URL(page.url()).pathname.split("/").at(-1) ?? "";
  expect(newId).not.toBe(blogId);
  expect(await storedText(page, newId)).toBe(savedText?.replace(blogId, newId));
  expect((await storedDocument(page, blogId)).revision).toBe(1);
  await expectNothingLeftInBrowser(page);
});

test("PG-03.1 PG-03.4 signing in moves the diagram with its unsaved changes", async ({
  page,
  request,
}) => {
  await setUpThroughApi(request);
  await openBlogInPlayground(page);
  await saveInBrowser(page);
  await renameDiagram(page, "Company blog");
  const creates = recordCreates(page);

  await saveToAccountButton(page).click();
  await expect(page).toHaveURL(signInAddress);
  expect(creates).toEqual([]);
  await page.getByLabel("Email").fill(admin.email);
  await page.getByLabel("Password").fill(admin.password);
  await page.getByRole("button", { name: "Sign in" }).click();

  await expect(page).toHaveURL(`/d/${blogId}`);
  await expect(savedMessage(page)).toBeVisible();
  await expect(page.getByTestId("editor-title")).toHaveText("Company blog");
  expect((await storedDocument(page, blogId)).document.name).toBe("Company blog");
  expect(creates).toHaveLength(1);
  await expectNothingLeftInBrowser(page);
});

test("PG-03.1 signing up moves a diagram that was never saved", async ({ page, request }) => {
  await setUpThroughApi(request);
  await openSignUpThroughApi(request, true);
  await openBlogInPlayground(page);

  await chooseFileMenuItem(page, "Save to account");
  await expect(page).toHaveURL(signInAddress);
  await page.getByRole("link", { name: "Create an account" }).click();
  await expect(page).toHaveURL(signInAddress.replace("/login", "/sign-up"));
  await page.getByLabel("Name").fill(member.name);
  await page.getByLabel("Email").fill(member.email);
  await page.getByLabel("Password").fill(member.password);
  await page.getByRole("button", { name: "Create account" }).click();

  await expect(page).toHaveURL(`/d/${blogId}`);
  await expect(savedMessage(page)).toBeVisible();
  expect(await storedText(page, blogId)).toBe(blogFileText);
  await expectNothingLeftInBrowser(page);
});

test("PG-03.1 a link with move=1 that no one asked for moves nothing", async ({
  page,
  request,
}) => {
  await setUpThroughApi(request);
  await signInPage(page, admin);
  await openBlogInPlayground(page);
  await saveInBrowser(page);
  const creates = recordCreates(page);

  await page.goto(`${playgroundAddress}?move=1`);
  await expect(page.getByTestId("editor-title")).toHaveText("Blog");
  // Off the address, so the editor has finished opening.
  await expect(page).toHaveURL(playgroundAddress);
  await expect(saveToAccountButton(page)).toBeEnabled();
  expect(creates).toEqual([]);
  expect(await readSavedDocumentText(page, blogId, playgroundDiagrams)).not.toBeNull();
});

const failures: { name: string; status: number | null; reason: string }[] = [
  { name: "no answer", status: null, reason: "Could not reach the server." },
  { name: "a server error", status: 500, reason: "The server had a problem." },
];

for (const { name, status, reason } of failures) {
  test(`PG-03.3 ${name} keeps the diagram and its unsaved changes, and trying again works`, async ({
    page,
    request,
  }) => {
    await setUpThroughApi(request);
    await signInPage(page, admin);
    await openBlogInPlayground(page);
    await saveInBrowser(page);
    await renameDiagram(page, "Company blog");
    await page.route("**/api/diagrams", async (route) => {
      if (status === null) {
        await route.abort();
        return;
      }
      await route.fulfill({ status, json: { error: { code: "internal", message: reason } } });
    });

    await saveToAccountButton(page).click();
    await expect(failedMessage(page)).toBeVisible();
    await expect(page.getByText(reason)).toBeVisible();
    await expect(page).toHaveURL(playgroundAddress);
    await expect(page.getByTestId("editor-title")).toHaveText("Company blog");
    await expect(page.getByTestId("saved-state")).toContainText("unsaved changes");
    expect(await readSavedDocumentText(page, blogId, playgroundDiagrams)).toContain(
      '"name": "Blog"',
    );
    expect(await hasRecoveryDraft(page, blogId, playgroundDiagrams)).toBe(true);

    await page.unroute("**/api/diagrams");
    await saveToAccountButton(page).click();
    await expect(page).toHaveURL(`/d/${blogId}`);
    await expect(page.getByTestId("editor-title")).toHaveText("Company blog");
  });
}

test.describe("a server that takes only small diagrams", () => {
  test.use({ serverSettings: { DBTABLESKETCH_MAX_DIAGRAM_BYTES: "2000" } });

  test("PG-03.3 a diagram over the limit stays, and its size is said", async ({
    page,
    request,
  }) => {
    await setUpThroughApi(request);
    await signInPage(page, admin);
    await openBlogInPlayground(page);
    await saveInBrowser(page);

    await saveToAccountButton(page).click();
    await expect(failedMessage(page)).toBeVisible();
    await expect(
      page.getByText(/^This diagram is larger than this server takes\. It is [\d.]+ KB\.$/),
    ).toBeVisible();
    await expect(page).toHaveURL(playgroundAddress);
    expect(await readSavedDocumentText(page, blogId, playgroundDiagrams)).not.toBeNull();
  });
});

test("PG-03.4 a linked diagram moves, and its file stays as it is on disk", async ({
  page,
  request,
}) => {
  await setUpThroughApi(request);
  await signInPage(page, admin);
  await useDeviceFiles(page);
  await page.goto("/draw");
  await putDeviceFile(page, "blog.dbts.json", blogFileText);
  await chooseDeviceFile(page, "open", "blog.dbts.json");
  await page.getByRole("button", { name: "Open file" }).click();
  await expect(page.getByTestId("linked-file")).toHaveText("blog.dbts.json");
  await renameDiagram(page, "Company blog");

  await saveToAccountButton(page).click();
  await expect(page).toHaveURL(`/d/${blogId}`);
  await expect(page.getByTestId("editor-title")).toHaveText("Company blog");
  await expect(page.getByTestId("linked-file")).toHaveCount(0);
  expect(await readDeviceFile(page, "blog.dbts.json")).toBe(blogFileText);

  // The same diagram in the playground later has no link left.
  await page.goto(playgroundAddress);
  await expect(page.getByText("This diagram is not in this browser")).toBeVisible();
});

test("PG-03.2 tagged versions are asked about and stay in the browser with their copy", async ({
  page,
  request,
}) => {
  await setUpThroughApi(request);
  await signInPage(page, admin);
  await openBlogInPlayground(page);
  await saveInBrowser(page);
  await tagVersion(page, "Before the move");
  const question = page.getByRole("dialog", { name: "Save without the versions?" });

  await saveToAccountButton(page).click();
  await question.getByRole("button", { name: "Cancel" }).click();
  await expect(question).toHaveCount(0);
  await expect(page).toHaveURL(playgroundAddress);

  await saveToAccountButton(page).click();
  await question.getByRole("button", { name: "Save to account" }).click();
  await expect(page).toHaveURL(`/d/${blogId}`);
  await expect(savedMessage(page)).toBeVisible();

  await page.goto(playgroundAddress);
  await expect(page.getByTestId("editor-title")).toHaveText("Blog");
  await chooseFileMenuItem(page, "Version history");
  await expect(historyTab(page).locator("[data-version-name]")).toHaveText(["Before the move"]);
});
