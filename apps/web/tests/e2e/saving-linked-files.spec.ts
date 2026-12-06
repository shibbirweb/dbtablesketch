// Linked files on the real editor (PG-09.5 to PG-09.9): a .dbts.json file opened from the
// computer stays linked across reloads, Save writes it as well as browser storage, asking the
// write permission on the click, and a file that cannot be written still leaves the diagram saved
// in the browser. A file changed on disk is never overwritten without asking, the list and the
// File menu name the linked file, and File > Unlink file stops writing to it. The File System Access API is faked with real handles from the origin private
// file system (device-files.ts), so the app keeps them in IndexedDB as it keeps real ones.
import { expect, test, type Page } from "@playwright/test";

import { appOrigin, basePath } from "../../playwright.config";

import { hasRecoveryDraft, readSavedDocumentText, savedDocumentText } from "./browser-storage";
import {
  deleteDeviceFile,
  chooseDeviceFile,
  putDeviceFile,
  readDeviceFile,
  refuseFilePermission,
  useDeviceFiles,
} from "./device-files";
import {
  blogFileText,
  blogId,
  chooseFileMenuItem,
  openFromThisDevice,
  openBlogFromTheList,
  renameDiagram,
  saveAsDialog,
  saveInBrowser,
  withoutFileSystemAccess,
} from "./diagram-files";
import { autosaveOffStorageState } from "./first-visit-answered";

// Edits stay unsaved until the test saves, as with Autosave off (PG-17.2).
test.use({ storageState: autosaveOffStorageState(appOrigin) });

const shopId = "01a2291d-7571-713d-9fe5-38a9bf9a5100";

/** Opens blog.dbts.json from the device with the list's Open file button. */
async function openLinkedBlog(page: Page): Promise<void> {
  await useDeviceFiles(page);
  await page.goto(`${basePath}/`);
  await putDeviceFile(page, "blog.dbts.json", blogFileText);
  await chooseDeviceFile(page, "open", "blog.dbts.json");
  await page.getByRole("button", { name: "Open file" }).click();
  await expect(page).toHaveURL(new RegExp(`${basePath}/d/${blogId}$`));
  await expect(page.getByTestId("editor-title")).toHaveText("Blog");
}

const linkedFileBadge = (page: Page) => page.getByTestId("linked-file");
const fileChangedQuestion = (page: Page) =>
  page.getByRole("dialog", { name: "The file changed on disk" });
const blogChangedElsewhere = blogFileText.replace(
  '"name": "Blog"',
  '"name": "Blog from elsewhere"',
);

/** Opens the linked blog, renames it and changes the file on disk, then presses Save. */
async function saveOverAChangedFile(page: Page): Promise<void> {
  await openLinkedBlog(page);
  await renameDiagram(page, "Company blog");
  await putDeviceFile(page, "blog.dbts.json", blogChangedElsewhere);
  await page.keyboard.press("ControlOrMeta+s");
  await expect(fileChangedQuestion(page)).toBeVisible();
}

/** The linked file name on the blog's card in the diagram list. */
const blogCardFileName = (page: Page) =>
  page.locator(`[data-saved-diagram="${blogId}"] [data-linked-file-name]`);

test.describe("Linked files", () => {
  test("PG-09.5 a .dbts.json file opened with File > Open stays linked after a reload", async ({
    page,
  }) => {
    await openLinkedBlog(page);
    await putDeviceFile(page, "shop.dbts.json", savedDocumentText(shopId, "Shop"));
    await chooseDeviceFile(page, "open", "shop.dbts.json");
    await openFromThisDevice(page);
    await expect(page).toHaveURL(new RegExp(`${basePath}/d/${shopId}$`));
    await expect(page.getByTestId("editor-title")).toHaveText("Shop");
    await page.keyboard.press("ControlOrMeta+s");
    await expect(page.getByText("Saved to shop.dbts.json")).toBeVisible();

    await page.reload();
    await expect(page.getByTestId("editor-title")).toHaveText("Shop");
    await expect(linkedFileBadge(page)).toHaveText("shop.dbts.json");
    await renameDiagram(page, "Shop after reload");
    await page.keyboard.press("ControlOrMeta+s");
    await expect(page.getByText("Saved to shop.dbts.json")).toBeVisible();
    expect(await readDeviceFile(page, "shop.dbts.json")).toContain('"name": "Shop after reload"');
  });

  test("PG-09.6 Mod+S writes the linked file and browser storage", async ({ page }) => {
    await openLinkedBlog(page);
    await renameDiagram(page, "Company blog");

    await page.keyboard.press("ControlOrMeta+s");

    await expect(page.getByText("Saved to blog.dbts.json")).toBeVisible();
    // Save writes the PG-09.3 format, the same text as browser storage keeps.
    const fileText = await readDeviceFile(page, "blog.dbts.json");
    expect(fileText).toContain('"name": "Company blog"');
    expect(fileText).toMatch(/^\{\n {2}"format": "dbtablesketch",\n/);
    expect(await readSavedDocumentText(page, blogId)).toBe(fileText);
    await expect(page.getByTestId("saved-state")).not.toContainText("unsaved changes");
  });

  test("PG-09.6 a deleted linked file still saves to the browser and offers Save as", async ({
    page,
  }) => {
    await openLinkedBlog(page);
    await renameDiagram(page, "Company blog");
    await deleteDeviceFile(page, "blog.dbts.json");

    await page.keyboard.press("ControlOrMeta+s");

    const message = page
      .locator("[data-sonner-toast]")
      .filter({ hasText: "Saved in this browser, but blog.dbts.json was not written" });
    await expect(message).toBeVisible();
    await expect(message).toContainText("The file was moved or deleted.");
    expect(await readSavedDocumentText(page, blogId)).toContain('"name": "Company blog"');
    await expect(page.getByTestId("saved-state")).toContainText("unsaved changes");

    await message.getByRole("button", { name: "Save as..." }).click();
    const saveAs = saveAsDialog(page);
    await saveAs.getByLabel("File name").fill("blog again");
    await saveAs.getByRole("button", { name: "Save", exact: true }).click();
    await expect(page.getByText("Saved to Projects/blog again.dbts.json")).toBeVisible();
    expect(await readDeviceFile(page, "Projects/blog again.dbts.json")).toContain(
      '"name": "Company blog"',
    );
    await expect(linkedFileBadge(page)).toHaveText("Projects/blog again.dbts.json");
  });

  test("PG-09.9 a refused permission keeps the recovery draft and the unsaved changes", async ({
    page,
  }) => {
    await openLinkedBlog(page);
    await renameDiagram(page, "Company blog");
    // The draft is written about a second after the last change.
    await expect.poll(() => hasRecoveryDraft(page, blogId)).toBe(true);
    await refuseFilePermission(page);

    await page.keyboard.press("ControlOrMeta+s");

    await expect(page.getByText("The browser was not allowed to change the file.")).toBeVisible();
    expect(await readDeviceFile(page, "blog.dbts.json")).toBe(blogFileText);
    expect(await readSavedDocumentText(page, blogId)).toContain('"name": "Company blog"');
    expect(await hasRecoveryDraft(page, blogId)).toBe(true);
    await expect(page.getByTestId("saved-state")).toContainText("unsaved changes");
  });

  test("PG-09.5 the top bar shows the linked file's name with a file icon", async ({ page }) => {
    await openLinkedBlog(page);
    const badge = linkedFileBadge(page);
    await expect(badge).toHaveText("blog.dbts.json");
    await expect(badge.locator('[data-icon="file"]')).toBeVisible();
    await expect(badge.locator('[data-icon="folder"]')).toHaveCount(0);
  });

  test("PG-09.7 a linked file changed on disk asks before Save writes it", async ({ page }) => {
    await saveOverAChangedFile(page);

    const question = fileChangedQuestion(page);
    await expect(question).toContainText(
      "blog.dbts.json was changed outside DBTableSketch since it was last opened or saved here.",
    );
    await expect(question.getByRole("button")).toContainText([
      "Cancel",
      "Open the file's version",
      "Overwrite",
    ]);
    expect(await readDeviceFile(page, "blog.dbts.json")).toBe(blogChangedElsewhere);
    expect(await readSavedDocumentText(page, blogId)).toBeNull();

    await question.getByRole("button", { name: "Overwrite" }).click();

    await expect(question).toBeHidden();
    await expect(page.getByText("Saved to blog.dbts.json", { exact: true })).toBeVisible();
    expect(await readDeviceFile(page, "blog.dbts.json")).toContain('"name": "Company blog"');
    expect(await readSavedDocumentText(page, blogId)).toContain('"name": "Company blog"');
    await expect(page.getByTestId("saved-state")).not.toContainText("unsaved changes");
  });

  test("PG-09.7 Cancel keeps the file on disk as it was", async ({ page }) => {
    await saveOverAChangedFile(page);

    await fileChangedQuestion(page).getByRole("button", { name: "Cancel" }).click();

    await expect(fileChangedQuestion(page)).toBeHidden();
    expect(await readDeviceFile(page, "blog.dbts.json")).toBe(blogChangedElsewhere);
    expect(await readSavedDocumentText(page, blogId)).toBeNull();
    await expect(page.getByTestId("editor-title")).toHaveText("Company blog");
    await expect(page.getByTestId("saved-state")).toContainText("unsaved changes");

    // Save asks again: the file still changed since the app last read it.
    await page.keyboard.press("ControlOrMeta+s");
    await expect(fileChangedQuestion(page)).toBeVisible();
  });

  test("PG-09.7 Open the file's version shows the diagram on disk", async ({ page }) => {
    await saveOverAChangedFile(page);

    await fileChangedQuestion(page)
      .getByRole("button", { name: "Open the file's version" })
      .click();

    await expect(fileChangedQuestion(page)).toBeHidden();
    await expect(
      page.getByText("Opened the version of blog.dbts.json on disk", { exact: true }),
    ).toBeVisible();
    await expect(page.getByTestId("editor-title")).toHaveText("Blog from elsewhere");
    await expect(page.getByTestId("saved-state")).not.toContainText("unsaved changes");
    expect(await readDeviceFile(page, "blog.dbts.json")).toBe(blogChangedElsewhere);
    expect(await readSavedDocumentText(page, blogId)).toContain('"name": "Blog from elsewhere"');
  });

  test("PG-09.8 the diagram list and the File menu show the linked file's name", async ({
    page,
  }) => {
    await openLinkedBlog(page);
    await page.keyboard.press("ControlOrMeta+s");
    await expect(page.getByText("Saved to blog.dbts.json")).toBeVisible();

    await page
      .getByRole("navigation", { name: "Menu" })
      .getByRole("button", { name: "File" })
      .click();
    await expect(page.locator("[data-linked-file]")).toHaveText("Linked to blog.dbts.json");
    await expect(page.getByRole("menuitem", { name: "Unlink file" })).toBeEnabled();
    await page.keyboard.press("Escape");

    await page.goto(`${basePath}/`);
    await expect(blogCardFileName(page)).toHaveText("blog.dbts.json");
    await expect(blogCardFileName(page).locator('[data-icon="file"]')).toBeVisible();
  });

  test("PG-09.8 File > Unlink file keeps the file and stops writing to it", async ({ page }) => {
    await openLinkedBlog(page);
    await page.keyboard.press("ControlOrMeta+s");
    await expect(page.getByText("Saved to blog.dbts.json")).toBeVisible();

    await chooseFileMenuItem(page, "Unlink file");

    await expect(
      page.getByText("blog.dbts.json is no longer saved to. The file stays on this device.", {
        exact: true,
      }),
    ).toBeVisible();
    await expect(linkedFileBadge(page)).toHaveCount(0);
    await renameDiagram(page, "Company blog");
    await saveInBrowser(page);
    expect(await readDeviceFile(page, "blog.dbts.json")).toBe(blogFileText);
    expect(await readSavedDocumentText(page, blogId)).toContain('"name": "Company blog"');

    await page.reload();
    await expect(page.getByTestId("editor-title")).toHaveText("Company blog");
    await expect(linkedFileBadge(page)).toHaveCount(0);
    await page.goto(`${basePath}/`);
    await expect(page.locator(`[data-saved-diagram="${blogId}"]`)).toBeVisible();
    await expect(blogCardFileName(page)).toHaveCount(0);
  });

  test("PG-09.8 Firefox and Safari have no linked files: Save writes browser storage", async ({
    page,
  }) => {
    await withoutFileSystemAccess(page);
    await openBlogFromTheList(page);
    await page
      .getByRole("navigation", { name: "Menu" })
      .getByRole("button", { name: "File" })
      .click();
    await expect(page.locator("[data-linked-file]")).toHaveCount(0);
    await expect(page.getByRole("menuitem", { name: "Unlink file" })).toBeDisabled();
    await page.keyboard.press("Escape");

    await saveInBrowser(page);
    expect(await readSavedDocumentText(page, blogId)).toContain('"name": "Blog"');
    await page.goto(`${basePath}/`);
    await expect(page.locator(`[data-saved-diagram="${blogId}"]`)).toBeVisible();
    await expect(blogCardFileName(page)).toHaveCount(0);
  });

  test("PG-09.5 a browser without the File System Access API makes no link", async ({ page }) => {
    await withoutFileSystemAccess(page);
    await openBlogFromTheList(page);
    await expect(linkedFileBadge(page)).toHaveCount(0);
    await saveInBrowser(page);
    await page.reload();
    await expect(page.getByTestId("editor-title")).toHaveText("Blog");
    await expect(linkedFileBadge(page)).toHaveCount(0);
  });
});
