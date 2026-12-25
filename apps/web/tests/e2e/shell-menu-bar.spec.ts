// The menu bar (NV-05): File, Edit, View and Help with the listed items, every item showing its
// shortcut and disabled while it cannot run. Both pages draw the same menu component; the real
// page also has Select all, File > New diagram and Zoom to selection (D4, D5 of the plan).
import { readFileSync } from "node:fs";

import { expect, test, type Page } from "@playwright/test";

import { basePath } from "../../playwright.config";
import { clickHeader, openSample, sides } from "./canvas-behavior-pages";
import { withoutFileSystemAccess } from "./diagram-files";

const newerFileText = readFileSync(
  new URL(
    "../../../../packages/file-format/fixtures/newer/blog-version-9.dbts.json",
    import.meta.url,
  ),
  "utf8",
);

async function openMenu(page: Page, menuName: string): Promise<void> {
  await page
    .getByRole("navigation", { name: "Menu" })
    .getByRole("button", { name: menuName, exact: true })
    .click();
}

const menuItem = (page: Page, name: RegExp) => page.getByRole("menuitem", { name });

/** Ctrl on Linux and Windows, the command key on a Mac. */
const withModifier = (key: string) => new RegExp(`(Ctrl\\+|⌘)${key}$`);

for (const side of sides) {
  test(`NV-05.1 the File menu has New, Open, Import, Export, Save, Save as, Make a copy and Diagram settings (${side})`, async ({
    page,
  }) => {
    await openSample(page, side);
    await openMenu(page, "File");
    for (const name of [
      /^New diagram/,
      /^Open/,
      /^Import/,
      /^Export/,
      /^Save(?! as)/,
      /^Save as/,
      /^Make a copy/,
      /^Version history/,
      /^Diagram settings/,
    ]) {
      await expect(menuItem(page, name).first()).toBeVisible();
    }
    await menuItem(page, /^Open/).first().hover();
    await expect(menuItem(page, /^This device/)).toBeVisible();
    await expect(menuItem(page, /^Browser/)).toBeVisible();
    await page.keyboard.press("Escape");
  });

  test(`NV-05.1 the Edit menu has undo, redo, clipboard, group, search and delete (${side})`, async ({
    page,
  }) => {
    await openSample(page, side);
    await openMenu(page, "Edit");
    for (const name of [
      /^Undo/,
      /^Redo/,
      /^Cut/,
      /^Copy/,
      /^Paste/,
      /^Duplicate/,
      /^Group/,
      /^Search tables and columns/,
      /^Delete/,
    ]) {
      await expect(menuItem(page, name).first()).toBeVisible();
    }
    if (side === "real") {
      await expect(menuItem(page, /^Select all/)).toBeVisible();
    }
    await page.keyboard.press("Escape");
  });

  test(`NV-05.1 the View menu has zoom, fit, snap, fullscreen, panels and theme (${side})`, async ({
    page,
  }) => {
    await openSample(page, side);
    await openMenu(page, "View");
    for (const name of [
      /^Zoom in/,
      /^Zoom out/,
      /^Reset zoom to 100%/,
      /^Fit to view/,
      /^Turn off snap to grid/,
      /^Fullscreen/,
      /^Toggle the left panel/,
      /^Toggle the right panel/,
      /^Theme/,
    ]) {
      await expect(menuItem(page, name).first()).toBeVisible();
    }
    await menuItem(page, /^Theme/).hover();
    for (const themeName of ["System", "Light", "Dark"]) {
      await expect(page.getByRole("menuitemradio", { name: themeName })).toBeVisible();
    }
    await page.keyboard.press("Escape");
  });

  test(`NV-05.1 the Help menu has keyboard shortcuts, docs and about (${side})`, async ({
    page,
  }) => {
    await openSample(page, side);
    await openMenu(page, "Help");
    await expect(menuItem(page, /^Documentation/)).toBeVisible();
    await expect(menuItem(page, /^About/)).toBeVisible();
    await menuItem(page, /^Keyboard shortcuts/).click();
    const shortcutsSheet = page.getByRole("dialog", { name: "Keyboard shortcuts" });
    await expect(shortcutsSheet).toBeVisible();
    await expect(shortcutsSheet.getByRole("region", { name: "Code editor" })).toContainText(
      "Format the code",
    );
  });

  test(`NV-05.2 menu items show their shortcuts (${side})`, async ({ page }) => {
    await openSample(page, side);
    await openMenu(page, "Edit");
    await expect(menuItem(page, /^Undo/)).toContainText(withModifier("Z"));
    await expect(menuItem(page, /^Group/)).toContainText(withModifier("G"));
    await expect(menuItem(page, /^Search tables and columns/)).toContainText(withModifier("F"));
    await expect(menuItem(page, /^Delete/)).toContainText(/Delete|⌫/);
    await page.keyboard.press("Escape");

    await openMenu(page, "View");
    await expect(menuItem(page, /^Fit to view/)).toContainText(/Shift\+1|⇧1/);
    await expect(menuItem(page, /^Toggle the left panel/)).toContainText(/\\$/);
    await page.keyboard.press("Escape");

    await openMenu(page, "File");
    await expect(menuItem(page, /^Save(?! as)/)).toContainText(withModifier("S"));
    await expect(menuItem(page, /^Diagram settings/)).toContainText(withModifier(","));
    await page.keyboard.press("Escape");

    await openMenu(page, "Help");
    await expect(menuItem(page, /^Keyboard shortcuts/)).toContainText(withModifier("/"));
  });

  test(`NV-05.2 items are disabled until they can run (${side})`, async ({ page }) => {
    await openSample(page, side);
    await openMenu(page, "Edit");
    for (const name of [/^Undo/, /^Redo/, /^Cut/, /^Copy/, /^Duplicate/, /^Delete/, /^Group/]) {
      await expect(menuItem(page, name)).toBeDisabled();
    }
    await expect(menuItem(page, /^Add column/)).toBeDisabled();
    await page.keyboard.press("Escape");
    if (side === "real") {
      await openMenu(page, "View");
      await expect(menuItem(page, /^Zoom to selection/)).toBeDisabled();
      await page.keyboard.press("Escape");
    }

    await clickHeader(page, "audit_events");
    await openMenu(page, "Edit");
    for (const name of [/^Copy/, /^Delete/, /^Group/, /^Add column/]) {
      await expect(menuItem(page, name)).toBeEnabled();
    }
    await page.keyboard.press("Escape");

    await openMenu(page, "Edit");
    await menuItem(page, /^Duplicate/).click();
    await openMenu(page, "Edit");
    await expect(menuItem(page, /^Undo/)).toBeEnabled();
    await page.keyboard.press("Escape");
  });
}

test("NV-05.1 File > New diagram opens the diagram list with the New diagram dialog (real)", async ({
  page,
}) => {
  await openSample(page, "real");
  await openMenu(page, "File");
  await menuItem(page, /^New diagram/).click();
  await expect(page.getByRole("dialog", { name: "New diagram" })).toBeVisible();
  await expect(page).not.toHaveURL(/[?&]new\b/);
});

test("NV-05.2 a read-only diagram disables what would change it (real)", async ({ page }) => {
  const diagramId = (JSON.parse(newerFileText) as { id: string }).id;
  await withoutFileSystemAccess(page);
  await page.goto(`${basePath}/`);
  const chooser = page.waitForEvent("filechooser");
  await page.getByRole("button", { name: "Open file" }).click();
  await (
    await chooser
  ).setFiles({
    name: "blog.dbts.json",
    mimeType: "application/json",
    buffer: Buffer.from(newerFileText),
  });
  await expect(page).toHaveURL(new RegExp(`${basePath}/d/${diagramId}$`));
  await expect(page.locator("[data-table-node]").first()).toBeVisible();

  await page
    .locator("[data-table-node] .table-header")
    .first()
    .click({
      position: { x: 40, y: 12 },
    });
  await openMenu(page, "Edit");
  await expect(menuItem(page, /^Add table/)).toBeDisabled();
  await expect(menuItem(page, /^Paste/)).toBeDisabled();
  await expect(menuItem(page, /^Delete/)).toBeDisabled();
  await expect(menuItem(page, /^Copy/)).toBeEnabled();
  await page.keyboard.press("Escape");

  await openMenu(page, "File");
  await expect(menuItem(page, /^Save(?! as)/)).toBeDisabled();
  await expect(menuItem(page, /^Import/)).toBeDisabled();
});
