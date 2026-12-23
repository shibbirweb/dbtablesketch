// Steps of the version history tests on the real editor (VH-01, VH-02), shared by the static and
// the server build: the History tab, its list, the Tag a version dialog, and the versions browser
// storage holds.
import { expect, type Page } from "@playwright/test";

import {
  browserDatabaseName,
  browserDatabaseVersion,
  storeNames,
} from "../../src/lib/storage/browser-database.ts";

import { boxOf, card, clickHeader, emptyCanvasPoint, header } from "./canvas-behavior-pages";
import { chooseFileMenuItem } from "./diagram-files";

export const historyTab = (page: Page) => page.getByRole("tabpanel", { name: "History" });
export const versionNames = (page: Page) => historyTab(page).locator("[data-version-name]");
export const versionRow = (page: Page, versionName: string) =>
  historyTab(page).getByRole("button", { name: new RegExp(`^${versionName}, tagged `) });
export const tagButton = (page: Page) =>
  historyTab(page).getByRole("button", { name: "Tag a version" });

export const tagDialog = (page: Page) => page.getByRole("dialog", { name: "Tag a version" });
export const tagDialogName = (page: Page) => tagDialog(page).getByLabel("Name");
export const tagDialogNote = (page: Page) => tagDialog(page).getByLabel("Note");
/** The dialog's own Tag button. */
export const confirmTag = (page: Page) =>
  tagDialog(page).getByRole("button", { name: "Tag", exact: true });

/** File > Version history: the right panel at its History tab. */
export async function openHistoryTab(page: Page): Promise<void> {
  await chooseFileMenuItem(page, "Version history");
  await expect(historyTab(page)).toBeVisible();
}

/** File > Tag a version, filled in and tagged; the dialog closes. */
export async function tagVersion(page: Page, versionName: string, note = ""): Promise<void> {
  await chooseFileMenuItem(page, "Tag a version");
  await tagDialogName(page).fill(versionName);
  await tagDialogNote(page).fill(note);
  await confirmTag(page).click();
  await expect(tagDialog(page)).toHaveCount(0);
}

/** Delete version in the version's menu, confirmed. */
export async function deleteVersion(page: Page, versionName: string): Promise<void> {
  await versionRow(page, versionName).press("Shift+F10");
  // What does not work yet, such as Compare with current, is not offered.
  await expect(page.getByRole("menuitem")).toHaveText([
    "Open preview",
    "Restore",
    "Delete version",
  ]);
  await page.getByRole("menuitem", { name: "Delete version" }).click();
  await page
    .getByRole("dialog", { name: `Delete version "${versionName}"?` })
    .getByRole("button", { name: "Delete version", exact: true })
    .click();
  await expect(page.getByRole("dialog")).toHaveCount(0);
}

export const restoreQuestion = (page: Page, versionName: string) =>
  page.getByRole("dialog", { name: `Restore ${versionName}?` });
export const tagCurrentFirst = (page: Page) =>
  page.getByRole("checkbox", { name: "Tag the current diagram first" });
/** The question's own Restore button. */
export const confirmRestore = (page: Page, versionName: string) =>
  restoreQuestion(page, versionName).getByRole("button", { name: "Restore" });

/** Restore in the version's menu: its question is open, with the box checked (VH-04.1). */
export async function askToRestoreVersion(page: Page, versionName: string): Promise<void> {
  await versionRow(page, versionName).press("Shift+F10");
  await page.getByRole("menuitem", { name: "Restore" }).click();
  await expect(restoreQuestion(page, versionName)).toContainText(
    "The diagram is replaced by this version.",
  );
  await expect(tagCurrentFirst(page)).toBeChecked();
}

/** Open preview in the version's menu (VH-03.1); returns the new tab, with its canvas drawn. */
export async function openVersionPreview(page: Page, versionName: string): Promise<Page> {
  await versionRow(page, versionName).press("Shift+F10");
  const opening = page.context().waitForEvent("page");
  await page.getByRole("menuitem", { name: "Open preview" }).click();
  const versionPage = await opening;
  await expectVersionPage(versionPage, versionName);
  return versionPage;
}

export const versionBar = (versionPage: Page) => versionPage.getByRole("banner");
export const drawnTables = (versionPage: Page) => versionPage.locator("[data-table-node]");
const selectedNodes = (versionPage: Page) => versionPage.locator(".svelte-flow__node.selected");

export async function expectVersionPage(versionPage: Page, versionName: string): Promise<void> {
  await expect(versionPage.getByTestId("version-title")).toHaveText(
    new RegExp(`^Version ${versionName}, tagged .*\\d`),
  );
  await expect(drawnTables(versionPage).first()).toBeVisible();
  await expect(versionPage.getByTestId("drawing-progress")).toHaveCount(0);
}

/** Pan, zoom, fit, the minimap and selection work on a version's page (VH-03.1). */
export async function expectVersionCanBeLookedAt(
  versionPage: Page,
  tableId: string,
): Promise<void> {
  // The view moves at once, without a glide to wait for.
  await versionPage.emulateMedia({ reducedMotion: "reduce" });
  const zoomLevel = versionPage.getByTestId("zoom-level");
  const table = card(versionPage, tableId);
  const controls = versionPage.getByRole("toolbar", { name: "Canvas controls" });
  await controls.getByRole("button", { name: "Fit to view" }).click();
  await clickHeader(versionPage, tableId);
  await expect(selectedNodes(versionPage)).toHaveCount(1);
  await versionPage.keyboard.press("Escape");
  await expect(selectedNodes(versionPage)).toHaveCount(0);

  await versionPage.keyboard.press("ControlOrMeta+0");
  await expect(zoomLevel).toContainText("100%");
  await versionPage.keyboard.press("-");
  await expect(zoomLevel).toContainText("90%");

  await expect(versionPage.locator("[data-minimap]")).toBeVisible();
  await versionPage.keyboard.press("Alt+m");
  await expect(versionPage.locator("[data-minimap]")).toHaveCount(0);

  await versionPage.keyboard.press("Shift+1");
  await expect(zoomLevel).not.toContainText("90%");
  const before = await boxOf(table);
  const start = await emptyCanvasPoint(versionPage);
  await versionPage.mouse.move(start.x, start.y);
  await versionPage.mouse.down();
  await versionPage.mouse.move(start.x + 60, start.y + 40, { steps: 5 });
  await versionPage.mouse.up();
  await expect.poll(async () => Math.round((await boxOf(table)).x - before.x)).toBe(60);
}

/** Where the second table is from the first, in screen pixels at the zoom they are drawn at. */
async function tableOffset(versionPage: Page, tableIds: [string, string]) {
  const [first, second] = [
    await boxOf(card(versionPage, tableIds[0])),
    await boxOf(card(versionPage, tableIds[1])),
  ];
  return { x: Math.round(second.x - first.x), y: Math.round(second.y - first.y) };
}

/**
 * Everything that edits in the editor does nothing on a version's page (VH-03.1): dragging a
 * table, Delete, undo, the add keys, paste, save, a double-click and a right-click.
 */
export async function expectVersionCannotBeEdited(
  versionPage: Page,
  tableIds: [string, string],
): Promise<void> {
  await versionPage.emulateMedia({ reducedMotion: "reduce" });
  for (const editingRole of ["navigation", "textbox", "searchbox"] as const) {
    await expect(versionPage.getByRole(editingRole)).toHaveCount(0);
  }
  await expect(versionPage.getByRole("toolbar", { name: "Canvas tools" })).toHaveCount(0);
  await expect(versionPage.getByRole("button", { name: "Undo" })).toHaveCount(0);

  await versionPage.keyboard.press("Shift+1");
  const tableCount = await drawnTables(versionPage).count();
  const zoomLevel = await versionPage.getByTestId("zoom-level").textContent();
  const offset = await tableOffset(versionPage, tableIds);
  const headerBox = await boxOf(header(versionPage, tableIds[1]));
  const grip = { x: headerBox.x + 40, y: headerBox.y + headerBox.height / 2 };
  await versionPage.mouse.move(grip.x, grip.y);
  await versionPage.mouse.down();
  await versionPage.mouse.move(grip.x + 80, grip.y + 60, { steps: 6 });
  await versionPage.mouse.up();
  expect(await tableOffset(versionPage, tableIds)).toEqual(offset);

  await clickHeader(versionPage, tableIds[1]);
  await expect(selectedNodes(versionPage)).toHaveCount(1);
  for (const key of [
    "Delete",
    "Backspace",
    "ControlOrMeta+z",
    "ControlOrMeta+Shift+z",
    "ArrowRight",
    "ControlOrMeta+d",
    "ControlOrMeta+v",
    "ControlOrMeta+g",
    "ControlOrMeta+s",
    "t",
    "n",
    "F2",
  ]) {
    await versionPage.keyboard.press(key);
  }
  await header(versionPage, tableIds[1]).dblclick({ position: { x: 40, y: 12 } });
  const emptyPoint = await emptyCanvasPoint(versionPage);
  await versionPage.mouse.dblclick(emptyPoint.x, emptyPoint.y);
  await versionPage.mouse.click(emptyPoint.x, emptyPoint.y, { button: "right" });
  await expect(versionPage.getByRole("menu")).toHaveCount(0);
  await expect(versionPage.getByRole("dialog")).toHaveCount(0);
  await expect(versionPage.getByRole("textbox")).toHaveCount(0);
  await expect(versionPage.locator("[data-note-node] textarea")).toHaveCount(0);

  await expect(versionPage.getByTestId("zoom-level")).toHaveText(zoomLevel ?? "");
  await expect(drawnTables(versionPage)).toHaveCount(tableCount);
  expect(await tableOffset(versionPage, tableIds)).toEqual(offset);
}

/**
 * Everything this browser stores for the app, as text: local storage and every object store with
 * its keys, documents decoded.
 */
export async function readWholeBrowserStorage(page: Page): Promise<string> {
  return page.evaluate(
    async ({ databaseName, databaseVersion }) => {
      const resultOf = <Result>(request: IDBRequest<Result>) =>
        new Promise<Result>((resolve, reject) => {
          request.onsuccess = () => resolve(request.result);
          request.onerror = () => reject(request.error);
        });
      const database = await resultOf(indexedDB.open(databaseName, databaseVersion));
      const stores: Record<string, unknown> = {};
      for (const storeName of [...database.objectStoreNames].sort()) {
        const store = database.transaction(storeName).objectStore(storeName);
        const [keys, records] = await Promise.all([
          resultOf(store.getAllKeys()),
          resultOf(store.getAll()),
        ]);
        stores[storeName] = keys.map((key, position) => {
          const record: unknown = records[position];
          return [key, record instanceof ArrayBuffer ? new TextDecoder().decode(record) : record];
        });
      }
      database.close();
      return JSON.stringify({ local: Object.entries(localStorage).sort(), stores }, null, 2);
    },
    { databaseName: browserDatabaseName, databaseVersion: browserDatabaseVersion },
  );
}

/** Puts another document in a stored version, such as one a newer app wrote. */
export async function replaceVersionDocument(
  page: Page,
  versionId: string,
  documentText: string,
): Promise<void> {
  await page.evaluate(
    async ({ databaseName, databaseVersion, storeName, versionId, documentText }) => {
      const database = await new Promise<IDBDatabase>((resolve, reject) => {
        const request = indexedDB.open(databaseName, databaseVersion);
        request.onsuccess = () => resolve(request.result);
        request.onerror = () => reject(request.error);
      });
      const transaction = database.transaction(storeName, "readwrite");
      transaction
        .objectStore(storeName)
        .put(new TextEncoder().encode(documentText).buffer, versionId);
      await new Promise<void>((resolve, reject) => {
        transaction.oncomplete = () => resolve();
        transaction.onerror = () => reject(transaction.error);
      });
      database.close();
    },
    {
      databaseName: browserDatabaseName,
      databaseVersion: browserDatabaseVersion,
      storeName: storeNames.versionDocuments,
      versionId,
      documentText,
    },
  );
}

export type StoredVersion = {
  id: string;
  diagramId: string;
  name: string;
  note: string;
  author: string | null;
  documentText: string;
};

/** Every version in the page's browser storage, of any diagram, oldest first. */
export async function readStoredVersions(page: Page): Promise<StoredVersion[]> {
  return page.evaluate(
    async ({ databaseName, databaseVersion, versionsStore, documentsStore }) => {
      const resultOf = <Result>(request: IDBRequest<Result>) =>
        new Promise<Result>((resolve, reject) => {
          request.onsuccess = () => resolve(request.result);
          request.onerror = () => reject(request.error);
        });
      const database = await resultOf(indexedDB.open(databaseName, databaseVersion));
      const transaction = database.transaction([versionsStore, documentsStore]);
      const [versions, documentIds, documents] = await Promise.all([
        resultOf(transaction.objectStore(versionsStore).getAll()),
        resultOf(transaction.objectStore(documentsStore).getAllKeys()),
        resultOf(transaction.objectStore(documentsStore).getAll()),
      ]);
      database.close();
      if (documentIds.length !== versions.length) {
        throw new Error("A version and its document are not stored together");
      }
      return versions.map((version) => ({
        ...version,
        documentText: new TextDecoder().decode(documents[documentIds.indexOf(version.id)]),
      }));
    },
    {
      databaseName: browserDatabaseName,
      databaseVersion: browserDatabaseVersion,
      versionsStore: storeNames.diagramVersions,
      documentsStore: storeNames.versionDocuments,
    },
  );
}
