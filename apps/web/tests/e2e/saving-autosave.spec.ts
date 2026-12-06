// Autosave (PG-17): a diagram saved to the browser or a linked file saves itself about a second
// after an edit, on both the design preview and the real editor; File > Autosave switches it off
// and the choice is remembered. On the real editor autosave never asks for file permission, never
// overwrites a file changed on disk, and the New diagram dialog says where it will be saved
// (PG-11.4). Linked files use real handles from the origin private file system (device-files.ts).
import { expect, test, type Page } from "@playwright/test";

import { basePath } from "../../playwright.config";

import { readSavedDocumentText } from "./browser-storage";
import { sides } from "./canvas-behavior-pages";
import {
  askFilePermissionAgain,
  chooseDeviceFile,
  filePermissionRequestCount,
  putDeviceFile,
  readDeviceFile,
  useDeviceFiles,
} from "./device-files";
import { blogFileText, blogId, renameDiagram } from "./diagram-files";
import {
  chooseMenuItem,
  fileMenuButton,
  openSavedShopEditor,
  saveStatus,
  savedShopId,
} from "./saving-editor-pages";

const autosaveItem = (page: Page) => page.getByRole("menuitemcheckbox", { name: "Autosave" });

/** Opens blog.dbts.json from the device with the list's Open file button, linking it. */
async function openLinkedBlog(page: Page): Promise<void> {
  await page.goto(`${basePath}/`);
  await putDeviceFile(page, "blog.dbts.json", blogFileText);
  await chooseDeviceFile(page, "open", "blog.dbts.json");
  await page.getByRole("button", { name: "Open file" }).click();
  await expect(page).toHaveURL(new RegExp(`${basePath}/d/${blogId}$`));
  await expect(page.getByTestId("editor-title")).toHaveText("Blog");
}

/** How many tables the real editor's diagram has in browser storage. */
async function savedTableCount(page: Page): Promise<number> {
  const savedText = await readSavedDocumentText(page, savedShopId);
  const document = JSON.parse(savedText ?? "{}") as { schema?: { tables?: object } };
  return Object.keys(document.schema?.tables ?? {}).length;
}

/** The browser storage copy of the blog holds the new name, written without a Save. */
async function expectBlogSavedInBrowserAs(page: Page, diagramName: string): Promise<void> {
  await expect
    .poll(async () => JSON.parse((await readSavedDocumentText(page, blogId)) ?? "{}").name, {
      timeout: 10_000,
    })
    .toBe(diagramName);
}

for (const side of sides) {
  test.describe(`autosave on the ${side} page`, () => {
    test(`PG-17.1 an edit saves itself about a second later and the status shows it (${side})`, async ({
      page,
    }) => {
      await openSavedShopEditor(page, side);
      await expect(saveStatus(page)).toHaveText("saved 2 minutes ago · in this browser");
      await fileMenuButton(page).click();
      await expect(autosaveItem(page)).toHaveAttribute("aria-checked", "true");
      await page.keyboard.press("Escape");

      await chooseMenuItem(page, "Edit", /^Add table/);
      await expect(saveStatus(page)).toHaveText("unsaved changes · in this browser");
      await expect(saveStatus(page)).toHaveText("saved now · in this browser");
      await expect(page.getByText("Saved in this browser", { exact: true })).toHaveCount(0);
      if (side === "real") {
        // The diagram is the blog's two tables; the added table is in browser storage.
        await expect.poll(() => savedTableCount(page)).toBe(3);
      }
    });

    test(`PG-17.2 File > Autosave switches it off and the choice is remembered (${side})`, async ({
      page,
    }) => {
      await openSavedShopEditor(page, side);
      await fileMenuButton(page).click();
      await autosaveItem(page).click();
      await expect(autosaveItem(page)).toHaveAttribute("aria-checked", "false");
      await page.keyboard.press("Escape");

      await page.reload();
      await expect(page.locator("[data-table-node]").first()).toBeVisible();
      await fileMenuButton(page).click();
      await expect(autosaveItem(page)).toHaveAttribute("aria-checked", "false");
      await page.keyboard.press("Escape");

      await chooseMenuItem(page, "Edit", /^Add table/);
      await expect(saveStatus(page)).toHaveText("unsaved changes · in this browser");
      // Longer than autosave would wait.
      await page.waitForTimeout(2_000);
      await expect(saveStatus(page)).toHaveText("unsaved changes · in this browser");

      // Save works by hand as before.
      await saveStatus(page).click();
      await expect(saveStatus(page)).toHaveText("saved now · in this browser");
    });
  });
}

test.describe("autosave of a linked file on the real editor", () => {
  test("PG-17.3 after a reload a linked file waits for a click on the status", async ({ page }) => {
    await useDeviceFiles(page);
    await askFilePermissionAgain(page);
    await openLinkedBlog(page);
    // The first Save asks once and saves the blog in the browser and the file.
    await page.keyboard.press("ControlOrMeta+s");
    await expect(page.getByText("Saved to blog.dbts.json")).toBeVisible();
    expect(await filePermissionRequestCount(page)).toBe(1);

    // After a reload the browser asks again before the file can be written.
    await page.reload();
    await expect(page.getByTestId("editor-title")).toHaveText("Blog");
    await renameDiagram(page, "Company blog");
    await expectBlogSavedInBrowserAs(page, "Company blog");
    await expect(saveStatus(page)).toHaveText(
      "unsaved changes · click to let the browser save to the file",
    );
    expect(await filePermissionRequestCount(page)).toBe(0);
    expect(await readDeviceFile(page, "blog.dbts.json")).toContain('"name": "Blog"');

    // One click on the status asks, writes the file and resumes.
    await saveStatus(page).click();
    await expect(saveStatus(page)).toHaveText("saved now");
    expect(await filePermissionRequestCount(page)).toBe(1);
    expect(await readDeviceFile(page, "blog.dbts.json")).toContain('"name": "Company blog"');
  });

  test("PG-17.4 a linked file changed on disk is not overwritten by autosave", async ({ page }) => {
    await useDeviceFiles(page);
    await openLinkedBlog(page);
    await page.keyboard.press("ControlOrMeta+s");
    await expect(page.getByText("Saved to blog.dbts.json")).toBeVisible();
    const changedElsewhere = blogFileText.replace(
      '"name": "Blog"',
      '"name": "Blog from elsewhere"',
    );
    await putDeviceFile(page, "blog.dbts.json", changedElsewhere);

    await renameDiagram(page, "Company blog");
    await expectBlogSavedInBrowserAs(page, "Company blog");
    await expect(saveStatus(page)).toHaveText("unsaved changes");
    await expect(page.getByRole("dialog", { name: "The file changed on disk" })).toHaveCount(0);
    expect(await readDeviceFile(page, "blog.dbts.json")).toBe(changedElsewhere);

    // Save by hand asks first, as before (PG-09.7).
    await page.keyboard.press("ControlOrMeta+s");
    await expect(page.getByRole("dialog", { name: "The file changed on disk" })).toBeVisible();
  });
});

test("PG-11.4 the New diagram dialog says where the diagram will be saved", async ({ page }) => {
  // This device is offered where the browser has a folder window.
  await useDeviceFiles(page);
  await page.goto(`${basePath}/`);
  const newDiagramDialog = page.getByRole("dialog", { name: "New diagram" });
  const preferencesDialog = page.getByRole("dialog", { name: "Preferences" });
  const place = preferencesDialog.getByLabel("New diagrams are saved", { exact: true });
  const descriptions = [
    { place: "browser", text: "An empty diagram, saved in this browser right away." },
    { place: "device", text: "An empty diagram, saved as a file in a folder you choose next." },
    { place: "later", text: "An empty diagram, kept as a recovery draft until you save it." },
  ];
  for (const description of descriptions) {
    await page.getByRole("button", { name: "Preferences", exact: true }).click();
    await place.selectOption(description.place);
    await preferencesDialog.getByRole("button", { name: "Done" }).click();
    await expect(preferencesDialog).toBeHidden();

    await page.getByRole("button", { name: "New diagram" }).click();
    await expect(newDiagramDialog).toContainText(description.text);
    await newDiagramDialog.getByRole("button", { name: "Cancel" }).click();
    await expect(newDiagramDialog).toBeHidden();
  }
});
