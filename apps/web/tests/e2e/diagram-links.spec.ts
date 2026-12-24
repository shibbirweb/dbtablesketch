// Links that hold a schema on the static build (PG-04): `#ddl=`, `#dbml=`, `#gh=` and `#patch=`
// open a new diagram that nothing stores before Save. The test answers GitHub's addresses itself.
import { expect, test, type Page } from "@playwright/test";

import { basePath } from "../../playwright.config";
import {
  linkChanges,
  linkDbml,
  linkHash,
  linkMarker,
  linkSql,
  readBrowserStorageText,
  watchRequestTexts,
} from "./diagram-links-pages";
import { saveAsDialog } from "./diagram-files";
import {
  expectStep,
  expectTablesInStatusBar,
  importDialog,
  importReading,
  nextButton,
} from "./import-dialog-pages";
import { answerGithub } from "./import-github-pages";

test.use({ viewport: { width: 1600, height: 1000 } });

const editorAddress = new RegExp(`${basePath}/d/[^/?#]+$`);
const listAddress = new RegExp(`${basePath}/$`);

const dialectButton = (page: Page, dialectName: string) =>
  page.getByRole("button", { name: `Dialect: ${dialectName}. Change the dialect` });
const linkLog = (page: Page) => page.locator("[data-opened-link-log]");
const problemDialog = (page: Page) => page.locator("[data-link-problem-dialog]");
const problem = (page: Page) => page.locator("[data-link-problem]");

async function openLink(page: Page, addressEnd: string) {
  await page.goto(`${basePath}/${addressEnd}`);
}

async function expectOpened(page: Page, dialectName: string, tableTotal: number) {
  await expect(page).toHaveURL(editorAddress);
  await expect(dialectButton(page, dialectName)).toBeVisible();
  await expectTablesInStatusBar(page, tableTotal);
}

test("PG-04.1 #ddl= opens a new diagram in the detected dialect and says what it brought", async ({
  page,
}) => {
  await openLink(page, linkHash("ddl", linkSql));
  await expectOpened(page, "PostgreSQL", 2);
  await expect(page.getByTestId("editor-title")).toHaveText("Untitled diagram");
  await expect(page.getByText("Imported 2 tables")).toBeVisible();
  await expect(linkLog(page)).toHaveCount(0);
});

test("PG-04.1 ?driver= names the dialect and leaves the address", async ({ page }) => {
  const sql = "CREATE TABLE a (id int PRIMARY KEY); CREATE TABLE b (id int PRIMARY KEY);";
  await openLink(page, `?driver=mariadb${linkHash("ddl", sql)}`);
  await expectOpened(page, "MariaDB", 2);
});

test("PG-04.1 an unknown ?driver= is detected instead, with a notice", async ({ page }) => {
  await openLink(page, `?driver=oracle${linkHash("ddl", linkSql)}`);
  await expectOpened(page, "PostgreSQL", 2);
  await expect(page.getByText('"oracle" is not a database DBTableSketch knows')).toBeVisible();
});

test("PG-04.1 the import log shows skipped statements once", async ({ page }) => {
  await openLink(page, linkHash("ddl", `${linkSql}\nCREATE VIEW names AS SELECT id FROM posts;`));
  await expectOpened(page, "PostgreSQL", 2);
  await expect(linkLog(page).locator("[data-import-counts]")).toContainText("2 tables");
  await expect(linkLog(page).locator("[data-import-log]")).toContainText("CREATE VIEW names");
  await expect(linkLog(page).locator("[data-import-log]")).toContainText("Line 3");
  await linkLog(page).locator("[data-slot=dialog-footer]").getByRole("button").click();
  await expect(linkLog(page)).toHaveCount(0);
});

test("PG-04.2 #dbml= opens a new diagram in the dialect ?driver= names", async ({ page }) => {
  await openLink(page, `?driver=sqlite${linkHash("dbml", linkDbml)}`);
  await expectOpened(page, "SQLite", 2);
});

test("PG-04.2 #gh= opens a file on GitHub as a diagram named after it", async ({ page }) => {
  await answerGithub(page, { "octocat/shop/main/sql/shop.sql": linkSql });
  await openLink(page, linkHash("gh", "https://github.com/octocat/shop/blob/main/sql/shop.sql"));
  await expectOpened(page, "PostgreSQL", 2);
  await expect(page.getByTestId("editor-title")).toHaveText("shop");
});

test("PG-04.2 #gh= on a repository with several schema files lets the person pick one", async ({
  page,
}) => {
  await answerGithub(page, {
    "octocat/shop/HEAD/db/structure.sql": linkSql,
    "octocat/shop/HEAD/database/schema/pgsql-schema.sql": "CREATE TABLE other (id int);",
  });
  await openLink(page, `?driver=pgsql${linkHash("gh", "https://github.com/octocat/shop")}`);
  await expect(page).toHaveURL(editorAddress);
  const dialog = importDialog(page);
  await expectStep(dialog, "Source");
  await dialog.locator("[data-import-github-files]").getByText("db/structure.sql").click();
  await nextButton(dialog).click();
  await expectStep(dialog, "Options");
  await importReading(dialog);
  await expectOpened(page, "PostgreSQL", 2);
});

test("PG-04.2 PG-04.5 a GitHub address that cannot be read says why and opens nothing", async ({
  page,
}) => {
  await answerGithub(page, {});
  await openLink(page, linkHash("gh", "https://github.com/octocat/shop/blob/main/a.sql"));
  await expect(problem(page)).toContainText("GitHub has no such file");
  await expect(page).toHaveURL(listAddress);
});

test("PG-04.6 a GitHub file over the import limit is refused with its message", async ({
  page,
}) => {
  await answerGithub(page, {
    "octocat/shop/main/a.sql": "-".repeat(10 * 1024 * 1024 + 1),
  });
  await openLink(page, linkHash("gh", "https://github.com/octocat/shop/blob/main/a.sql"));
  await expect(problem(page)).toHaveText("The file is over the 10 MB import limit");
});

test("PG-04.3 PG-04.4 #patch= opens a new diagram with its changes, stored only by Save", async ({
  page,
}) => {
  const requestTexts = watchRequestTexts(page);
  await openLink(page, `?driver=pgsql${linkHash("patch", linkChanges)}`);
  await expectOpened(page, "PostgreSQL", 2);
  await expect(linkLog(page)).toHaveCount(0);
  await expect(importDialog(page)).toHaveCount(0);
  expect(await readBrowserStorageText(page)).not.toContain(linkMarker);
  expect(requestTexts.filter((text) => text.includes(linkMarker))).toEqual([]);

  await page.keyboard.press("ControlOrMeta+s");
  await saveAsDialog(page).getByText("Browser", { exact: true }).click();
  await saveAsDialog(page).getByRole("button", { name: "Save", exact: true }).click();
  await expect(saveAsDialog(page)).toBeHidden();
  await expect(page.getByTestId("saved-state")).toHaveText(/^saved/);
  expect(await readBrowserStorageText(page)).toContain(linkMarker);
});

test("PG-04.3 PG-04.5 a change that cannot be made is told by its place and opens nothing", async ({
  page,
}) => {
  const changes = {
    ops: [
      { op: "table.add", table: { id: "users", name: "users" } },
      { op: "column.add", table_id: "posts", column: { id: "title", name: "title" } },
    ],
  };
  await openLink(page, linkHash("patch", JSON.stringify(changes)));
  await expect(problem(page)).toHaveText("Change 2 could not be made: Table posts does not exist");
  await expect(page).toHaveURL(listAddress);
  await page.keyboard.press("Escape");
  await expect(problemDialog(page)).toHaveCount(0);
  await expect(page.getByText("No diagrams in this browser yet")).toBeVisible();
});

test("PG-04.3 PG-04.5 changes that are not JSON say so", async ({ page }) => {
  await openLink(page, linkHash("patch", '{ "ops": ['));
  await expect(problem(page)).toHaveText(/^The changes in this link are not valid JSON: /);
  await expect(page).toHaveURL(listAddress);
});

test("PG-04.4 PG-04.5 nothing is stored before Save, and a reload opens no second diagram", async ({
  page,
}) => {
  await openLink(page, linkHash("ddl", linkSql));
  await expectOpened(page, "PostgreSQL", 2);
  expect(await readBrowserStorageText(page)).not.toContain(linkMarker);

  await page.reload();
  await expect(page.getByText("This diagram is not in this browser")).toBeVisible();
  await openLink(page, "");
  await expect(page.getByText("No diagrams in this browser yet")).toBeVisible();
  await expect(page).toHaveURL(listAddress);
});

test("PG-04.4 Save asks where, and the saved diagram is on the list", async ({ page }) => {
  await openLink(page, linkHash("ddl", linkSql));
  await expectOpened(page, "PostgreSQL", 2);
  await page.keyboard.press("ControlOrMeta+s");
  await saveAsDialog(page).getByText("Browser", { exact: true }).click();
  await saveAsDialog(page).getByRole("button", { name: "Save", exact: true }).click();
  await expect(saveAsDialog(page)).toBeHidden();
  await expect(page.getByTestId("saved-state")).toHaveText(/^saved/);
  expect(await readBrowserStorageText(page)).toContain(linkMarker);
});

test("PG-04.5 text that cannot be read shows its line and column and creates no diagram", async ({
  page,
}) => {
  await openLink(page, linkHash("dbml", "Table users {\n  id int [pk\n}"));
  await expect(problem(page)).toHaveText(/^Line \d+, column \d+: /);
  await expect(page).toHaveURL(listAddress);
  await page.keyboard.press("Escape");
  await expect(problemDialog(page)).toHaveCount(0);
  await expect(page.getByText("No diagrams in this browser yet")).toBeVisible();
});

for (const hash of ["#other=x", "#ddl=x&dbml=y", "#ddl=%"]) {
  test(`PG-04.5 ${hash} is a link that cannot be opened`, async ({ page }) => {
    await openLink(page, hash);
    await expect(problem(page)).toHaveText("This link could not be opened.");
    await expect(page).toHaveURL(listAddress);
  });
}

test("PG-04.5 a hash changed while the list is open opens the link too", async ({ page }) => {
  await openLink(page, "");
  await expect(page.getByText("No diagrams in this browser yet")).toBeVisible();
  await page.evaluate(
    (hash) => {
      window.location.hash = hash;
    },
    linkHash("ddl", linkSql),
  );
  await expectOpened(page, "PostgreSQL", 2);
});

test("PG-04.6 the link's text is in no request", async ({ page }) => {
  const requestTexts = watchRequestTexts(page);
  await openLink(page, linkHash("ddl", linkSql));
  await expectOpened(page, "PostgreSQL", 2);
  expect(requestTexts.length).toBeGreaterThan(0);
  expect(requestTexts.filter((text) => text.includes(linkMarker))).toEqual([]);
});
