// Puts diagrams into the app's IndexedDB the way BrowserStorage writes them, so end-to-end tests
// can start from saved diagrams. Uses the app's own database name, version and store names.
import { readFileSync } from "node:fs";

import type { Page } from "@playwright/test";

import { browserDatabaseVersion, storeNames } from "../../src/lib/storage/browser-database.ts";
import type { DiagramSummary } from "../../src/lib/storage/storage-adapter.ts";

import { staticBuildDiagrams } from "./browser-diagrams";

const blogFileText = readFileSync(
  new URL("../../../../packages/file-format/fixtures/valid/blog.dbts.json", import.meta.url),
  "utf8",
);

/** The blog fixture with another id and name, as a saved document's text. */
export function savedDocumentText(diagramId: string, diagramName: string): string {
  const document = JSON.parse(blogFileText) as Record<string, unknown>;
  return `${JSON.stringify({ ...document, id: diagramId, name: diagramName }, null, 2)}\n`;
}

/** An ISO date and time the given number of minutes before now. */
export function minutesAgo(minutes: number): string {
  return new Date(Date.now() - minutes * 60_000).toISOString();
}

/** Saves the diagrams in the page's browser storage; the page must be on the app. */
export async function saveDiagramsInBrowser(
  page: Page,
  diagrams: DiagramSummary[],
  { databaseName } = staticBuildDiagrams,
): Promise<void> {
  const records = diagrams.map((summary) => ({
    summary,
    documentText: savedDocumentText(summary.id, summary.name),
  }));
  await page.evaluate(
    async ({ databaseName, databaseVersion, names, records }) => {
      const database = await new Promise<IDBDatabase>((resolve, reject) => {
        const request = indexedDB.open(databaseName, databaseVersion);
        request.onsuccess = () => resolve(request.result);
        request.onerror = () => reject(request.error);
      });
      const transaction = database.transaction(
        [names.diagramSummaries, names.diagramDocuments],
        "readwrite",
      );
      for (const { summary, documentText } of records) {
        transaction.objectStore(names.diagramSummaries).put(summary);
        transaction
          .objectStore(names.diagramDocuments)
          .put(new TextEncoder().encode(documentText).buffer, summary.id);
      }
      await new Promise<void>((resolve, reject) => {
        transaction.oncomplete = () => resolve();
        transaction.onerror = () => reject(transaction.error);
      });
      database.close();
    },
    {
      databaseName,
      databaseVersion: browserDatabaseVersion,
      names: storeNames,
      records,
    },
  );
}

/** The text of a saved document, read straight from the page's browser storage. */
export async function readSavedDocumentText(
  page: Page,
  diagramId: string,
  { databaseName } = staticBuildDiagrams,
): Promise<string | null> {
  return page.evaluate(
    async ({ databaseName, databaseVersion, storeName, diagramId }) => {
      const database = await new Promise<IDBDatabase>((resolve, reject) => {
        const request = indexedDB.open(databaseName, databaseVersion);
        request.onsuccess = () => resolve(request.result);
        request.onerror = () => reject(request.error);
      });
      const bytes = await new Promise<ArrayBuffer | undefined>((resolve, reject) => {
        const request = database.transaction(storeName).objectStore(storeName).get(diagramId);
        request.onsuccess = () => resolve(request.result as ArrayBuffer | undefined);
        request.onerror = () => reject(request.error);
      });
      database.close();
      return bytes ? new TextDecoder().decode(bytes) : null;
    },
    {
      databaseName,
      databaseVersion: browserDatabaseVersion,
      storeName: storeNames.diagramDocuments,
      diagramId,
    },
  );
}

/** Whether the page's browser storage holds a recovery draft of the diagram (PG-08.3). */
export async function hasRecoveryDraft(
  page: Page,
  diagramId: string,
  { databaseName } = staticBuildDiagrams,
): Promise<boolean> {
  return page.evaluate(
    async ({ databaseName, databaseVersion, storeName, diagramId }) => {
      const database = await new Promise<IDBDatabase>((resolve, reject) => {
        const request = indexedDB.open(databaseName, databaseVersion);
        request.onsuccess = () => resolve(request.result);
        request.onerror = () => reject(request.error);
      });
      const draft = await new Promise<unknown>((resolve, reject) => {
        const request = database.transaction(storeName).objectStore(storeName).get(diagramId);
        request.onsuccess = () => resolve(request.result);
        request.onerror = () => reject(request.error);
      });
      database.close();
      return draft !== undefined;
    },
    {
      databaseName,
      databaseVersion: browserDatabaseVersion,
      storeName: storeNames.recoveryDrafts,
      diagramId,
    },
  );
}
