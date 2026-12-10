// TH-01.1 (follows the system theme, View > Theme, remembered) and TH-01.2 (contrast in both
// themes, measured with axe's color-contrast rule). The unit test `lib/theme/theme-contrast.test.ts`
// computes every palette pair's ratio; these tests check what the browser draws.
import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "@playwright/test";

import { basePath } from "../../playwright.config";
import { generateDiagram, openDiagramFile, tableNode } from "./canvas-diagrams";
import { minutesAgo, saveDiagramsInBrowser } from "./browser-storage";

type ColorScheme = "light" | "dark";
const colorSchemes: ColorScheme[] = ["light", "dark"];

const tableHexColors = [
  "#2563eb",
  "#0284c7",
  "#0891b2",
  "#0d9488",
  "#16a34a",
  "#65a30d",
  "#d97706",
  "#ea580c",
  "#e11d48",
  "#db2777",
  "#7c3aed",
  "#475569",
];
const noteColorNames = ["yellow", "orange", "pink", "purple", "blue", "teal", "green", "gray"];

const html = (page: Page) => page.locator("html");

async function openViewMenu(page: Page) {
  await page.getByRole("button", { name: "View", exact: true }).click();
}

async function openThemeSubmenu(page: Page) {
  await openViewMenu(page);
  await page.getByRole("menuitem", { name: "Theme" }).click();
}

/** Picks a theme in View > Theme and makes sure the menu is closed afterwards. */
async function chooseTheme(page: Page, choiceName: "System" | "Light" | "Dark") {
  await openThemeSubmenu(page);
  await page.getByRole("menuitemradio", { name: choiceName }).click();
  await closeThemeSubmenu(page);
}

/** Closes View > Theme after it was only opened to read it. */
async function closeThemeSubmenu(page: Page) {
  const viewButton = page.getByRole("button", { name: "View", exact: true });
  await expect(async () => {
    if ((await viewButton.getAttribute("aria-expanded")) === "true") {
      await page.keyboard.press("Escape");
    }
    await expect(viewButton).toHaveAttribute("aria-expanded", "false", { timeout: 500 });
  }).toPass();
}

async function expectNoContrastViolations(page: Page, state: string) {
  const results = await new AxeBuilder({ page }).withRules(["color-contrast"]).analyze();
  expect(results.violations, `${state}: ${JSON.stringify(results.violations, null, 2)}`).toEqual(
    [],
  );
}

/** A diagram with one table per palette color, one note per note color and one group per color. */
function everyColorDiagram() {
  const generated = generateDiagram(12, { name: "Every color" });
  const diagram = JSON.parse(generated.text);
  const columnsPerRow = 4;
  diagram.schema.tables.forEach(
    (
      table: { id: string; color: string; group_id: string; columns: { primary_key: boolean }[] },
      position: number,
    ) => {
      table.color = tableHexColors[position]!;
      for (const column of table.columns) {
        column.primary_key = false;
      }
      const left = (position % columnsPerRow) * 300;
      const top = Math.floor(position / columnsPerRow) * 220;
      diagram.layout.tables[table.id].x = left;
      diagram.layout.tables[table.id].y = top;
    },
  );
  diagram.schema.groups = tableHexColors.map((hex, position) => ({
    id: `00000000-0000-7000-8007-${position.toString(16).padStart(12, "0")}`,
    name: `group_${position + 1}`,
    color: hex,
    comment: "",
  }));
  diagram.schema.tables.forEach((table: { group_id: string }, position: number) => {
    table.group_id = diagram.schema.groups[position].id;
  });
  diagram.layout.groups = {};
  diagram.schema.groups.forEach((group: { id: string }, position: number) => {
    const tableLayout = diagram.layout.tables[diagram.schema.tables[position].id];
    diagram.layout.groups[group.id] = {
      x: tableLayout.x - 16,
      y: tableLayout.y - 40,
      width: 272,
      height: 190,
      collapsed: false,
    };
  });
  diagram.schema.notes = noteColorNames.map((colorName, position) => ({
    id: `00000000-0000-7000-8008-${position.toString(16).padStart(12, "0")}`,
    name: null,
    content: `Note ${colorName}`,
    color: colorName,
    font_size: "s",
    group_id: null,
  }));
  diagram.layout.notes = {};
  diagram.schema.notes.forEach((note: { id: string }, position: number) => {
    diagram.layout.notes[note.id] = {
      x: position * 150,
      y: 700,
      width: 130,
      height: 72,
    };
  });
  return { id: generated.id, text: JSON.stringify(diagram) };
}

test.describe("light and dark theme", () => {
  test("TH-01.1 with no stored choice the app follows the system theme, also when it changes", async ({
    page,
  }) => {
    await page.emulateMedia({ colorScheme: "dark" });
    await page.goto(`${basePath}/`);
    await expect(html(page)).toHaveClass(/dark/);
    await page.emulateMedia({ colorScheme: "light" });
    await expect(html(page)).not.toHaveClass(/dark/);
    await page.emulateMedia({ colorScheme: "dark" });
    await expect(html(page)).toHaveClass(/dark/);
  });

  test("TH-01.1 the design preview editor follows the system theme, also when it changes", async ({
    page,
  }) => {
    await page.emulateMedia({ colorScheme: "dark" });
    await page.goto(`${basePath}/d/online-shop`);
    await expect(html(page)).toHaveClass(/dark/);
    await page.emulateMedia({ colorScheme: "light" });
    await expect(html(page)).not.toHaveClass(/dark/);
  });

  test("TH-01.1 a real diagram follows the system theme, also when it changes", async ({
    page,
  }) => {
    await page.emulateMedia({ colorScheme: "dark" });
    await openDiagramFile(page, generateDiagram(2));
    await expect(html(page)).toHaveClass(/dark/);
    await page.emulateMedia({ colorScheme: "light" });
    await expect(html(page)).not.toHaveClass(/dark/);
  });

  for (const side of ["preview", "real"] as const) {
    test(`TH-01.1 View > Theme offers System, Light and Dark and applies each one (${side})`, async ({
      page,
    }) => {
      await page.emulateMedia({ colorScheme: "dark" });
      if (side === "preview") {
        await page.goto(`${basePath}/d/online-shop`);
      } else {
        await openDiagramFile(page, generateDiagram(2));
      }
      await expect(html(page)).toHaveClass(/dark/);

      await openThemeSubmenu(page);
      const choices = page.getByRole("menuitemradio");
      await expect(choices).toHaveText(["System", "Light", "Dark"]);
      await expect(choices.nth(0)).toBeChecked();

      await page.getByRole("menuitemradio", { name: "Light" }).click();
      await closeThemeSubmenu(page);
      await expect(html(page)).not.toHaveClass(/dark/);

      await openThemeSubmenu(page);
      await expect(page.getByRole("menuitemradio", { name: "Light" })).toBeChecked();
      await page.getByRole("menuitemradio", { name: "Dark" }).click();
      await closeThemeSubmenu(page);
      await expect(html(page)).toHaveClass(/dark/);

      await chooseTheme(page, "System");
      await page.emulateMedia({ colorScheme: "light" });
      await expect(html(page)).not.toHaveClass(/dark/);
    });
  }

  test("TH-01.1 the theme choice is remembered after a reload and on the diagram list", async ({
    page,
  }) => {
    // A diagram opened from a file is not kept in the browser, so a reload needs the preview.
    await page.emulateMedia({ colorScheme: "dark" });
    await page.goto(`${basePath}/d/online-shop`);
    await expect(html(page)).toHaveClass(/dark/);

    await chooseTheme(page, "Light");
    await expect(html(page)).not.toHaveClass(/dark/);
    await page.reload();
    await expect(html(page)).not.toHaveClass(/dark/);
    await openThemeSubmenu(page);
    await expect(page.getByRole("menuitemradio", { name: "Light" })).toBeChecked();
    await closeThemeSubmenu(page);

    await page.goto(`${basePath}/`);
    await expect(html(page)).not.toHaveClass(/dark/);

    await page.goto(`${basePath}/d/online-shop`);
    await expect(html(page)).not.toHaveClass(/dark/);
    await chooseTheme(page, "System");
    await page.reload();
    await expect(html(page)).toHaveClass(/dark/);
  });

  test("TH-01.2 every table color, note color and group color passes contrast in light and dark", async ({
    page,
  }) => {
    await page.setViewportSize({ width: 1600, height: 1100 });
    await page.emulateMedia({ colorScheme: "light" });
    await openDiagramFile(page, everyColorDiagram());
    await expect(tableNode(page, "table_0002")).toBeVisible();
    await tableNode(page, "table_0002")
      .locator("[data-column-row]")
      .filter({ hasText: "parent_id" })
      .click();
    for (const colorScheme of colorSchemes) {
      await page.emulateMedia({ colorScheme });
      if (colorScheme === "dark") {
        await expect(html(page)).toHaveClass(/dark/);
      } else {
        await expect(html(page)).not.toHaveClass(/dark/);
      }
      await expectNoContrastViolations(page, `${colorScheme} every color`);
    }
  });

  for (const colorScheme of colorSchemes) {
    test(`TH-01.2 the editor's dialogs and menus pass contrast in ${colorScheme}`, async ({
      page,
    }) => {
      await page.emulateMedia({ colorScheme });
      await page.goto(`${basePath}/d/online-shop`);
      await expect(page.locator("[data-table-node]").first()).toBeVisible();

      await page.getByRole("button", { name: "Help", exact: true }).click();
      await page.getByRole("menuitem", { name: "About DBTableSketch" }).click();
      await expect(page.getByRole("dialog", { name: "About DBTableSketch" })).toBeVisible();
      await expectNoContrastViolations(page, `${colorScheme} About`);
      await page.keyboard.press("Escape");

      await page.keyboard.press("ControlOrMeta+/");
      await expect(page.getByRole("dialog", { name: "Keyboard shortcuts" })).toBeVisible();
      await expectNoContrastViolations(page, `${colorScheme} shortcuts`);
      await page.keyboard.press("Escape");

      await page.keyboard.press("ControlOrMeta+k");
      await expect(page.getByRole("dialog", { name: "Command palette" })).toBeVisible();
      await expectNoContrastViolations(page, `${colorScheme} command palette`);
      await page.keyboard.press("Escape");

      await page.getByRole("button", { name: "More canvas options" }).click();
      await page.getByRole("menuitem", { name: /^Reset all positions/ }).click();
      await expect(
        page.getByRole("dialog", { name: "Are you sure you want to reset all positions?" }),
      ).toBeVisible();
      await expectNoContrastViolations(page, `${colorScheme} Reset all positions`);
      await page.keyboard.press("Escape");

      await openThemeSubmenu(page);
      await expect(page.getByRole("menuitemradio", { name: "Dark" })).toBeVisible();
      await expectNoContrastViolations(page, `${colorScheme} View > Theme`);
      await closeThemeSubmenu(page);
    });

    test(`TH-01.2 the diagram list's dialogs pass contrast in ${colorScheme}`, async ({ page }) => {
      await page.emulateMedia({ colorScheme });
      await page.goto(`${basePath}/`);
      await expect(page.getByText("No diagrams in this browser yet")).toBeVisible();
      await saveDiagramsInBrowser(page, [
        { id: "blog", name: "Blog", dialect: "postgresql", tableCount: 3, savedAt: minutesAgo(5) },
      ]);
      await page.reload();

      await page.getByRole("button", { name: "New diagram" }).click();
      await expect(page.getByRole("dialog", { name: "New diagram" })).toBeVisible();
      await expectNoContrastViolations(page, `${colorScheme} New diagram`);
      await page.keyboard.press("Escape");

      await page.getByRole("button", { name: "Actions for Blog" }).click();
      await page.getByRole("menuitem", { name: "Delete" }).click();
      await expect(page.getByRole("dialog", { name: 'Delete "Blog"?' })).toBeVisible();
      await expectNoContrastViolations(page, `${colorScheme} Delete diagram`);
    });
  }
});
