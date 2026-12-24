// A snapshot link from end to end on the static build (PG-07.1): the link itself holds the diagram,
// so neither a change of the original nor one of a copy is in it. The server build's playground has
// the same in tests/server/snapshot-whole.spec.ts.
import { expect, test } from "@playwright/test";

import { staticBuildDiagrams } from "./browser-diagrams";
import { allowClipboard, clipboardText } from "./manage-access-pages";
import { copyButton, openSnapshotDialog, snapshotDialog } from "./snapshot-link-pages";
import { drawClinic, drawTable, expectOnlyTables } from "./snapshot-whole-steps";

test.use({ viewport: { width: 1600, height: 1000 } });

test("PG-07.1 a drawn diagram is shared, and changes of it and of a copy leave the link's as it was", async ({
  page,
  browser,
}) => {
  await allowClipboard(page);
  await drawClinic(page, staticBuildDiagrams.listAddress);
  await openSnapshotDialog(page);
  await copyButton(page).click();
  await expect.poll(() => clipboardText(page)).toContain("#snapshot=");
  const link = await clipboardText(page);
  await page.keyboard.press("Escape");
  await expect(snapshotDialog(page)).toHaveCount(0);
  await drawTable(page, "invoices");

  // Another person's browser.
  const visitorContext = await browser.newContext();
  const copy = await visitorContext.newPage();
  await copy.goto(link);
  await expect(copy.getByTestId("editor-title")).toHaveText("Clinic");
  await expectOnlyTables(copy, ["patients"]);
  await drawTable(copy, "doctors");
  await expectOnlyTables(copy, ["patients", "doctors"]);
  await expectOnlyTables(page, ["patients", "invoices"]);

  const laterCopy = await visitorContext.newPage();
  await laterCopy.goto(link);
  await expectOnlyTables(laterCopy, ["patients"]);
  await visitorContext.close();
});
