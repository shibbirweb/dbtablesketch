// The docs' overview (DC-01) in the static build, of the design preview's sample and of a diagram
// saved in this browser.
import AxeBuilder from "@axe-core/playwright";
import type { Diagram } from "@dbtablesketch/core-protocol";
import { expect, test, type Page } from "@playwright/test";

import { appOrigin, basePath } from "../../playwright.config";

import { sides, tableNames } from "./canvas-behavior-pages";
import {
  blogFile,
  blogId,
  openBlogFromTheList,
  renameDiagram,
  saveInBrowser,
  withoutFileSystemAccess,
} from "./diagram-files";
import {
  docsAddress,
  docsTable,
  onlineShopDiagram,
  openOnlineShopDocs,
  openSavedDocs,
  tableList,
  tableListButton,
} from "./docs-pages";
import { autosaveOffStorageState } from "./first-visit-answered";
import { readWholeBrowserStorage } from "./version-pages";

// Edits stay unsaved until the test saves.
test.use({ storageState: autosaveOffStorageState(appOrigin) });

for (const side of sides) {
  test(`DC-01.1 the overview says what the diagram has and lists its tables by group, ${side}`, async ({
    page,
  }) => {
    const address = await openOnlineShopDocs(page, side);
    await expect(page).toHaveTitle("Online shop docs | DBTableSketch");
    await expect(page.getByRole("list", { name: "What the diagram has" })).toHaveText(
      /PostgreSQL\s*17 tables\s*79 columns\s*14 relationships/,
    );
    await expect(page.locator("[data-docs-group]")).toHaveText([
      "Accounts",
      "Sales",
      "Catalog",
      "Marketing",
      "Fulfillment",
      "Supply",
      "No group",
    ]);
    await expect(page.locator("[data-docs-schema]")).toHaveCount(0);
    await expect(page.locator("[data-docs-table]")).toHaveCount(17);
    await expect(docsTable(page, "users").locator("[data-docs-summary]")).toHaveText(
      "People who can sign in and order",
    );
    await expect(docsTable(page, "users").getByRole("link", { name: "users" })).toHaveAttribute(
      "href",
      `${address}/users`,
    );
    await expect(tableList(page).getByRole("link")).toHaveCount(17);
    await expect(page.getByRole("link", { name: "Back to diagram" })).toHaveAttribute(
      "href",
      address.replace(/\/docs$/, ""),
    );
  });

  test(`DC-01.1 nothing in the docs can be edited or saved, ${side}`, async ({ page }) => {
    await openOnlineShopDocs(page, side);
    await expect(
      page.locator("input, textarea, select, [contenteditable], [role=textbox]"),
    ).toHaveCount(0);
    await expect(page.getByRole("button", { name: /save/i })).toHaveCount(0);
  });

  test(`DC-01.2 each enum lists its values and the columns that use it, ${side}`, async ({
    page,
  }) => {
    const address = await openOnlineShopDocs(page, side);
    const namedEnums = page.locator("[data-docs-enum]");
    await expect(namedEnums.getByRole("heading")).toHaveText([
      "fulfillment_status",
      "payment_method",
      "coupon_kind",
    ]);
    await expect(
      page.getByRole("list", { name: "Values of payment_method" }).getByRole("listitem"),
    ).toHaveText(["card", "bank_transfer", "wallet"]);
    await expect(namedEnums.nth(2)).toContainText("No values yet.");
    const { tables, enums } = onlineShopDiagram.schema;
    for (const [position, { id }] of enums.entries()) {
      const usedBy = tables.flatMap((table) =>
        table.columns
          .filter(({ type }) => "enum_id" in type && type.enum_id === id)
          .map((column) => ({ table: table.name, column: column.name })),
      );
      const links = namedEnums.nth(position).locator("[data-docs-used-by]").getByRole("link");
      await expect(links).toHaveText(usedBy.map(({ table, column }) => `${table}.${column}`));
      for (const [linkPosition, { table, column }] of usedBy.entries()) {
        await expect(links.nth(linkPosition)).toHaveAttribute(
          "href",
          `${address}/${table}#column-${column}`,
        );
      }
    }
  });

  test(`DC-01.1 on a phone the list of tables is behind a button, ${side}`, async ({ page }) => {
    await page.setViewportSize({ width: 360, height: 740 });
    await openOnlineShopDocs(page, side);
    await expect(tableList(page)).toBeHidden();
    await tableListButton(page).click();
    await expect(tableList(page)).toBeVisible();
    await expect(tableListButton(page)).toHaveAttribute("aria-expanded", "true");
    await tableListButton(page).click();
    await expect(tableList(page)).toBeHidden();
    const overflow = await page.evaluate(
      () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
    );
    expect(overflow).toBe(0);
  });

  for (const width of [1280, 360]) {
    test(`TH-04.4 DC-01.1 axe finds nothing on the overview, ${side}, ${width} px wide`, async ({
      page,
    }) => {
      await page.setViewportSize({ width, height: 800 });
      await openOnlineShopDocs(page, side);
      if (width === 360) {
        await tableListButton(page).click();
      }
      for (const colorScheme of ["light", "dark"] as const) {
        await page.emulateMedia({ colorScheme });
        const results = await new AxeBuilder({ page }).analyze();
        expect(results.violations, `${colorScheme}, ${width} px`).toEqual([]);
      }
    });
  }
}

test("DC-01.1 tables come by schema first in a diagram with schemas", async ({ page }) => {
  const diagram = structuredClone(onlineShopDiagram);
  diagram.schema.schemas = [{ id: "schema-core", name: "core", comment: "" }];
  diagram.schema.tables[0]!.schema_id = "schema-core";
  await openSavedDocs(page, diagram);
  await expect(page.locator("[data-docs-schema]")).toHaveText(["public", "core"]);
  await expect(docsTable(page, "users").getByRole("link")).toHaveText("core.users");
  await expect(docsTable(page, "users").getByRole("link")).toHaveAttribute(
    "href",
    `${docsAddress(diagram.id)}/core/users`,
  );
});

test("DC-01.2 a diagram without enums has no Enums section", async ({ page }) => {
  await page.goto(docsAddress("blog"));
  await expect(page.getByRole("heading", { name: "Tables", exact: true })).toBeVisible();
  await expect(page.getByRole("heading", { name: "Enums" })).toHaveCount(0);
});

test("DC-01.1 names and comments are shown as they are written", async ({ page }) => {
  const diagram: Diagram = structuredClone(onlineShopDiagram);
  const [table] = diagram.schema.tables;
  table!.name = "<b>a/b</b>";
  table!.comment = "<img src=x onerror=\"document.title='ran'\"> **bold**\nSecond line";
  await openSavedDocs(page, diagram);
  await expect(docsTable(page, "users").getByRole("link")).toHaveText("<b>a/b</b>");
  await expect(docsTable(page, "users").locator("[data-docs-summary]")).toHaveText(
    "<img src=x onerror=\"document.title='ran'\"> **bold**",
  );
  await expect(page).toHaveTitle("Online shop docs | DBTableSketch");
});

test("DC-01.4 the docs show the saved diagram and take nothing from the editor beside them", async ({
  page,
}) => {
  await withoutFileSystemAccess(page);
  await openBlogFromTheList(page);
  await saveInBrowser(page);
  // The editor saves its view shortly after it stops moving.
  await expect
    .poll(() =>
      page.evaluate((key) => localStorage.getItem(key), `dbtablesketch.viewport.${blogId}`),
    )
    .not.toBeNull();
  const blogHeading = (docsPage: Page, diagramName: string) =>
    docsPage.getByRole("heading", { level: 1, name: diagramName, exact: true });
  const storageBefore = await readWholeBrowserStorage(page);
  const docsPage = await page.context().newPage();
  await docsPage.goto(docsAddress(blogId));
  await expect(blogHeading(docsPage, "Blog")).toBeVisible();
  await expect(docsPage.getByTestId("read-only-banner")).toHaveCount(0);
  expect(await readWholeBrowserStorage(page)).toBe(storageBefore);

  // The editor still edits; the docs have the change once it is saved, and not before.
  await page.bringToFront();
  await expect(page.getByTestId("read-only-banner")).toHaveCount(0);
  await renameDiagram(page, "Company blog");
  await docsPage.reload();
  await expect(blogHeading(docsPage, "Blog")).toBeVisible();
  await saveInBrowser(page);
  await expect(page.getByTestId("saved-state")).toHaveText("saved now · in this browser");
  await docsPage.reload();
  await expect(blogHeading(docsPage, "Company blog")).toBeVisible();
  await expect(page.getByTestId("read-only-banner")).toHaveCount(0);
});

test("DC-01.5 a diagram this browser does not hold says so, with Open file and the list", async ({
  page,
}) => {
  await withoutFileSystemAccess(page);
  await page.goto(docsAddress(blogId));
  await expect(page.getByTestId("editor-problem")).toHaveText(
    "This diagram is not in this browser.",
  );
  await expect(page.getByRole("link", { name: "Back to your diagrams" })).toHaveAttribute(
    "href",
    `${basePath}/`,
  );
  const choosing = page.waitForEvent("filechooser");
  await page.getByRole("button", { name: "Open file" }).click();
  await (await choosing).setFiles(blogFile);
  await expect(page).toHaveURL(`${basePath}/d/${blogId}`);
  await expect(tableNames(page)).toHaveCount(2);
});
