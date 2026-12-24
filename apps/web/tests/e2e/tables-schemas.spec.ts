// Schemas, the same steps on the design preview and on the real editor (CV-19): the Schema field in
// the Inspector picks, adds, renames and deletes them (DB-09.1, DB-09.2), a table outside the
// default schema has it before its name (DB-09.3), and MySQL hides both (DB-09.7).
import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "@playwright/test";

import { card, clickHeader, openSample, selectedTables, sides } from "./canvas-behavior-pages";
import { issueAbout, openIssuesPanel, undo } from "./issues-pages";
import {
  addSchema,
  canvasPrefix,
  chosenSchema,
  schemaButton,
  schemaChoice,
  schemaField,
  schemaNameField,
  showInspector,
  tableListItem,
} from "./tables-schemas-pages";

test.use({ viewport: { width: 1600, height: 1000 } });

const liveRegion = (page: Page) => page.locator("p.sr-only[aria-live=polite]");
const deleteQuestion = (page: Page) => page.getByRole("dialog", { name: "Delete schema core?" });

async function switchDialect(page: Page, fromName: string, toName: string) {
  await page.getByRole("button", { name: `Dialect: ${fromName}. Change the dialect` }).click();
  await page.getByRole("menuitemradio", { name: toName }).click();
  await expect(
    page.getByRole("button", { name: `Dialect: ${toName}. Change the dialect` }),
  ).toBeVisible();
}

for (const side of sides) {
  test.describe(`schemas on the ${side} page`, () => {
    test(`DB-09.1 the Schema field lists the default schema and the diagram's, and New schema and a pick are one undo step each (${side})`, async ({
      page,
    }) => {
      await openSample(page, side);
      await clickHeader(page, "users");
      await showInspector(page);
      await expect(schemaChoice(page).locator("option")).toHaveText(["public"]);
      await expect(schemaButton(page, "Rename schema public")).toHaveCount(0);

      await addSchema(page, "core");
      await expect(liveRegion(page)).toHaveText("Schema core added");
      await expect(schemaChoice(page)).toBeFocused();
      await expect(schemaChoice(page).locator("option")).toHaveText(["public", "core"]);
      await expect(canvasPrefix(page, "users")).toHaveText("core.");

      await schemaChoice(page).selectOption({ label: "public" });
      await expect(canvasPrefix(page, "users")).toHaveCount(0);
      await expect(liveRegion(page)).toHaveText("Table users moved to schema public");
      await undo(page);
      await expect(canvasPrefix(page, "users")).toHaveText("core.");
      await expect(chosenSchema(page)).toHaveText("core");
      await undo(page);
      await expect(canvasPrefix(page, "users")).toHaveCount(0);
      await expect(schemaChoice(page).locator("option")).toHaveText(["public"]);
    });

    test(`DB-09.1 with several tables selected the field sets the schema of them all in one undo step (${side})`, async ({
      page,
    }) => {
      await openSample(page, side);
      await clickHeader(page, "users");
      await showInspector(page);
      await addSchema(page, "core");
      await clickHeader(page, "orders", ["Shift"]);
      await expect(selectedTables(page)).toBeVisible();
      await expect(chosenSchema(page)).toHaveText("Several schemas");
      await expect(schemaButton(page, "Delete schema core")).toHaveCount(0);
      await schemaChoice(page).selectOption({ label: "core" });
      await expect(canvasPrefix(page, "orders")).toHaveText("core.");
      await expect(canvasPrefix(page, "users")).toHaveText("core.");
      await expect(chosenSchema(page)).toHaveText("core");
      await expect(
        selectedTables(page).getByRole("button", { name: "Locate core.orders" }),
      ).toBeVisible();
      await undo(page);
      await expect(canvasPrefix(page, "orders")).toHaveCount(0);
      await expect(canvasPrefix(page, "users")).toHaveText("core.");
    });

    test(`DB-09.2 a schema is renamed in place, a taken name and the default schema's are refused with a message, and Escape and an empty name change nothing (${side})`, async ({
      page,
    }) => {
      await openSample(page, side);
      await clickHeader(page, "users");
      await showInspector(page);
      await addSchema(page, "core");
      await addSchema(page, "sales");

      await schemaButton(page, "Rename schema sales").click();
      await expect(schemaNameField(page)).toBeFocused();
      await expect(schemaNameField(page)).toHaveValue("sales");
      await schemaNameField(page).fill("core");
      await schemaNameField(page).press("Enter");
      await expect(schemaField(page).getByRole("alert")).toHaveText(
        "The diagram already has a schema named core",
      );
      await schemaNameField(page).fill("public");
      await schemaNameField(page).press("Enter");
      await expect(schemaField(page).getByRole("alert")).toHaveText(
        "public is the default schema of PostgreSQL, so no other schema can have its name",
      );
      await expect(canvasPrefix(page, "users")).toHaveText("sales.");
      await schemaNameField(page).fill("shop");
      await schemaNameField(page).press("Enter");
      await expect(schemaField(page).getByRole("alert")).toHaveCount(0);
      await expect(canvasPrefix(page, "users")).toHaveText("shop.");
      await expect(chosenSchema(page)).toHaveText("shop");
      await expect(liveRegion(page)).toHaveText("Schema sales renamed to shop");

      await schemaButton(page, "New schema").click();
      await schemaNameField(page).fill("dropped");
      await schemaNameField(page).press("Escape");
      await expect(schemaNameField(page)).toHaveCount(0);
      await schemaButton(page, "New schema").click();
      await schemaNameField(page).press("Enter");
      await expect(schemaNameField(page)).toHaveCount(0);
      await expect(schemaChoice(page).locator("option")).toHaveText(["public", "core", "shop"]);

      await undo(page);
      await expect(canvasPrefix(page, "users")).toHaveText("sales.");
      await expect(chosenSchema(page)).toHaveText("sales");
    });

    test(`DB-09.2 deleting a schema that has tables asks first and moves them to the default schema in one undo step, an empty one goes at once (${side})`, async ({
      page,
    }) => {
      await openSample(page, side);
      await clickHeader(page, "users");
      await clickHeader(page, "orders", ["Shift"]);
      await showInspector(page);
      await addSchema(page, "core");

      await schemaButton(page, "Delete schema core").click();
      await expect(deleteQuestion(page)).toContainText(
        "2 tables will move to public, the default schema.",
      );
      await deleteQuestion(page).getByRole("button", { name: "Cancel" }).click();
      await expect(deleteQuestion(page)).toHaveCount(0);
      await expect(canvasPrefix(page, "users")).toHaveText("core.");

      await schemaButton(page, "Delete schema core").click();
      await deleteQuestion(page).getByRole("button", { name: "Delete schema" }).click();
      await expect(deleteQuestion(page)).toHaveCount(0);
      await expect(canvasPrefix(page, "users")).toHaveCount(0);
      await expect(canvasPrefix(page, "orders")).toHaveCount(0);
      await expect(schemaChoice(page).locator("option")).toHaveText(["public"]);
      await expect(schemaChoice(page)).toBeFocused();
      await undo(page);
      await expect(canvasPrefix(page, "users")).toHaveText("core.");
      await expect(canvasPrefix(page, "orders")).toHaveText("core.");
    });

    test(`DB-09.3 the schema is before the name on the canvas, in the Tables list, to a screen reader and in the command palette, and the search finds core. and core.users (${side})`, async ({
      page,
    }) => {
      await openSample(page, side);
      await clickHeader(page, "users");
      await showInspector(page);
      await addSchema(page, "core");
      await expect(card(page, "users").getByTestId("table-name")).toHaveText("users");
      await expect(card(page, "users")).toContainText("Table core.users, 5 columns");
      // Quieter than the name and right before it.
      const prefixBox = (await canvasPrefix(page, "users").boundingBox())!;
      const nameBox = (await card(page, "users").getByTestId("table-name").boundingBox())!;
      expect(Math.abs(prefixBox.x + prefixBox.width - nameBox.x)).toBeLessThan(1);
      await expect(canvasPrefix(page, "orders")).toHaveCount(0);

      await page.getByRole("tab", { name: "Tables" }).click();
      await expect(tableListItem(page, "users").locator("[data-schema-prefix]")).toHaveText(
        "core.",
      );
      await expect(
        tableListItem(page, "users").getByRole("button", { name: "Rename core.users" }),
      ).toBeVisible();
      await expect(tableListItem(page, "orders").locator("[data-schema-prefix]")).toHaveCount(0);

      const search = page.getByRole("searchbox", { name: "Search tables" });
      for (const searchText of ["core.", "core.users"]) {
        await search.fill(searchText);
        await expect(tableListItem(page, "users")).toBeVisible();
        await expect(tableListItem(page, "orders")).toHaveCount(0);
      }
      await search.fill("");

      await page.keyboard.press("ControlOrMeta+k");
      const palette = page.getByRole("dialog", { name: "Command palette" });
      await palette.getByRole("combobox").fill("core.users.em");
      await expect(palette.getByRole("option").first()).toContainText("core.users.email");
    });

    test(`DB-09.4 a table may take a name used in another schema, and the same name twice in one schema is an error (${side})`, async ({
      page,
    }) => {
      await openSample(page, side);
      await clickHeader(page, "users");
      await showInspector(page);
      await addSchema(page, "core");
      await clickHeader(page, "orders");
      await showInspector(page);
      const nameField = page
        .getByRole("region", { name: "Table settings" })
        .getByRole("textbox", { name: "Name", exact: true });
      await expect(nameField).toHaveValue("orders");
      await nameField.fill("users");
      await nameField.press("Tab");
      await expect(card(page, "orders").getByTestId("table-name")).toHaveText("users");
      await openIssuesPanel(page);
      await expect(issueAbout(page, "tables are named")).toHaveCount(0);
      await schemaChoice(page).selectOption({ label: "core" });
      const duplicate = issueAbout(page, "2 tables are named core.users");
      await expect(duplicate.getByRole("img", { name: "Error" })).toBeVisible();
    });

    test(`DB-09.7 MySQL hides the field and the prefix and lists the table, and PostgreSQL shows them again (${side})`, async ({
      page,
    }) => {
      await openSample(page, side);
      await clickHeader(page, "users");
      await showInspector(page);
      await addSchema(page, "core");
      await switchDialect(page, "PostgreSQL", "MySQL");
      await expect(canvasPrefix(page, "users")).toHaveCount(0);
      await expect(schemaField(page)).toHaveCount(0);
      await openIssuesPanel(page);
      await expect(
        issueAbout(
          page,
          "users is in the schema core, which MySQL does not have; it is exported without it",
        ),
      ).toHaveCount(1);
      await switchDialect(page, "MySQL", "PostgreSQL");
      await expect(canvasPrefix(page, "users")).toHaveText("core.");
      await expect(chosenSchema(page)).toHaveText("core");
    });

    test(`DB-09.1 DB-09.3 the Schema field and the prefix have no axe violations in light and dark (${side})`, async ({
      page,
    }) => {
      test.setTimeout(90_000);
      await openSample(page, side);
      await clickHeader(page, "users");
      await showInspector(page);
      await addSchema(page, "core");
      await schemaButton(page, "New schema").click();
      await schemaNameField(page).fill("core");
      await schemaNameField(page).press("Enter");
      await expect(schemaField(page).getByRole("alert")).toBeVisible();
      for (const colorScheme of ["light", "dark"] as const) {
        await page.emulateMedia({ colorScheme });
        const { violations } = await new AxeBuilder({ page }).analyze();
        expect(violations, JSON.stringify(violations, null, 2)).toEqual([]);
      }
    });

    test(`DB-09.1 DB-09.3 the field fits a screen 360 px wide, and a long schema is cut before the name (${side})`, async ({
      page,
    }) => {
      await openSample(page, side);
      await clickHeader(page, "users");
      await showInspector(page);
      const longName = "a_schema_with_a_name_longer_than_the_table_is_wide";
      await addSchema(page, longName);
      const name = card(page, "users").getByTestId("table-name");
      const isCut = (element: HTMLElement) => element.scrollWidth > element.clientWidth;
      expect(await canvasPrefix(page, "users").evaluate(isCut)).toBe(true);
      expect(await name.evaluate(isCut)).toBe(false);
      const cardBox = (await card(page, "users").boundingBox())!;
      const nameBox = (await name.boundingBox())!;
      expect(nameBox.x + nameBox.width).toBeLessThanOrEqual(cardBox.x + cardBox.width);

      await page.setViewportSize({ width: 360, height: 760 });
      if (!(await schemaField(page).isVisible())) {
        await page.getByRole("button", { name: "Toggle the left panel" }).click();
      }
      for (const control of [
        schemaChoice(page),
        schemaButton(page, "New schema"),
        schemaButton(page, `Rename schema ${longName}`),
        schemaButton(page, `Delete schema ${longName}`),
      ]) {
        await control.scrollIntoViewIfNeeded();
        const box = (await control.boundingBox())!;
        expect(box.x).toBeGreaterThanOrEqual(0);
        expect(box.x + box.width).toBeLessThanOrEqual(360);
      }
    });
  });
}
