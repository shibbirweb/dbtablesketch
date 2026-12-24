// The playground's snapshot link and a snapshot's page in the design preview (PG-07.3, PG-07.5,
// PG-05.3). The server build runs the same steps in tests/server/playground-snapshots.spec.ts.
import { expect, test } from "@playwright/test";

import { basePath } from "../../playwright.config";
import { tableCount } from "./canvas-behavior-pages";
import {
  expectFitsAPhone,
  expectNoAxeViolationsInBothThemes,
  expectSharedShopIsReadOnly,
  expectSharedView,
  sharedMessage,
} from "./shared-view-pages";
import { createSnapshotLink, expectSnapshotBar, openCopyButton } from "./snapshot-view-pages";

const previewAddress = `${basePath}/design-preview/shared-view`;

test.use({ viewport: { width: 1600, height: 1000 } });

test("PG-07.3 the preview's playground has Create snapshot link, which leads to a snapshot's page", async ({
  page,
}) => {
  await page.goto(`${basePath}/d/online-shop?show=playground`);
  const link = await createSnapshotLink(page);
  expect(new URL(link).pathname).toBe(`${previewAddress}/snapshot`);
  await page.goto(link);
  await expectSharedView(page, "Online shop");
});

test("PG-07.5 the preview's snapshot is read-only and Open a copy makes an unsaved diagram", async ({
  page,
}) => {
  await page.goto(`${previewAddress}/snapshot`);
  await expectSharedView(page, "Online shop");
  await expectSnapshotBar(page);
  await expectSharedShopIsReadOnly(page);
  await openCopyButton(page).click();
  await expect(page).toHaveURL(new RegExp(`${basePath}/d/(?!online-shop)[^/?#]+$`));
  await expect(tableCount(page)).toContainText("17 tables");
  await expect(page.getByTestId("saved-state")).toHaveText("not saved yet");
});

test("PG-07.5 PG-05.3 the preview's snapshot fits a phone, and axe finds nothing on it or an expired one", async ({
  page,
}) => {
  await page.goto(`${previewAddress}/snapshot`);
  await expectSharedView(page, "Online shop");
  await expectNoAxeViolationsInBothThemes(page, "a snapshot");
  await expectFitsAPhone(page);
  await expect(openCopyButton(page)).toBeInViewport({ ratio: 1 });

  await page.goto(`${previewAddress}/snapshot-expired`);
  await expect(sharedMessage(page)).toHaveText("This snapshot link has expired.");
  await expectNoAxeViolationsInBothThemes(page, "an expired snapshot");
});
