// Steps of the version history tests on the real editor (VH-01, VH-02), shared by the static and
// the server build: the History tab, its list, the Tag a version dialog, and the versions browser
// storage holds.
import { expect, type Page } from "@playwright/test";

import {
  browserDatabaseName,
  browserDatabaseVersion,
  storeNames,
} from "../../src/lib/storage/browser-database.ts";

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
  // What does not work yet, such as Restore, is not offered.
  await expect(page.getByRole("menuitem")).toHaveText(["Delete version"]);
  await page.getByRole("menuitem", { name: "Delete version" }).click();
  await page
    .getByRole("dialog", { name: `Delete version "${versionName}"?` })
    .getByRole("button", { name: "Delete version", exact: true })
    .click();
  await expect(page.getByRole("dialog")).toHaveCount(0);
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
