// The notice about a linked file that something else changed on disk, on the design preview and the
// real editor: once when autosave leaves the file alone (PG-17.4), and once when a diagram opened
// from the list shows this browser's older copy (PG-09.7).
import { expect, test, type Page } from "@playwright/test";

import { basePath } from "../../playwright.config";

import { readSavedDocumentText } from "./browser-storage";
import { chooseDeviceFile, putDeviceFile, readDeviceFile, useDeviceFiles } from "./device-files";
import { blogFileText, blogId, renameDiagram, saveAsDialog } from "./diagram-files";
import { fakeFolderWindow } from "./folder-window";
import { chooseMenuItem, saveStatus } from "./saving-editor-pages";

const blogChangedElsewhere = blogFileText.replace(
  '"name": "Blog"',
  '"name": "Blog from elsewhere"',
);

const noticeOf = (page: Page, fileName: string) =>
  page.locator("[data-sonner-toast]").filter({ hasText: `${fileName} changed on disk` });
const fileChangedQuestion = (page: Page) =>
  page.getByRole("dialog", { name: "The file changed on disk" });

/** Opens blog.dbts.json from the device, which links it, and saves it in the browser too. */
async function openAndSaveLinkedBlog(page: Page): Promise<void> {
  await useDeviceFiles(page);
  await page.goto(`${basePath}/`);
  await putDeviceFile(page, "blog.dbts.json", blogFileText);
  await chooseDeviceFile(page, "open", "blog.dbts.json");
  await page.getByRole("button", { name: "Open file" }).click();
  await expect(page.getByTestId("editor-title")).toHaveText("Blog");
  await page.keyboard.press("ControlOrMeta+s");
  await expect(page.getByText("Saved to blog.dbts.json")).toBeVisible();
}

/** Renames the blog and waits until autosave has put the name in the browser's copy. */
async function renameAndAutosave(page: Page, diagramName: string): Promise<void> {
  await renameDiagram(page, diagramName);
  await expect
    .poll(async () => JSON.parse((await readSavedDocumentText(page, blogId)) ?? "{}").name, {
      timeout: 10_000,
    })
    .toBe(diagramName);
}

async function openPreview(page: Page, shownOnOpen: string): Promise<void> {
  await page.goto(`${basePath}/d/online-shop?show=${shownOnOpen}`);
  await expect(page.locator("[data-table-node]").first()).toBeVisible();
}

test("PG-17.4 autosave says once that the linked file changed, with the way to decide (real)", async ({
  page,
}) => {
  await openAndSaveLinkedBlog(page);
  await putDeviceFile(page, "blog.dbts.json", blogChangedElsewhere);
  await renameAndAutosave(page, "Company blog");

  const notice = noticeOf(page, "blog.dbts.json");
  await expect(notice).toContainText("Your changes are saved in this browser only");
  await notice.getByRole("button", { name: "Decide..." }).click();
  await expect(fileChangedQuestion(page)).toBeVisible();
  await expect(notice).toHaveCount(0);
  await fileChangedQuestion(page).getByRole("button", { name: "Cancel" }).click();

  await renameAndAutosave(page, "Team blog");
  await expect(saveStatus(page)).toHaveText("unsaved changes");
  await expect(notice).toHaveCount(0);
  expect(await readDeviceFile(page, "blog.dbts.json")).toBe(blogChangedElsewhere);
});

test("PG-09.7 a diagram opened again says that its file changed, and opens the file's version (real)", async ({
  page,
}) => {
  await openAndSaveLinkedBlog(page);
  await page.reload();
  await expect(page.getByTestId("editor-title")).toHaveText("Blog");
  await expect(saveStatus(page)).toHaveText(/^saved/);
  await expect(noticeOf(page, "blog.dbts.json")).toHaveCount(0);

  await putDeviceFile(page, "blog.dbts.json", blogChangedElsewhere);
  await page.reload();
  const notice = noticeOf(page, "blog.dbts.json");
  await expect(notice).toContainText("You see the copy in this browser");
  await expect(page.getByTestId("editor-title")).toHaveText("Blog");
  await notice.getByRole("button", { name: "Open the file's version" }).click();

  await expect(page.getByTestId("editor-title")).toHaveText("Blog from elsewhere");
  await expect(
    page.getByText("Opened the version of blog.dbts.json on disk", { exact: true }),
  ).toBeVisible();
  await expect(notice).toHaveCount(0);
});

test("PG-17.4 autosave says that the linked file changed, with the way to decide (preview)", async ({
  page,
}) => {
  await fakeFolderWindow(page, { folderName: "Projects" });
  await openPreview(page, "file-changed");
  await page.keyboard.press("ControlOrMeta+Shift+s");
  await saveAsDialog(page).getByLabel("File name").fill("orders");
  await saveAsDialog(page).getByRole("button", { name: "Save", exact: true }).click();
  // The pretend save takes a moment, and would count an edit made meanwhile as saved.
  await expect(saveStatus(page)).toHaveText("saved now");
  await expect(page.getByTestId("linked-file")).toHaveText("Projects/orders.dbts.json");
  await chooseMenuItem(page, "Edit", /^Add table/);

  const notice = noticeOf(page, "Projects/orders.dbts.json");
  await expect(notice).toContainText("Your changes are saved in this browser only");
  await notice.getByRole("button", { name: "Decide..." }).click();
  await expect(fileChangedQuestion(page)).toBeVisible();
});

test("PG-09.7 a diagram opened again says that its file changed, and opens the file's version (preview)", async ({
  page,
}) => {
  await openPreview(page, "newer-file");
  const notice = noticeOf(page, "orders.dbts.json");
  await expect(notice).toContainText("You see the copy in this browser");
  await notice.getByRole("button", { name: "Open the file's version" }).click();
  await expect(
    page.getByText("Opened the version of orders.dbts.json on disk", { exact: true }),
  ).toBeVisible();
  await expect(notice).toHaveCount(0);
});
