// The diagram size bound in the server build's editor (SV-05.8), against the real binary: a server
// started with a small DBTABLESKETCH_MAX_DIAGRAM_BYTES answers 413 diagram_too_large to a save over
// it, and the editor says so and keeps the changes.
import type { Response } from "@playwright/test";

import {
  onlineShopId,
  onlineShopText,
  openOnlineShopFromServer,
  storedDocument,
} from "./diagram-steps";
import { expect, test } from "./server-fixture";

const diagramTooLargeMessage = "This diagram is larger than this server takes.";
/** Room above the online shop document: a few new tables fit, then a save goes over. */
const roomAboveOnlineShopBytes = 3000;
const maxDiagramBytes = new TextEncoder().encode(onlineShopText).length + roomAboveOnlineShopBytes;
/** More tables than the room above the online shop can hold. */
const mostTablesToAdd = 40;

test.use({ serverSettings: { DBTABLESKETCH_MAX_DIAGRAM_BYTES: String(maxDiagramBytes) } });

function isOnlineShopSave(response: Response): boolean {
  return (
    response.request().method() === "PUT" &&
    response.url().includes(`/api/diagrams/${onlineShopId}?`)
  );
}

test("SV-05.8 a save over the server's bound says not saved with its message and keeps the changes", async ({
  page,
}) => {
  test.setTimeout(120_000);
  await openOnlineShopFromServer(page);
  const tables = page.locator("[data-table-node]");
  const toolbar = page.getByRole("toolbar", { name: "Canvas tools" });

  // Adds a table at a time and waits for its autosave, until one answers 413.
  let lastSavedRevision = 1;
  let tooLargeSave: Response | null = null;
  for (let addedTables = 0; addedTables < mostTablesToAdd && tooLargeSave === null; addedTables++) {
    const tablesBefore = await tables.count();
    const save = page.waitForResponse(isOnlineShopSave);
    await toolbar.getByRole("button", { name: "Table", exact: true }).click();
    await expect(tables).toHaveCount(tablesBefore + 1);
    // A new table opens its name for writing; Escape leaves the field.
    await page.keyboard.press("Escape");
    const answer = await save;
    if (answer.status() === 200) {
      lastSavedRevision = ((await answer.json()) as { revision: number }).revision;
      continue;
    }
    expect(answer.status()).toBe(413);
    tooLargeSave = answer;
  }
  expect(tooLargeSave, "a save goes over the bound").not.toBeNull();
  const tooLargeAnswer = (await tooLargeSave?.json()) as {
    error: { code: string; message: string };
  };
  expect(tooLargeAnswer.error).toEqual({
    code: "diagram_too_large",
    message: diagramTooLargeMessage,
  });

  // The status says why, and the edit is still in the editor.
  const status = page.getByTestId("saved-state");
  await expect(status).toHaveText("not saved");
  await expect(status).toHaveAttribute("title", diagramTooLargeMessage);
  const sentDocument = JSON.parse(tooLargeSave?.request().postData() ?? "{}") as {
    schema: { tables: unknown[] };
  };

  // The server still holds the last save that fit, with fewer tables than the editor has.
  const stored = await storedDocument(page);
  expect(stored.revision).toBe(lastSavedRevision);
  expect(stored.document.schema.tables.length).toBeLessThan(sentDocument.schema.tables.length);

  // Leaving the page asks first, since the changes are not saved (PG-08.4).
  const question = page.waitForEvent("dialog");
  await page.close({ runBeforeUnload: true });
  const dialog = await question;
  expect(dialog.type()).toBe("beforeunload");
  await dialog.dismiss();
});
