// A table's page in the docs (DC-02) and the links to its columns (DC-04) in the static build, of the
// design preview's sample and of a diagram saved in this browser.
import { readFileSync } from "node:fs";

import AxeBuilder from "@axe-core/playwright";
import type { Diagram } from "@dbtablesketch/core-protocol";
import { expect, test, type Page } from "@playwright/test";

import { appOrigin } from "../../playwright.config";

import { sides } from "./canvas-behavior-pages";
import {
  docsAddress,
  docsTable,
  onlineShopDiagram,
  openOnlineShopDocs,
  openSavedDocs,
  tableList,
} from "./docs-pages";
import { allowClipboard, clipboardText, toastText } from "./manage-access-pages";

const everyFieldDiagram = JSON.parse(
  readFileSync(
    new URL(
      "../../../../packages/file-format/fixtures/valid/every-field.dbts.json",
      import.meta.url,
    ),
    "utf8",
  ),
) as Diagram;

const pageHeading = (page: Page, name: string) =>
  page.getByRole("heading", { level: 1, name, exact: true });
/** A column's row, by the id its link leads to. */
const columnRow = (page: Page, columnName: string) => page.locator(`[id="column-${columnName}"]`);
const linkedRows = (page: Page) => page.locator("[data-docs-linked]");
const section = (page: Page, name: string) => page.getByRole("region", { name, exact: true });
const copyLinkButton = (page: Page, name: string) =>
  page.getByRole("button", { name: `Copy link to ${name}`, exact: true });

/** Whether a row is in the window and not behind the bar at its top. */
async function expectRowInSight(page: Page, columnName: string): Promise<void> {
  await expect(columnRow(page, columnName)).toBeInViewport({ ratio: 0.5 });
  // The router scrolls just after it shows the page.
  await expect
    .poll(async () => {
      const rowBox = await columnRow(page, columnName).boundingBox();
      const barBox = await page.getByRole("banner").boundingBox();
      return rowBox!.y >= barBox!.y + barBox!.height;
    })
    .toBe(true);
}

for (const side of sides) {
  test(`DC-02.1 a table's page shows its group, comment and columns in order, ${side}`, async ({
    page,
  }) => {
    const address = await openOnlineShopDocs(page, side);
    await docsTable(page, "users").getByRole("link", { name: "users" }).click();
    await expect(page).toHaveURL(`${address}/users`);
    await expect(pageHeading(page, "users")).toBeVisible();
    await expect(page).toHaveTitle("users | Online shop docs | DBTableSketch");
    await expect(page.locator("[data-docs-facts]")).toHaveText(/^\s*Group\s*Accounts\s*$/);
    await expect(page.locator("[data-docs-table-comment]")).toHaveText(
      "People who can sign in and order",
    );
    await expect(tableList(page).locator("[aria-current=page]")).toHaveText("users");

    const columns = page.getByRole("table", { name: "Columns" });
    await expect(columns.getByRole("columnheader")).toHaveText([
      "Name",
      "Link",
      "Type",
      "Nullable",
      "Default",
      "Key",
      "Attributes",
      "Comment",
    ]);
    await expect(columns.getByRole("rowheader")).toHaveText([
      "id",
      "email",
      "name",
      "phone",
      "created_at",
    ]);
    await expect(columnRow(page, "id").getByRole("cell")).toHaveText([
      "",
      "uuid",
      "No",
      "",
      "PK",
      "",
      "",
    ]);
    await expect(columnRow(page, "email").getByRole("cell")).toHaveText([
      "",
      "varchar(255)",
      "No",
      "",
      "UK",
      "",
      "Used to sign in; stored lowercase",
    ]);
    await expect(columnRow(page, "phone").getByRole("cell").nth(2)).toHaveText("Yes");
  });

  test(`DC-02.2 indexes and checks are listed, and left out when there are none, ${side}`, async ({
    page,
  }) => {
    const address = await openOnlineShopDocs(page, side);
    await page.goto(`${address}/reviews`);
    await expect(section(page, "Indexes").locator("[data-docs-index]")).toHaveCount(1);
    await expect(section(page, "Indexes").getByRole("cell")).toHaveText([
      "generated",
      "product_id, user_id",
      "Unique",
      "",
    ]);
    await expect(section(page, "Checks")).toHaveCount(0);
    await page.goto(`${address}/users`);
    await expect(section(page, "Columns")).toBeVisible();
    await expect(section(page, "Indexes")).toHaveCount(0);
  });

  test(`DC-02.3 foreign keys are listed at both ends and lead to the other column, ${side}`, async ({
    page,
  }) => {
    const address = await openOnlineShopDocs(page, side);
    await page.goto(`${address}/shipments`);
    const references = section(page, "References").getByRole("listitem");
    await expect(references).toHaveCount(3);
    await expect(references.first()).toHaveText(
      /order_id → orders\.id\s*N:1 · on delete cascade · on update cascade/,
    );
    await expect(section(page, "Referenced by").getByRole("listitem")).toHaveText([
      /shipment_events\.shipment_id → id\s*N:1 · on delete cascade · on update default/,
    ]);

    await references.first().getByRole("link").click();
    await expect(page).toHaveURL(`${address}/orders#column-id`);
    await expect(pageHeading(page, "orders")).toBeVisible();
    await expect(linkedRows(page)).toHaveAttribute("id", "column-id");
    await expect(section(page, "References").getByRole("listitem")).toHaveText([
      /user_id → users\.id\s*N:1 · on delete restrict · on update default/,
    ]);

    // The other way around, from the key's own cell.
    await columnRow(page, "user_id").getByRole("link", { name: "FK to users.id" }).click();
    await expect(page).toHaveURL(`${address}/users#column-id`);
    await section(page, "Referenced by").getByRole("link", { name: "orders.user_id" }).click();
    await expect(page).toHaveURL(`${address}/orders#column-user_id`);
    await expect(linkedRows(page)).toHaveAttribute("id", "column-user_id");
  });

  test(`DC-02.4 an enum column lists the enum's values, ${side}`, async ({ page }) => {
    const address = await openOnlineShopDocs(page, side);
    await page.goto(`${address}/payments`);
    await expect(columnRow(page, "method").locator("[data-docs-type]")).toHaveText(
      "payment_method",
    );
    await expect(
      columnRow(page, "method")
        .getByRole("list", { name: "Values of method" })
        .getByRole("listitem"),
    ).toHaveText(["card", "bank_transfer", "wallet"]);
  });

  test(`DC-02.5 a table that is not in the diagram says so, with the search open and a link to the overview, ${side}`, async ({
    page,
  }) => {
    const address = await openOnlineShopDocs(page, side);
    await page.goto(`${address}/old%20orders#column-id`);
    await expect(pageHeading(page, "No table named `old orders` in this diagram.")).toBeVisible();
    // The search is open on the page itself, beside the link.
    const searchField = page.getByRole("combobox", { name: "Search tables and columns" });
    await expect(searchField).toBeFocused();
    await expect(page.getByRole("dialog")).toHaveCount(0);
    await searchField.fill("orders");
    await searchField.press("Enter");
    await expect(page).toHaveURL(`${address}/orders`);
    await expect(pageHeading(page, "orders")).toBeVisible();
    await page.goBack();
    await page.getByRole("link", { name: "All tables" }).click();
    await expect(page).toHaveURL(address);
    await expect(pageHeading(page, "Online shop")).toBeVisible();
  });

  test(`DC-04.1 Copy link shows on hover and focus and copies the address, ${side}`, async ({
    page,
  }) => {
    await allowClipboard(page);
    const address = await openOnlineShopDocs(page, side);
    await page.goto(`${address}/users`);
    const emailButton = copyLinkButton(page, "email");
    await expect(emailButton).toHaveCSS("opacity", "0");
    await columnRow(page, "email").hover();
    await expect(emailButton).toHaveCSS("opacity", "1");
    await emailButton.click();
    await expect(toastText(page, "Link copied")).toBeVisible();
    expect(await clipboardText(page)).toBe(`${appOrigin}${address}/users#column-email`);

    const tableButton = copyLinkButton(page, "users");
    await expect(tableButton).toHaveCSS("opacity", "0");
    await tableButton.focus();
    // Show on canvas is between the two (DC-07.3).
    await page.keyboard.press("Tab");
    await page.keyboard.press("Tab");
    await expect(copyLinkButton(page, "id")).toBeFocused();
    await expect(copyLinkButton(page, "id")).toHaveCSS("opacity", "1");
    await page.keyboard.press("Shift+Tab");
    await page.keyboard.press("Shift+Tab");
    await expect(tableButton).toHaveCSS("opacity", "1");
    await page.keyboard.press("Enter");
    await expect.poll(() => clipboardText(page)).toBe(`${appOrigin}${address}/users`);
  });

  test(`DC-04.2 a column link shows and marks the row until the next click, ${side}`, async ({
    page,
  }) => {
    await page.setViewportSize({ width: 1280, height: 400 });
    const address = await openOnlineShopDocs(page, side);
    await page.goto(`${address}/users#column-created_at`);
    await expect(linkedRows(page)).toHaveAttribute("id", "column-created_at");
    await expect(linkedRows(page)).toHaveAttribute("aria-current", "location");
    await expectRowInSight(page, "created_at");
    await page.getByRole("rowheader", { name: "created_at" }).click();
    await expect(linkedRows(page)).toHaveCount(0);

    // Followed inside the docs, the router scrolls to it.
    await page.goto(`${address}/orders`);
    await columnRow(page, "user_id").getByRole("link", { name: "FK to users.id" }).click();
    await expect(linkedRows(page)).toHaveAttribute("id", "column-id");
    await expectRowInSight(page, "id");
  });

  test(`DC-04.2 a column the table does not have is named at the top of its page, ${side}`, async ({
    page,
  }) => {
    const address = await openOnlineShopDocs(page, side);
    await page.goto(`${address}/users#column-full%20name`);
    await expect(page.locator("[data-docs-no-column]")).toHaveText(
      "No column named `full name` in `users`.",
    );
    await expect(pageHeading(page, "users")).toBeVisible();
    await expect(linkedRows(page)).toHaveCount(0);
    expect(await page.evaluate(() => window.scrollY)).toBe(0);
  });

  test(`DC-02.1 on a phone a wide table scrolls inside the page, ${side}`, async ({ page }) => {
    await page.setViewportSize({ width: 360, height: 740 });
    const address = await openOnlineShopDocs(page, side);
    await page.goto(`${address}/users`);
    const columns = page.getByRole("table", { name: "Columns" });
    await expect(columns).toBeVisible();
    const overflowOf = (element: Element) => element.scrollWidth - element.clientWidth;
    expect(await columns.evaluate((table) => table.parentElement!.scrollWidth)).toBeGreaterThan(
      360,
    );
    expect(await page.locator("html").evaluate(overflowOf)).toBe(0);
  });

  for (const width of [1280, 360]) {
    test(`TH-04.4 DC-02.1 axe finds nothing on a table's page, ${side}, ${width} px wide`, async ({
      page,
    }) => {
      await page.setViewportSize({ width, height: 800 });
      const address = await openOnlineShopDocs(page, side);
      await page.goto(`${address}/payments#column-coupon_id`);
      await expect(linkedRows(page)).toHaveCount(1);
      for (const colorScheme of ["light", "dark"] as const) {
        await page.emulateMedia({ colorScheme });
        const results = await new AxeBuilder({ page }).analyze();
        expect(results.violations, `${colorScheme}, ${width} px`).toEqual([]);
      }
    });
  }
}

test("DC-02.1 DC-02.2 a table in a schema shows its defaults, attributes, indexes and checks", async ({
  page,
}) => {
  await openSavedDocs(page, everyFieldDiagram);
  const address = docsAddress(everyFieldDiagram.id);
  await page.goto(`${address}/core/customers`);
  await expect(pageHeading(page, "core.customers")).toBeVisible();
  await expect(page.locator("[data-docs-facts]")).toContainText(/Schema\s*core/);
  await expect(columnRow(page, "id").getByRole("cell").nth(5)).toHaveText(
    "Identity (auto increment)",
  );
  await expect(columnRow(page, "name").getByRole("cell").nth(3)).toContainText("unknown");
  await expect(section(page, "Indexes").getByRole("row")).toHaveText([
    /Name\s*Columns\s*Kind\s*Method/,
    /customers_lower_name\s*Case-insensitive search\s*lower\(name\) desc\s*Index\s*btree/,
    /customers_name_prefix\s*MySQL prefix length\s*name\(10\)\s*Index/,
  ]);
  await expect(section(page, "Checks").getByRole("cell")).toHaveText([
    "customers_name_not_blank",
    "length(name) > 0",
    "",
  ]);

  await page.goto(`${address}/core/orders`);
  await expect(section(page, "Checks").getByRole("cell")).toHaveText([
    "generated",
    "total >= 0",
    "total",
  ]);
  await expect(section(page, "References")).toContainText(
    "N:1 · orders_customer_fk · on delete restrict · on update cascade",
  );
});

test("DC-02.4 names and comments are text with their line breaks, whatever they hold", async ({
  page,
}) => {
  const diagram: Diagram = structuredClone(onlineShopDiagram);
  const [table] = diagram.schema.tables;
  const comment = "<script>document.title = 'ran'</script>\n**bold** <img src=x onerror=alert(1)>";
  table!.name = "<b>a/b</b>";
  table!.comment = comment;
  table!.columns[1]!.name = "e-mail & <i>more</i>";
  table!.columns[1]!.comment = comment;
  await openSavedDocs(page, diagram);
  await docsTable(page, "users").getByRole("link").click();
  await expect(pageHeading(page, "<b>a/b</b>")).toBeVisible();
  // The address opens the same page on its own.
  await page.reload();
  await expect(pageHeading(page, "<b>a/b</b>")).toBeVisible();
  const row = columnRow(page, "e-mail & <i>more</i>");
  for (const shownComment of [
    page.locator("[data-docs-table-comment]"),
    row.locator("[data-docs-comment]"),
  ]) {
    expect(await shownComment.evaluate((element) => (element as HTMLElement).innerText)).toBe(
      comment,
    );
  }
  await expect(page.getByRole("main").locator("script, img, b, i, strong")).toHaveCount(0);
  await expect(page).toHaveTitle("<b>a/b</b> | Online shop docs | DBTableSketch");
});

test("DC-04.1 a link the browser does not let the page copy is shown instead", async ({ page }) => {
  const address = await openOnlineShopDocs(page, "real");
  await page.goto(`${address}/users`);
  // As on a server without HTTPS.
  await page.evaluate(() =>
    Object.defineProperty(navigator, "clipboard", { configurable: true, value: undefined }),
  );
  await columnRow(page, "email").hover();
  await copyLinkButton(page, "email").click();
  await expect(toastText(page, "The link was not copied")).toBeVisible();
  await expect(page.getByText(`${appOrigin}${address}/users#column-email`)).toBeVisible();
});
