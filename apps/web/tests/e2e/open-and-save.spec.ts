import { readFileSync } from "node:fs";

import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "@playwright/test";

import { basePath } from "../../playwright.config";
import { tableNames } from "./canvas-behavior-pages";
import {
  blogFile,
  blogFileText,
  chooseFileMenuItem,
  openFromThisDevice,
  dropFile,
  openBlogFromTheList,
  saveAsDialog,
  shopSqlFile,
  shopSqlText,
  withoutFileSystemAccess,
} from "./diagram-files";

/** File > Save as... with Download (PG-11.1); the downloaded file's name and text. */
async function downloadWithSaveAsAndRead(page: Page): Promise<{ fileName: string; text: string }> {
  const downloading = page.waitForEvent("download");
  await chooseFileMenuItem(page, "Save as");
  await saveAsDialog(page).getByText("Download", { exact: true }).click();
  await saveAsDialog(page).getByRole("button", { name: "Save", exact: true }).click();
  const download = await downloading;
  const path = await download.path();
  return { fileName: download.suggestedFilename(), text: readFileSync(path, "utf8") };
}

/** Chooses a place in the open Save as dialog and saves there. */
async function saveAsTo(page: Page, placeName: string) {
  await saveAsDialog(page).getByText(placeName, { exact: true }).click();
  await saveAsDialog(page).getByRole("button", { name: "Save", exact: true }).click();
  await expect(saveAsDialog(page)).toBeHidden();
}

test.describe("open and save", () => {
  test("PG-08.1 Save (Ctrl/Cmd+S) writes the diagram to browser storage; reloading and opening it from the list restores it exactly", async ({
    page,
  }) => {
    await withoutFileSystemAccess(page);
    await openBlogFromTheList(page);
    await expect(page.getByTestId("saved-state")).toHaveText("not saved yet");
    await expect(page.getByRole("contentinfo")).toContainText("2 tables");

    // A diagram opened from a file was never saved, so its first Save asks where (PG-11.3).
    await page.keyboard.press("ControlOrMeta+s");
    await expect(saveAsDialog(page)).toBeVisible();
    await saveAsTo(page, "Browser");
    await expect(page.getByText("Saved in this browser")).toBeVisible();
    await expect(page.getByTestId("saved-state")).toHaveText("saved now · in this browser");
    await page.keyboard.press("ControlOrMeta+s");
    await expect(page.getByText("Saved in this browser")).toHaveCount(2);

    await page.goto(`${basePath}/`);
    await page.reload();
    const list = page.getByRole("list", { name: "Your diagrams" });
    await expect(list.getByRole("article")).toContainText("PostgreSQL");
    await list.getByRole("link", { name: "Blog" }).click();
    await expect(page.getByTestId("editor-title")).toHaveText("Blog");

    const saved = await downloadWithSaveAsAndRead(page);
    expect(saved.text).toBe(blogFileText);
  });

  test("PG-09.1 the list's Open button, File > Open and dropping a file open a .dbts.json file", async ({
    page,
  }) => {
    await withoutFileSystemAccess(page);
    await openBlogFromTheList(page);

    const renamedFileText = blogFileText.replace('"name": "Blog"', '"name": "Blog from the menu"');
    const chooser = page.waitForEvent("filechooser");
    await openFromThisDevice(page);
    await (await chooser).setFiles({ ...blogFile, buffer: Buffer.from(renamedFileText) });
    await expect(page.getByTestId("editor-title")).toHaveText("Blog from the menu");

    await page.goto(`${basePath}/`);
    await dropFile(page, {
      name: "dropped.dbts.json",
      text: blogFileText.replace('"name": "Blog"', '"name": "Dropped blog"'),
    });
    await expect(page.getByTestId("editor-title")).toHaveText("Dropped blog");
  });

  test("PG-09.1 the list's Open button, File > Open and dropping a file open an .sql file as a new diagram", async ({
    page,
  }) => {
    await withoutFileSystemAccess(page);
    await page.goto(`${basePath}/`);
    const listChooser = page.waitForEvent("filechooser");
    await page.getByRole("button", { name: "Open file" }).click();
    await (await listChooser).setFiles(shopSqlFile);
    await expect(page.getByTestId("editor-title")).toHaveText("shop");
    await expect(tableNames(page).getByText("customers", { exact: true })).toBeVisible();
    await expect(page.getByRole("contentinfo")).toContainText("3 tables");
    await expect(page.getByText("Opened shop with 4 warnings")).toBeVisible();
    await expect(page.getByText("skipped CREATE VIEW")).toBeVisible();
    await expect(page.getByText("and 1 more")).toBeVisible();
    const shopUrl = page.url();

    // Save as writes a new .dbts.json, never over the .sql.
    const saved = await downloadWithSaveAsAndRead(page);
    expect(saved.fileName).toBe("shop.dbts.json");
    expect((JSON.parse(saved.text) as { name: string }).name).toBe("shop");

    const menuChooser = page.waitForEvent("filechooser");
    await openFromThisDevice(page);
    await (await menuChooser).setFiles({ ...shopSqlFile, name: "menu-shop.sql" });
    await expect(page.getByTestId("editor-title")).toHaveText("menu-shop");
    // Every SQL file becomes a diagram of its own, with a new id.
    expect(page.url()).not.toBe(shopUrl);

    await page.goto(`${basePath}/`);
    await dropFile(page, { name: "dropped-shop.sql", text: shopSqlText });
    await expect(page.getByTestId("editor-title")).toHaveText("dropped-shop");
  });

  test("a file that is not a diagram is refused with the reason", async ({ page }) => {
    await withoutFileSystemAccess(page);
    await page.goto(`${basePath}/`);
    await dropFile(page, { name: "notes.json", text: '{"hello": 1}' });
    await expect(page.getByText("The file could not be opened")).toBeVisible();
    await expect(page.getByText("not a DBTableSketch diagram")).toBeVisible();
    await expect(page).toHaveURL(new RegExp(`${basePath}/$`));
  });

  test("PG-09.2 Save as > Download downloads a .dbts.json file where the browser cannot write files", async ({
    page,
  }) => {
    await withoutFileSystemAccess(page);
    await openBlogFromTheList(page);
    const saved = await downloadWithSaveAsAndRead(page);
    expect(saved.fileName).toBe("Blog.dbts.json");
    expect(saved.text).toBe(blogFileText);
    await expect(page.getByText("Downloaded Blog.dbts.json")).toBeVisible();
  });

  test("PG-09.2 Save writes back to the opened file where the File System Access API exists", async ({
    page,
  }) => {
    // A stand-in for the browser's file picker and file handle, recording what is written.
    await page.addInitScript((fileText) => {
      const written: string[] = [];
      Object.assign(window, { writtenFileTexts: written });
      const handle = {
        kind: "file",
        name: "blog.dbts.json",
        // A fixed time, as a file nobody else changes reports it (PG-09.7).
        getFile: async () =>
          new File([fileText], "blog.dbts.json", { type: "application/json", lastModified: 1_000 }),
        queryPermission: async () => "granted",
        requestPermission: async () => "granted",
        createWritable: async () => {
          const parts: string[] = [];
          return {
            write: async (bytes: ArrayBuffer) => {
              parts.push(new TextDecoder().decode(bytes));
            },
            close: async () => {
              written.push(parts.join(""));
            },
            abort: async () => undefined,
          };
        },
      };
      Object.defineProperty(window, "showOpenFilePicker", {
        value: async () => [handle],
        configurable: true,
      });
    }, blogFileText);

    await page.goto(`${basePath}/`);
    await page.getByRole("button", { name: "Open file" }).click();
    await expect(page.getByTestId("editor-title")).toHaveText("Blog");

    await page.keyboard.press("ControlOrMeta+s");
    await expect(page.getByText("Saved to blog.dbts.json")).toBeVisible();
    const written = await page.evaluate(
      () => (window as unknown as { writtenFileTexts: string[] }).writtenFileTexts,
    );
    expect(written).toEqual([blogFileText]);
  });

  test("PG-09.3 saving an unchanged diagram to a file twice gives identical, pretty-printed files", async ({
    page,
  }) => {
    await withoutFileSystemAccess(page);
    await openBlogFromTheList(page);
    const first = await downloadWithSaveAsAndRead(page);
    const second = await downloadWithSaveAsAndRead(page);
    expect(second.text).toBe(first.text);
    expect(first.text).toMatch(/^\{\n {2}"format": "dbtablesketch",\n {2}"format_version": 5,\n/);
    expect(first.text.endsWith("}\n")).toBe(true);
  });

  test("PG-08.5 when browser storage is blocked, Save says so and offers Save as", async ({
    page,
  }) => {
    await withoutFileSystemAccess(page);
    await page.addInitScript(() => {
      Object.defineProperty(window, "indexedDB", { value: undefined, configurable: true });
    });
    await openBlogFromTheList(page);

    await page.keyboard.press("ControlOrMeta+s");
    await saveAsTo(page, "Browser");
    await expect(page.getByText("The diagram was not saved")).toBeVisible();
    await expect(page.getByText("does not let DBTableSketch store anything")).toBeVisible();
    await expect(page.getByTestId("saved-state")).toHaveText("not saved yet");

    // Download still gives the file, though the browser keeps no copy.
    const downloading = page.waitForEvent("download");
    await page.getByRole("button", { name: "Save as..." }).click();
    await saveAsTo(page, "Download");
    const download = await downloading;
    expect(readFileSync(await download.path(), "utf8")).toBe(blogFileText);
    await expect(
      page.getByText("Downloaded Blog.dbts.json, but this browser did not keep a copy"),
    ).toBeVisible();
  });

  test("TH-04.4 axe finds no accessibility violations on an opened diagram and the not-found page, in light and dark", async ({
    page,
  }) => {
    await withoutFileSystemAccess(page);
    for (const colorScheme of ["light", "dark"] as const) {
      await page.emulateMedia({ colorScheme });
      await openBlogFromTheList(page);
      await expect(page.locator(".svelte-flow__node").first()).toBeVisible();
      const editorResults = await new AxeBuilder({ page }).analyze();
      expect(editorResults.violations, JSON.stringify(editorResults.violations, null, 2)).toEqual(
        [],
      );

      await page.goto(`${basePath}/d/not-a-saved-diagram`);
      await expect(page.getByTestId("editor-problem")).toBeVisible();
      const problemResults = await new AxeBuilder({ page }).analyze();
      expect(problemResults.violations, JSON.stringify(problemResults.violations, null, 2)).toEqual(
        [],
      );
    }
  });

  test("a diagram that is not saved in this browser says so", async ({ page }) => {
    await page.goto(`${basePath}/d/not-a-saved-diagram`);
    await expect(page.getByTestId("editor-problem")).toHaveText(
      "This diagram is not in this browser",
    );
    await page.getByRole("link", { name: "Back to your diagrams" }).click();
    await expect(page.getByRole("heading", { level: 1, name: "Your diagrams" })).toBeVisible();
  });
});
