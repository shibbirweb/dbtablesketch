// Steps of the playground's snapshot links (PG-07.3, PG-07.5), shared by the design preview and the
// server build.
import { expect, type Page } from "@playwright/test";

import { openSnapshotDialog, snapshotDialog, snapshotLinkField } from "./snapshot-link-pages";

export const createLinkButton = (page: Page) =>
  snapshotDialog(page).getByRole("button", { name: "Create snapshot link" });
export const openCopyButton = (page: Page) => page.getByRole("button", { name: "Open a copy" });
export const snapshotBar = (page: Page) => page.getByRole("banner", { name: "Diagram snapshot" });

/** Share, Create snapshot link: the link shows with the focus on it. Answers it. */
export async function createSnapshotLink(page: Page): Promise<string> {
  await openSnapshotDialog(page);
  await expect(snapshotLinkField(page)).toHaveCount(0);
  await createLinkButton(page).click();
  await expect(snapshotLinkField(page)).toBeFocused();
  await expect(createLinkButton(page)).toHaveCount(0);
  return snapshotLinkField(page).inputValue();
}

/** The bar says when the snapshot was taken, and has Open a copy as its only button. */
export async function expectSnapshotBar(page: Page): Promise<void> {
  await expect(snapshotBar(page)).toContainText("View only, taken");
  const takenAt = await snapshotBar(page).locator("time").getAttribute("datetime");
  expect(Math.abs(Date.now() - Date.parse(takenAt ?? ""))).toBeLessThan(10 * 60_000);
  await expect(snapshotBar(page).getByRole("button")).toHaveText(["Open a copy"]);
  await expect(snapshotBar(page).getByRole("link")).toHaveCount(0);
}
