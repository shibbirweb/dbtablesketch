// Steps of the docs view's tests (DC-01), shared by its specs: the online shop's docs on both sides,
// the design preview's and those of a diagram saved in this browser.
import { readFileSync } from "node:fs";

import type { Diagram } from "@dbtablesketch/core-protocol";
import { expect, type Page } from "@playwright/test";

import { basePath } from "../../playwright.config";
import { browserDatabaseVersion, storeNames } from "../../src/lib/storage/browser-database.ts";

import { staticBuildDiagrams } from "./browser-diagrams";
import type { Side } from "./canvas-behavior-pages";

export const onlineShopDiagram = JSON.parse(
  readFileSync(new URL("../design-parity/fixtures/online-shop.dbts.json", import.meta.url), "utf8"),
) as Diagram;

export const docsAddress = (diagramId: string) => `${basePath}/d/${diagramId}/docs`;
export const docsTable = (page: Page, tableId: string) =>
  page.locator(`[data-docs-table="${tableId}"]`);
export const tableListButton = (page: Page) =>
  page.getByRole("banner").getByRole("button", { name: "Tables" });
export const tableList = (page: Page) =>
  page.getByRole("navigation", { name: "Tables in this diagram" });

/** Saves a document in the page's browser storage as the app does; the page must be on the app. */
export async function saveDocumentInBrowser(page: Page, diagram: Diagram): Promise<void> {
  await page.evaluate(
    async ({ databaseName, databaseVersion, names, summary, documentText }) => {
      const database = await new Promise<IDBDatabase>((resolve, reject) => {
        const request = indexedDB.open(databaseName, databaseVersion);
        request.onsuccess = () => resolve(request.result);
        request.onerror = () => reject(request.error);
      });
      const transaction = database.transaction(
        [names.diagramSummaries, names.diagramDocuments],
        "readwrite",
      );
      transaction.objectStore(names.diagramSummaries).put(summary);
      transaction
        .objectStore(names.diagramDocuments)
        .put(new TextEncoder().encode(documentText).buffer, summary.id);
      await new Promise<void>((resolve, reject) => {
        transaction.oncomplete = () => resolve();
        transaction.onerror = () => reject(transaction.error);
      });
      database.close();
    },
    {
      databaseName: staticBuildDiagrams.databaseName,
      databaseVersion: browserDatabaseVersion,
      names: storeNames,
      summary: {
        id: diagram.id,
        name: diagram.name,
        dialect: diagram.dialect,
        tableCount: diagram.schema.tables.length,
        savedAt: new Date().toISOString(),
      },
      documentText: JSON.stringify(diagram),
    },
  );
}

/** Opens the docs of a diagram saved in this browser. */
export async function openSavedDocs(page: Page, diagram: Diagram): Promise<void> {
  await page.goto(staticBuildDiagrams.listAddress);
  await expect(page.getByText("No diagrams in this browser yet")).toBeVisible();
  await saveDocumentInBrowser(page, diagram);
  await page.goto(docsAddress(diagram.id));
  await expect(page.getByRole("heading", { level: 1, name: diagram.name })).toBeVisible();
}

/** Opens the online shop's docs on one side; returns their address. */
export async function openOnlineShopDocs(page: Page, side: Side): Promise<string> {
  if (side === "real") {
    await openSavedDocs(page, onlineShopDiagram);
    return docsAddress(onlineShopDiagram.id);
  }
  await page.goto(docsAddress("online-shop"));
  await expect(page.getByRole("heading", { level: 1, name: "Online shop" })).toBeVisible();
  return docsAddress("online-shop");
}
