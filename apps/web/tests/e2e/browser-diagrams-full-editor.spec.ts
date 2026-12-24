// The steps a server's playground repeats (PG-01.2, PG-01.3, PG-06.2), on the static build. Their
// twins on the playground are in tests/server/playground-full-editor.spec.ts.
import { expect, test } from "@playwright/test";

import { staticBuildDiagrams } from "./browser-diagrams";
import { openBlogFromTheList, withoutFileSystemAccess } from "./diagram-files";
import {
  answerTheFirstVisit,
  autosaveAnEdit,
  drawAndSave,
  expectImportedTablesSaved,
  githubFilesToImport,
  importAndExportSql,
  importFromEverySource,
  recoverAnUnsavedChange,
  saveAsDeviceAndBrowser,
  saveAsDownload,
  saveByHand,
} from "./full-editor-steps";
import { answerGithub, githubFilesHost } from "./import-github-pages";

test("PG-01.2 on the static build a relationship, undo, a column, a table and Save", async ({
  page,
}) => {
  await drawAndSave(page, staticBuildDiagrams);
});

test("PG-01.2 on the static build SQL goes in and out", async ({ page }) => {
  await importAndExportSql(page, staticBuildDiagrams);
});

test.describe("a browser that never answered", () => {
  test.use({ storageState: { cookies: [], origins: [] } });

  test("PG-01.3 on the static build the first visit asks where new diagrams are saved", async ({
    page,
  }) => {
    await answerTheFirstVisit(page, staticBuildDiagrams);
  });
});

test("PG-01.3 on the static build Save writes to this browser", async ({ page }) => {
  await saveByHand(page, staticBuildDiagrams);
});

test("PG-01.3 on the static build Save as writes to This device and Browser", async ({ page }) => {
  await saveAsDeviceAndBrowser(page, staticBuildDiagrams);
});

test("PG-01.3 on the static build Save as downloads", async ({ page }) => {
  await saveAsDownload(page, staticBuildDiagrams);
});

test("PG-01.3 on the static build an edit saves itself", async ({ page }) => {
  await autosaveAnEdit(page, staticBuildDiagrams);
});

test("PG-01.3 on the static build a change not saved is offered back", async ({ page }) => {
  await recoverAnUnsavedChange(page, staticBuildDiagrams);
});

test("PG-06.2 on the static build paste, upload and GitHub import with the rest of the network blocked", async ({
  page,
}) => {
  await answerGithub(page, githubFilesToImport);
  await withoutFileSystemAccess(page);
  await openBlogFromTheList(page);
  await expect(page.locator("html")).toHaveAttribute("data-app-code-prefetched", "true");
  const blockedAddresses: string[] = [];
  await page.route(
    (address) => address.protocol.startsWith("http") && address.host !== githubFilesHost,
    async (route) => {
      blockedAddresses.push(route.request().url());
      await route.abort();
    },
  );

  await importFromEverySource(page);
  await expectImportedTablesSaved(page, staticBuildDiagrams);
  expect(blockedAddresses).toEqual([]);
});
