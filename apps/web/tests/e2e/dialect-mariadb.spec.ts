// MariaDB in the app (DB-02): a new diagram and a driver link can be MariaDB, the status bar's
// menu lists it, switching a MySQL diagram to MariaDB and back changes no column, and the import
// dialog names a MariaDB dump's dialect. The driver link and menu steps are those of
// dialect-criteria.spec.ts and dialect-change.spec.ts.
import { expect, test, type Page } from "@playwright/test";

import { basePath } from "../../playwright.config";

import { card, openSample, sides, waitUntilStill } from "./canvas-behavior-pages";
import { readFixture } from "./design-parity-pages";

test.use({ viewport: { width: 1600, height: 1000 } });

/** A short `mariadb-dump` file: its header is what names the database. */
const mariadbDumpSql = `-- MariaDB dump 10.20-12.3.4-MariaDB, for debian-linux-gnu (x86_64)
--
-- Host: localhost    Database: library
-- ------------------------------------------------------

CREATE TABLE \`library_members\` (
  \`id\` uuid NOT NULL DEFAULT uuid(),
  \`last_address\` inet6 DEFAULT NULL,
  PRIMARY KEY (\`id\`)
) ENGINE=InnoDB;
`;

const dialectMenuButton = (page: Page, dialectName: string) =>
  page.getByRole("button", { name: `Dialect: ${dialectName}. Change the dialect` });

const issuesPanel = (page: Page) => page.getByRole("complementary", { name: "Issues" });

/** Picks another dialect from the status bar's menu. */
async function switchDialect(page: Page, fromName: string, toName: string) {
  await dialectMenuButton(page, fromName).click();
  await page.getByRole("menuitemradio", { name: toName }).click();
  await expect(dialectMenuButton(page, toName)).toBeVisible();
  await expect(page.getByRole("menu")).toHaveCount(0);
  // Time for the canvas and the Issues panel to draw the switched diagram.
  await page.waitForTimeout(300);
}

/** Every column drawn on the canvas: its row's text and the tooltips that spell its attributes. */
async function drawnColumns(page: Page): Promise<Record<string, string[]>> {
  return page
    .locator("[data-table-node] [data-column-row]")
    .evaluateAll((rows) =>
      Object.fromEntries(
        rows.map((row) => [
          row.getAttribute("data-column-row") ?? "",
          [
            row.textContent ?? "",
            ...[...row.querySelectorAll("[title]")].map((part) => part.getAttribute("title") ?? ""),
          ],
        ]),
      ),
    );
}

test("DB-02.1 a new diagram can be MariaDB, and the status bar's menu lists it", async ({
  page,
}) => {
  await page.goto(`${basePath}/`);
  await page.getByRole("button", { name: "New diagram" }).click();
  const dialog = page.getByRole("dialog", { name: "New diagram" });
  await dialog.getByRole("textbox", { name: "Name" }).fill("Library");
  await dialog.getByRole("radio", { name: "MariaDB" }).check();
  await dialog.getByRole("button", { name: "Create" }).click();

  await expect(page.getByTestId("editor-title")).toHaveText("Library");
  await dialectMenuButton(page, "MariaDB").click();
  await expect(page.getByRole("menuitemradio")).toHaveText([
    "PostgreSQL",
    "MySQL",
    "MariaDB",
    "SQLite",
    "SQL Server",
  ]);
  await expect(page.getByRole("menuitemradio", { name: "MariaDB" })).toBeChecked();
  await page.keyboard.press("Escape");
  await expect(page.getByRole("menu")).toHaveCount(0);

  await page.getByRole("link", { name: "Back to your diagrams" }).click();
  const savedDiagrams = page.getByRole("list", { name: "Your diagrams" });
  await expect(savedDiagrams.getByRole("heading")).toHaveText(["Library"]);
  await expect(savedDiagrams).toContainText("MariaDB");
});

test("DB-02.2 ?driver=mariadb starts a new MariaDB diagram with MariaDB's types", async ({
  page,
}) => {
  await page.goto(`${basePath}/?driver=mariadb`);
  await expect(page).toHaveURL(new RegExp(`${basePath}/d/[^/?]+$`));
  await expect(dialectMenuButton(page, "MariaDB")).toBeVisible();
  await expect(page.getByText("is not a database DBTableSketch knows")).toHaveCount(0);

  // The editor of a new diagram loads in the background, so T is pressed again until it works.
  await expect(async () => {
    await page.locator("body").press("t");
    await expect(page.getByRole("textbox", { name: "Name", exact: true })).toBeFocused({
      timeout: 1000,
    });
  }).toPass({ timeout: 15_000 });

  const typeField = page.locator("[data-column-type]").first();
  const typeList = page.getByRole("listbox", { name: "Column types" });
  for (const typeText of ["uuid", "inet6"]) {
    await typeField.click();
    await typeField.fill(typeText);
    await expect(
      typeList.getByRole("option", { name: new RegExp(`^${typeText}`) }).first(),
    ).toBeVisible();
    await typeField.press("Tab");
    await expect(typeField).toHaveValue(typeText);
  }
  await expect(issuesPanel(page)).not.toContainText("unknown");
});

test("DB-02.4 switching a MySQL diagram to MariaDB and back keeps every column and lists no issue", async ({
  page,
}) => {
  // Wide enough for the whole blog between both panels: Fit to view stops at 45%, which would
  // leave the outer tables out of a narrower canvas.
  await page.setViewportSize({ width: 2200, height: 1200 });
  await openSample(page, "real", "blog");
  const issuesToggle = page.getByRole("button", { name: "Toggle the issues panel" });
  if ((await issuesToggle.getAttribute("aria-pressed")) !== "true") {
    await issuesToggle.click();
  }
  await expect(issuesPanel(page)).toBeVisible();
  const columnCount = readFixture("blog").diagram.schema.tables.reduce(
    (count, table) => count + table.columns.length,
    0,
  );
  // The canvas draws only the tables in view, so the whole blog is fitted into it.
  await page.keyboard.press("Shift+1");
  await waitUntilStill(card(page, "users"));
  await expect(page.locator("[data-table-node] [data-column-row]")).toHaveCount(columnCount);
  const columnsBefore = await drawnColumns(page);
  expect(JSON.stringify(columnsBefore)).toContain("unsigned");
  expect(JSON.stringify(columnsBefore)).toContain("tinyint(1)");

  await switchDialect(page, "MySQL", "MariaDB");
  await expect.poll(() => drawnColumns(page)).toEqual(columnsBefore);
  await expect(issuesPanel(page)).not.toContainText("changed from");

  await switchDialect(page, "MariaDB", "MySQL");
  await expect.poll(() => drawnColumns(page)).toEqual(columnsBefore);
  await expect(issuesPanel(page)).not.toContainText("changed from");
});

for (const side of sides) {
  test(`DB-02.3 the import dialog shows MariaDB as a MariaDB dump's dialect (${side})`, async ({
    page,
  }) => {
    await openSample(page, side);
    await page.keyboard.press("ControlOrMeta+i");
    const dialog = page.getByRole("dialog", { name: "Import" });
    await dialog.getByLabel("SQL, DBML, schema.rb or diagram file").fill(mariadbDumpSql);
    await dialog.getByRole("button", { name: "Read" }).click();
    await expect(dialog.locator("[data-import-counts]")).toHaveText(/^1 table, 2 columns/);

    const dialectSelect = dialog.getByRole("combobox", { name: /^SQL dialect/ });
    await expect(dialectSelect).toHaveValue("mariadb");
    await expect(dialectSelect.locator("option:checked")).toHaveText("MariaDB");
  });
}
