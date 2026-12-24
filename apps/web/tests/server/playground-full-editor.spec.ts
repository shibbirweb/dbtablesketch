// The playground's editor does what the static build's does (PG-01.2, PG-01.3, PG-06.1): the steps
// of tests/e2e/browser-diagrams-full-editor.spec.ts on /draw, signed out, against the real binary.
import { playgroundDiagrams } from "../e2e/browser-diagrams";
import { openBlogFromTheList, withoutFileSystemAccess } from "../e2e/diagram-files";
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
} from "../e2e/full-editor-steps";
import { answerGithub, githubFilesHost } from "../e2e/import-github-pages";
import { setUpThroughApi } from "./account-steps";
import { recordRequests, unexpectedRequests } from "./playground-pages";
import { expect, test } from "./server-fixture";

// The admin's cookie is the `request` fixture's own, so the page stays signed out.
test.beforeEach(async ({ request }) => {
  await setUpThroughApi(request);
});

test("PG-01.2 on /draw a relationship, undo, a column, a table and Save", async ({ page }) => {
  await drawAndSave(page, playgroundDiagrams);
});

test("PG-01.2 on /draw SQL goes in and out", async ({ page }) => {
  await importAndExportSql(page, playgroundDiagrams);
});

test.describe("a browser that never answered", () => {
  test.use({ storageState: { cookies: [], origins: [] } });

  test("PG-01.3 on /draw the first visit asks where new diagrams are saved", async ({ page }) => {
    await answerTheFirstVisit(page, playgroundDiagrams);
  });
});

test("PG-01.3 on /draw Save writes to this browser", async ({ page }) => {
  await saveByHand(page, playgroundDiagrams);
});

test("PG-01.3 on /draw Save as writes to This device and Browser", async ({ page }) => {
  await saveAsDeviceAndBrowser(page, playgroundDiagrams);
});

test("PG-01.3 on /draw Save as downloads", async ({ page }) => {
  await saveAsDownload(page, playgroundDiagrams);
});

test("PG-01.3 on /draw an edit saves itself", async ({ page }) => {
  await autosaveAnEdit(page, playgroundDiagrams);
});

test("PG-01.3 on /draw a change not saved is offered back", async ({ page }) => {
  await recoverAnUnsavedChange(page, playgroundDiagrams);
});

test("PG-06.1 on /draw paste, upload and GitHub import signed out, and the server is asked nothing", async ({
  page,
  server,
}) => {
  const requests = recordRequests(page);
  await answerGithub(page, githubFilesToImport);
  await withoutFileSystemAccess(page);
  await openBlogFromTheList(page, playgroundDiagrams);

  await importFromEverySource(page);
  await expectImportedTablesSaved(page, playgroundDiagrams);
  // The browser asks GitHub itself (IM-16.3); everything else is the app's files.
  const requestsNotToGithub = requests.filter(
    (sent) => new URL(sent.url()).host !== githubFilesHost,
  );
  expect(unexpectedRequests(requestsNotToGithub, server.origin)).toEqual([]);
});
