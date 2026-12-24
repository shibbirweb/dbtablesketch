// Shared steps for the Diagram settings tests (DM-05) on the design preview, the real editor in
// static mode and the server build: open the dialog, read what every field shows, and change
// every field the same way.
import { expect, type Locator, type Page } from "@playwright/test";

import { basePath } from "../../playwright.config";
import {
  browserDatabaseName,
  browserDatabaseVersion,
  storeNames,
} from "../../src/lib/storage/browser-database.ts";
import { card } from "./canvas-behavior-pages";
import { openDiagramFile, tableNode } from "./canvas-diagrams";
import { readFixture } from "./design-parity-pages";
import { blogFileText, downloadWithSaveAs } from "./diagram-files";

export const tableColorNames = [
  "Blue",
  "Sky",
  "Cyan",
  "Teal",
  "Green",
  "Lime",
  "Amber",
  "Orange",
  "Rose",
  "Pink",
  "Violet",
  "Slate",
];

/** File > Diagram settings; resolves with the open dialog. */
export async function openDiagramSettings(page: Page): Promise<Locator> {
  await page
    .getByRole("navigation", { name: "Menu" })
    .getByRole("button", { name: "File" })
    .click();
  await page.getByRole("menuitem", { name: "Diagram settings" }).click();
  const dialog = page.getByRole("dialog", { name: "Diagram settings" });
  await expect(dialog).toBeVisible();
  return dialog;
}

/** Undoes or redoes the last change with the keyboard, from outside any field. */
export async function pressHistoryKey(
  page: Page,
  key: "ControlOrMeta+z" | "ControlOrMeta+Shift+z",
): Promise<void> {
  await page.evaluate(() => (document.activeElement as HTMLElement | null)?.blur());
  await page.keyboard.press(key);
}

/** What the dialog shows; `autosave` is null where the dialog has no autosave (static mode). */
export type ShownSettings = {
  name: string;
  description: string;
  lineNotation: "Labels" | "Crow's foot";
  tableColor: string;
  columnType: string;
  areCommentsCollapsed: boolean;
  codeRelationships: "Separate" | "In the column";
  autosave: string | null;
};

/** Reads every field of the open dialog. */
export async function readShownSettings(dialog: Locator): Promise<ShownSettings> {
  const lineNotation = dialog.getByRole("group", { name: "Line notation" });
  const tableColor = dialog.getByRole("group", { name: "Default table color" });
  const columnTypeParams = dialog.getByRole("textbox", { name: "Default column type params" });
  const autosave = dialog.getByRole("checkbox", { name: "Autosave" });

  let checkedColor = "";
  for (const colorName of ["Auto", ...tableColorNames]) {
    if (await tableColor.getByRole("radio", { name: colorName, exact: true }).isChecked()) {
      checkedColor = colorName;
    }
  }
  const typeName = await dialog.getByRole("combobox", { name: "Default column type" }).inputValue();
  const params = (await columnTypeParams.count()) > 0 ? await columnTypeParams.inputValue() : "";

  let shownAutosave: string | null = null;
  if ((await autosave.count()) > 0) {
    shownAutosave = "off";
    if (await autosave.isChecked()) {
      const interval = dialog
        .getByRole("radiogroup", { name: "Save at least every" })
        .getByRole("radio", { checked: true });
      shownAutosave = (await interval.locator("..").textContent())?.trim() ?? "";
    }
  }

  return {
    name: await dialog.getByRole("textbox", { name: "Name" }).inputValue(),
    description: await dialog.getByRole("textbox", { name: "Description" }).inputValue(),
    lineNotation: (await lineNotation.getByRole("radio", { name: "Crow's foot" }).isChecked())
      ? "Crow's foot"
      : "Labels",
    tableColor: checkedColor,
    columnType: params === "" ? typeName : `${typeName}(${params})`,
    areCommentsCollapsed: await dialog
      .getByRole("switch", { name: "Table comments collapsed" })
      .isChecked(),
    codeRelationships: (await dialog
      .getByRole("group", { name: "Relationships in code" })
      .getByRole("radio", { name: "In the column" })
      .isChecked())
      ? "In the column"
      : "Separate",
    autosave: shownAutosave,
  };
}

/** Changes every field of the open dialog to the given values and applies them. */
export async function applySettings(
  page: Page,
  dialog: Locator,
  settings: ShownSettings,
): Promise<void> {
  await dialog.getByRole("textbox", { name: "Name" }).fill(settings.name);
  await dialog.getByRole("textbox", { name: "Description" }).fill(settings.description);
  await dialog
    .getByRole("group", { name: "Line notation" })
    .getByRole("radio", { name: settings.lineNotation === "Labels" ? /^Labels/ : "Crow's foot" })
    .check();
  // The swatch is the radio's visible face, so the click lands on its label.
  const tableColor = dialog.getByRole("group", { name: "Default table color" });
  await tableColor
    .locator("label", {
      has: page.getByRole("radio", { name: settings.tableColor, exact: true }),
    })
    .click();
  await expect(
    tableColor.getByRole("radio", { name: settings.tableColor, exact: true }),
  ).toBeChecked();
  const [, typeName = "", params = ""] = /^([^(]*)(?:\((.*)\))?$/.exec(settings.columnType) ?? [];
  await dialog.getByRole("combobox", { name: "Default column type" }).selectOption(typeName);
  const columnTypeParams = dialog.getByRole("textbox", { name: "Default column type params" });
  if (params !== "" || (await columnTypeParams.count()) > 0) {
    await columnTypeParams.fill(params);
  }
  await dialog
    .getByRole("switch", { name: "Table comments collapsed" })
    .setChecked(settings.areCommentsCollapsed);
  await dialog
    .getByRole("group", { name: "Relationships in code" })
    .getByRole("radio", { name: settings.codeRelationships })
    .check();
  if (settings.autosave !== null) {
    const autosave = dialog.getByRole("checkbox", { name: "Autosave" });
    await autosave.setChecked(settings.autosave !== "off");
    if (settings.autosave !== "off") {
      await dialog
        .getByRole("radiogroup", { name: "Save at least every" })
        .getByRole("radio", { name: settings.autosave })
        .check();
    }
  }
  const apply = dialog.getByRole("button", { name: "Apply" });
  await expect(apply).toBeEnabled();
  await apply.click();
  await expect(dialog).toBeHidden();
}

/** DM-08.3: a name of spaces keeps Apply disabled and the field says why. */
export async function expectBlankNameRefused(dialog: Locator): Promise<void> {
  const name = dialog.getByRole("textbox", { name: "Name" });
  const apply = dialog.getByRole("button", { name: "Apply" });
  await name.fill("   ");
  await expect(dialog.getByText("A diagram needs a name.", { exact: true })).toBeVisible();
  await expect(name).toHaveAttribute("aria-invalid", "true");
  await expect(name).toHaveAccessibleDescription(/A diagram needs a name\./);
  await expect(apply).toBeDisabled();
  await dialog.getByRole("textbox", { name: "Description" }).fill("Still no name");
  await expect(apply).toBeDisabled();
  await name.fill("Named again");
  await expect(dialog.getByText("A diagram needs a name.", { exact: true })).toHaveCount(0);
  await expect(name).not.toHaveAttribute("aria-invalid", "true");
  await expect(apply).toBeEnabled();
}

/** Opens the blog (users: id, email; posts: id, user_id) in the real editor, in a dialect. */
export async function openBlogIn(page: Page, dialect: "postgresql" | "mysql"): Promise<void> {
  const blog = JSON.parse(blogFileText) as { id: string; dialect: string };
  blog.dialect = dialect;
  await openDiagramFile(page, { id: blog.id, text: JSON.stringify(blog) }, "blog");
}

/** Picks a Default table color by its name (`Auto` or one of the 12); the swatch is its label. */
export async function chooseDefaultTableColor(
  page: Page,
  dialog: Locator,
  colorName: string,
): Promise<void> {
  const tableColor = dialog.getByRole("group", { name: "Default table color" });
  await tableColor
    .locator("label", { has: page.getByRole("radio", { name: colorName, exact: true }) })
    .click();
  await expect(tableColor.getByRole("radio", { name: colorName, exact: true })).toBeChecked();
}

/** Picks a Default column type and types its params. */
export async function chooseDefaultColumnType(
  dialog: Locator,
  typeName: string,
  params: string,
): Promise<void> {
  await dialog.getByRole("combobox", { name: "Default column type" }).selectOption(typeName);
  await dialog.getByRole("textbox", { name: "Default column type params" }).fill(params);
}

/**
 * Applies the open dialog with Enter in its name field, so the pointer stays off the toasts at
 * the bottom of the page.
 */
export async function applyWithEnter(dialog: Locator): Promise<void> {
  await expect(dialog.getByRole("button", { name: "Apply" })).toBeEnabled();
  await dialog.getByRole("textbox", { name: "Name" }).press("Enter");
  await expect(dialog).toBeHidden();
}

/** Adds a table with T from outside any field (TB-01.1) and leaves its name as it is. */
export async function addTableWithShortcut(page: Page): Promise<void> {
  await page.evaluate(() => (document.activeElement as HTMLElement | null)?.blur());
  await page.keyboard.press("t");
  const nameField = page.getByRole("textbox", { name: "Name", exact: true });
  await expect(nameField).toBeFocused();
  await page.keyboard.press("Escape");
}

/** Adds a column to a table from the Tables list, opened by a click on the table's header. */
export async function addColumnTo(page: Page, tableName: string): Promise<void> {
  await tableNode(page, tableName).locator(".table-header").click();
  const columnList = page.getByRole("list", { name: `Columns of ${tableName}` });
  await expect(columnList).toBeVisible();
  const columnCount = await tableNode(page, tableName).locator("[data-column-row]").count();
  await columnList.locator("..").getByRole("button", { name: "Add column" }).click();
  await expect(tableNode(page, tableName).locator("[data-column-row]")).toHaveCount(
    columnCount + 1,
  );
}

/** The type a table's last column shows on the canvas. */
export function lastColumnType(page: Page, tableName: string): Locator {
  return tableNode(page, tableName).locator("[data-column-row]").last().getByTestId("column-type");
}

/** The colors the saved diagram (File > Save as, Download) stores for the named tables. */
export async function savedTableColors(
  page: Page,
  tableNames: string[],
): Promise<(string | null | undefined)[]> {
  const saved = JSON.parse(await downloadWithSaveAs(page)) as {
    schema: { tables: { name: string; color: string | null }[] };
  };
  return tableNames.map(
    (tableName) => saved.schema.tables.find((table) => table.name === tableName)?.color,
  );
}

/** DM-05.4: params the type does not allow keep Apply disabled and the field says why. */
export async function expectInvalidParamsRefused(dialog: Locator): Promise<void> {
  const params = dialog.getByRole("textbox", { name: "Default column type params" });
  const apply = dialog.getByRole("button", { name: "Apply" });
  const message = "The length must be a whole number of 1 or more.";
  await chooseDefaultColumnType(dialog, "varchar", "0");
  await expect(dialog.locator("[data-type-problem]")).toHaveText(message);
  await expect(params).toHaveAttribute("aria-invalid", "true");
  await expect(params).toHaveAccessibleDescription(message);
  await expect(apply).toBeDisabled();
  await params.fill("100");
  await expect(dialog.locator("[data-type-problem]")).toHaveCount(0);
  await expect(params).not.toHaveAttribute("aria-invalid", "true");
  await expect(apply).toBeEnabled();
}

/** The id the online shop sample is saved under in the comments tests (DM-05.5). */
export const savedCommentedShopId = "saved-commented-shop";

/**
 * Saves the online shop sample (its tables have comments) in the browser, with Table comments
 * collapsed as given, and opens it in the real editor at 100% near the canvas's top left, so the
 * `users` table and its comment are in view.
 */
export async function openSavedCommentedShop(
  page: Page,
  { areCommentsCollapsed }: { areCommentsCollapsed: boolean },
): Promise<void> {
  const { diagram, text } = readFixture("online-shop");
  const document = JSON.parse(text) as { settings: Record<string, unknown> };
  const documentText = `${JSON.stringify(
    {
      ...document,
      id: savedCommentedShopId,
      settings: { ...document.settings, comments_collapsed: areCommentsCollapsed },
    },
    null,
    2,
  )}\n`;
  const positions = Object.values(diagram.layout.tables);
  const view = {
    x: 48 - Math.min(...positions.map((position) => position.x)),
    y: 72 - Math.min(...positions.map((position) => position.y)),
    zoom: 1,
  };
  await page.addInitScript(
    ({ key, savedView }) => localStorage.setItem(key, JSON.stringify(savedView)),
    { key: `dbtablesketch.viewport.${savedCommentedShopId}`, savedView: view },
  );
  await page.goto(`${basePath}/`);
  // The list has opened the browser database once it shows what is saved.
  await expect(
    page
      .getByText("No diagrams in this browser yet")
      .or(page.getByRole("list", { name: "Your diagrams" })),
  ).toBeVisible();
  await page.evaluate(
    async ({ databaseName, databaseVersion, names, summary, documentText }) => {
      const database = await new Promise<IDBDatabase>((resolve, reject) => {
        const request = indexedDB.open(databaseName, databaseVersion);
        request.onsuccess = () => resolve(request.result);
        request.onerror = () => reject(request.error);
      });
      const transaction = database.transaction(
        [names.diagramSummaries, names.diagramDocuments],
        "readwrite",
      );
      transaction.objectStore(names.diagramSummaries).put(summary);
      transaction
        .objectStore(names.diagramDocuments)
        .put(new TextEncoder().encode(documentText).buffer, summary.id);
      await new Promise<void>((resolve, reject) => {
        transaction.oncomplete = () => resolve();
        transaction.onerror = () => reject(transaction.error);
      });
      database.close();
    },
    {
      databaseName: browserDatabaseName,
      databaseVersion: browserDatabaseVersion,
      names: storeNames,
      summary: {
        id: savedCommentedShopId,
        name: "Online shop",
        dialect: diagram.dialect,
        tableCount: diagram.schema.tables.length,
        savedAt: new Date(Date.now() - 2 * 60_000).toISOString(),
      },
      documentText,
    },
  );
  await page.goto(`${basePath}/d/${savedCommentedShopId}`);
  await expect(page.getByTestId("editor-title")).toHaveText("Online shop");
  await expect(card(page, "users")).toBeVisible();
}

/** The canvas's Show comments button (CO-12.3). */
export function showCommentsButton(page: Page): Locator {
  return page.getByRole("button", { name: /^Show comments/ });
}

/** The `users` table's comment on the canvas, shown only while comments show (CO-12.3). */
export function usersComment(page: Page): Locator {
  return card(page, "users").locator("[data-table-comment]");
}

/** Whether the person's remembered Show comments choice (the editor layout) is on. */
export async function rememberedCommentsShown(page: Page): Promise<boolean | undefined> {
  return page.evaluate(() => {
    const layout = JSON.parse(localStorage.getItem("dbtablesketch.editor-layout") ?? "{}") as {
      areCommentsShown?: boolean;
    };
    return layout.areCommentsShown;
  });
}

/** Turns Table comments collapsed on or off in the open dialog and applies it with Enter. */
export async function applyCommentsCollapsed(
  dialog: Locator,
  areCommentsCollapsed: boolean,
): Promise<void> {
  await dialog
    .getByRole("switch", { name: "Table comments collapsed" })
    .setChecked(areCommentsCollapsed);
  await applyWithEnter(dialog);
}
