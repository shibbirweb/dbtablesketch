// TH-04.4: axe, with every default rule, finds no violations on the diagram list, the editor
// (both pages, in several states) and every dialog, in light and dark.
import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "@playwright/test";

import { basePath } from "../../playwright.config";
import { minutesAgo, saveDiagramsInBrowser } from "./browser-storage";
import { card, openSample, sides } from "./canvas-behavior-pages";
import {
  codeErrorCount,
  codeText,
  putCursorBehind,
  schemaPauseNotice,
  showView,
} from "./code-mode-pages";
import {
  blogId,
  openBlogFromTheList,
  renameDiagram,
  saveInBrowser,
  withoutFileSystemAccess,
} from "./diagram-files";
import { expectStep, importDialog, pasteAndGoNext, showReview } from "./import-dialog-pages";
import { answerGithub, enterGithubAddress } from "./import-github-pages";
import { createDiagramButton, toolProblem, toolText } from "./tools-pages";
import { formattedSql, showMoreOptions, sqlOutput, sqlToFormat } from "./tools-sql-formatter-pages";
import {
  changeList,
  compareView,
  compareWithCurrent,
  expectComparison,
  showUnchanged,
} from "./version-compare-pages";
import { expectVersionPage, openHistoryTab, tagVersion } from "./version-pages";

/** DBML with a `[` that is never closed, so it cannot be read. */
const dbmlWithAnError = `Table gift_cards {
  id bigint [pk]
  code varchar(40) [not null
}
`;

/** A table named like the online shop's `orders`, and more skipped views than the log shows. */
const sqlWithAClashAndALongLog = [
  "CREATE TABLE orders (id bigint PRIMARY KEY);",
  ...Array.from({ length: 40 }, (_, index) => `CREATE VIEW view_${index} AS SELECT 1;`),
].join("\n");

const colorSchemes = ["light", "dark"] as const;

async function expectNoAxeViolations(page: Page, where: string) {
  // A menu that is only closing sits outside a landmark and would be flagged.
  await expect(page.locator("[data-bits-floating-content-wrapper]")).toHaveCount(0);
  const colorScheme = (await page.locator("html").getAttribute("class"))?.includes("dark")
    ? "dark"
    : "light";
  const results = await new AxeBuilder({ page }).analyze();
  expect(
    results.violations,
    `${where} (${colorScheme}): ${JSON.stringify(results.violations, null, 2)}`,
  ).toEqual([]);
}

/** Runs the steps in light, then dark. */
async function inBothThemes(page: Page, steps: () => Promise<void>) {
  for (const colorScheme of colorSchemes) {
    await page.emulateMedia({ colorScheme });
    await steps();
  }
}

/** Opens a dialog on the editor, checks it and closes it; `open` is how the dialog is opened. */
async function checkDialog(
  page: Page,
  dialogName: string | RegExp,
  open: () => Promise<void>,
  where: string,
  closeButtonName?: string,
) {
  await open();
  await expect(page.getByRole("dialog", { name: dialogName })).toBeVisible();
  await expectNoAxeViolations(page, where);
  if (closeButtonName) {
    await page
      .getByRole("dialog", { name: dialogName })
      .getByRole("button", { name: closeButtonName })
      .click();
  } else {
    await page.keyboard.press("Escape");
  }
  await expect(page.getByRole("dialog", { name: dialogName })).toHaveCount(0);
}

async function openFileMenuItem(page: Page, itemName: string | RegExp) {
  await page
    .getByRole("navigation", { name: "Menu" })
    .getByRole("button", { name: "File" })
    .click();
  await page.getByRole("menuitem", { name: itemName }).click();
}

async function openColumnMenuItem(page: Page, itemName: string | RegExp) {
  await card(page, "orders").locator('[data-column-row="orders.user_id"]').dblclick();
  await page
    .getByRole("tabpanel", { name: "Tables" })
    .getByRole("button", { name: "More actions for column user_id" })
    .click();
  await page.getByRole("menuitem", { name: itemName }).click();
}

test.describe("axe on every screen", () => {
  test("TH-04.4 the diagram list", async ({ page }) => {
    await page.goto(`${basePath}/`);
    await expect(page.getByText("No diagrams in this browser yet")).toBeVisible();
    await saveDiagramsInBrowser(page, [
      { id: "blog", name: "Blog", dialect: "postgresql", tableCount: 3, savedAt: minutesAgo(5) },
      { id: "shop", name: "Shop", dialect: "mysql", tableCount: 12, savedAt: minutesAgo(90) },
    ]);
    await page.reload();
    await expect(
      page.getByRole("list", { name: "Your diagrams" }).getByRole("article"),
    ).toHaveCount(2);
    await inBothThemes(page, () => expectNoAxeViolations(page, "the diagram list"));
  });

  for (const width of [1280, 360]) {
    test(`TH-04.4 IM-12.1 the tools pages, ${width} px wide`, async ({ page }) => {
      // Eight scans of about three seconds each on CI.
      test.setTimeout(120_000);
      await page.setViewportSize({ width, height: 800 });
      await page.goto(`${basePath}/tools`);
      await expect(page.getByRole("heading", { level: 1, name: "Tools" })).toBeVisible();
      await inBothThemes(page, () => expectNoAxeViolations(page, "the tools list"));
      await page.goto(`${basePath}/tools/sql-to-diagram`);
      await expect(createDiagramButton(page)).toBeDisabled();
      await inBothThemes(page, () => expectNoAxeViolations(page, "SQL to diagram, empty"));
      await toolText(page).fill(sqlWithAClashAndALongLog);
      await expect(createDiagramButton(page)).toBeEnabled();
      await inBothThemes(page, () => expectNoAxeViolations(page, "SQL to diagram with a log"));
      await page.goto(`${basePath}/tools/dbml-to-diagram`);
      await toolText(page).fill(dbmlWithAnError);
      await expect(toolProblem(page)).toBeVisible();
      await inBothThemes(page, () => expectNoAxeViolations(page, "DBML to diagram, a problem"));
    });

    test(`TH-04.4 TL-01.1 the SQL formatter, ${width} px wide`, async ({ page }) => {
      test.setTimeout(120_000);
      await page.setViewportSize({ width, height: 800 });
      await page.goto(`${basePath}/tools/sql-formatter`);
      await showMoreOptions(page);
      await inBothThemes(page, () => expectNoAxeViolations(page, "the SQL formatter, empty"));
      await toolText(page).fill(sqlToFormat);
      await expect(sqlOutput(page)).toHaveValue(formattedSql);
      await inBothThemes(page, () => expectNoAxeViolations(page, "the SQL formatter, an output"));
      await toolText(page).fill("select 'one");
      await expect(toolProblem(page)).toBeVisible();
      await inBothThemes(page, () => expectNoAxeViolations(page, "the SQL formatter, a problem"));
    });
  }

  for (const side of sides) {
    test(`TH-04.4 the editor on both pages: plain, a selected table, comments shown, the Issues panel open, the relationship popup (${side})`, async ({
      page,
    }) => {
      // Ten axe runs on a full editor take longer than the default 30 seconds.
      test.setTimeout(120_000);
      await openSample(page, side);
      await inBothThemes(page, () => expectNoAxeViolations(page, `the editor, ${side}`));

      await card(page, "users")
        .locator(".table-header")
        .click({ position: { x: 40, y: 12 } });
      await inBothThemes(page, () => expectNoAxeViolations(page, `a selected table, ${side}`));

      const commentsToggle = page.getByRole("button", { name: /^Show comments/ });
      await commentsToggle.click();
      await expect(card(page, "users").locator("[data-table-comment]")).toBeVisible();
      await inBothThemes(page, () => expectNoAxeViolations(page, `comments shown, ${side}`));
      await commentsToggle.click();

      const issuesToggle = page.getByRole("button", { name: "Toggle the right panel" });
      if ((await issuesToggle.getAttribute("aria-pressed")) !== "true") {
        await issuesToggle.click();
      }
      await expect(page.getByRole("tabpanel", { name: "Issues" })).toBeVisible();
      await inBothThemes(page, () => expectNoAxeViolations(page, `the Issues panel, ${side}`));

      await openColumnMenuItem(page, "Edit link to users.id");
      await expect(page.getByRole("dialog", { name: /^Relationship between/ })).toBeVisible();
      await inBothThemes(page, () =>
        expectNoAxeViolations(page, `the relationship popup, ${side}`),
      );
    });

    test(`TH-04.4 presentation mode (${side})`, async ({ page }) => {
      await openSample(page, side);
      await page.getByRole("button", { name: "Present", exact: true }).click();
      await expect(page.getByRole("toolbar", { name: "Presentation tools" })).toBeVisible();
      await inBothThemes(page, () => expectNoAxeViolations(page, `presentation mode, ${side}`));
    });

    test(`TH-04.4 the keyboard shortcuts sheet and the command palette (${side})`, async ({
      page,
    }) => {
      await openSample(page, side);
      await inBothThemes(page, async () => {
        await checkDialog(
          page,
          "Keyboard shortcuts",
          () => page.keyboard.press("ControlOrMeta+/"),
          `the shortcuts sheet, ${side}`,
        );
        await checkDialog(
          page,
          "Command palette",
          () => page.keyboard.press("ControlOrMeta+k"),
          `the command palette, ${side}`,
        );
      });
    });

    test(`TH-04.4 the About dialog (${side})`, async ({ page }) => {
      await openSample(page, side);
      await inBothThemes(page, () =>
        checkDialog(
          page,
          "About DBTableSketch",
          async () => {
            await page.getByRole("button", { name: "Help", exact: true }).click();
            await page.getByRole("menuitem", { name: "About DBTableSketch" }).click();
          },
          `the About dialog, ${side}`,
        ),
      );
    });
  }

  for (const side of sides) {
    test(`TH-04.4 IM-14.1 the import dialog on each step (${side})`, async ({ page }) => {
      // Ten scans of about three seconds each on CI.
      test.setTimeout(120_000);
      await openSample(page, side);
      await inBothThemes(page, async () => {
        await page.keyboard.press("ControlOrMeta+i");
        const dialog = importDialog(page);
        await expectStep(dialog, "Source");
        await expectNoAxeViolations(page, `the import dialog on Source, ${side}`);
        await dialog.getByRole("button", { name: "How to get your schema" }).click();
        await expect(dialog.locator("[data-schema-command]").first()).toBeVisible();
        await expectNoAxeViolations(page, `the import dialog with the schema help, ${side}`);
        await pasteAndGoNext(dialog, dbmlWithAnError);
        await expect(dialog.getByRole("alert")).toBeVisible();
        await expectNoAxeViolations(page, `the import dialog with a problem, ${side}`);
        await pasteAndGoNext(dialog, sqlWithAClashAndALongLog);
        await expect(dialog.getByRole("radio", { name: /^Keep both/ })).toBeVisible();
        await expectNoAxeViolations(page, `the import dialog on Options, ${side}`);
        await showReview(dialog);
        await expectNoAxeViolations(page, `the import dialog on Review, ${side}`);
        await page.keyboard.press("Escape");
        await expect(dialog).toHaveCount(0);
      });
    });

    test(`TH-04.4 IM-16.2 the import dialog with files on GitHub (${side})`, async ({ page }) => {
      await answerGithub(page, {}, { otherStatus: 200 });
      await openSample(page, side);
      await inBothThemes(page, async () => {
        await page.keyboard.press("ControlOrMeta+i");
        const dialog = importDialog(page);
        await enterGithubAddress(dialog, "https://github.com/octocat/shop");
        await expect(dialog.getByText("4 schema files found. Pick one.")).toBeVisible();
        await expectNoAxeViolations(page, `the import dialog with files on GitHub, ${side}`);
        await page.keyboard.press("Escape");
        await expect(dialog).toHaveCount(0);
      });
    });

    test(`TH-04.4 the code editor in Code and Split (${side})`, async ({ page }) => {
      // Eight axe runs on a full editor take longer than the default 30 seconds on a slow runner.
      test.setTimeout(120_000);
      await openSample(page, side);
      await inBothThemes(page, async () => {
        for (const view of ["Code", "Split"] as const) {
          await showView(page, view);
          await expectNoAxeViolations(page, `the editor in ${view}, ${side}`);
        }
        await codeText(page).click();
        await page.keyboard.press("ControlOrMeta+f");
        await expect(page.getByRole("textbox", { name: "Find" })).toBeFocused();
        await expectNoAxeViolations(page, `find in the code editor, ${side}`);
        await page.keyboard.press("Escape");
        // A mistake and a notice, with the schema waiting on the canvas.
        await putCursorBehind(page, "");
        await page.keyboard.insertText("TablePartial base {\n}\nTable drafts [");
        await expect(codeErrorCount(page)).toBeVisible();
        await expect(schemaPauseNotice(page)).toBeVisible();
        await expectNoAxeViolations(page, `the code with errors, ${side}`);
        await page.keyboard.press("ControlOrMeta+z");
        await expect(codeErrorCount(page)).toHaveCount(0);
      });
    });

    test(`TH-04.4 the Diagram settings dialog (${side})`, async ({ page }) => {
      await openSample(page, side);
      await inBothThemes(page, () =>
        checkDialog(
          page,
          "Diagram settings",
          () => openFileMenuItem(page, /^Diagram settings/),
          `the Diagram settings dialog, ${side}`,
        ),
      );
    });
  }

  test("TH-04.4 the History tab and the version dialogs on the design preview", async ({
    page,
  }) => {
    // Ten axe runs on a full editor take longer than the default 30 seconds.
    test.setTimeout(120_000);
    await openSample(page, "preview");
    await openFileMenuItem(page, /^Version history/);
    const row = page.getByRole("button", { name: /^First draft, tagged / });
    const chooseRowItem = async (itemName: string) => {
      await row.press("Shift+F10");
      await page.getByRole("menuitem", { name: itemName }).click();
    };
    await expect(row).toBeVisible();
    await inBothThemes(page, async () => {
      await expectNoAxeViolations(page, "the History tab");
      await checkDialog(
        page,
        "Tag a version",
        async () => {
          await openFileMenuItem(page, /^Tag a version/);
          const dialog = page.getByRole("dialog", { name: "Tag a version" });
          await dialog.getByLabel("Name").fill("a".repeat(101));
          await dialog.getByLabel("Note").fill("n".repeat(2001));
          await expect(dialog.getByRole("alert")).toHaveCount(2);
        },
        "the Tag a version dialog",
      );
      await checkDialog(
        page,
        "Restore First draft?",
        () => chooseRowItem("Restore"),
        "the Restore dialog",
      );
      await checkDialog(
        page,
        'Delete version "First draft"?',
        () => chooseRowItem("Delete version"),
        "the Delete version dialog",
      );
    });
    // Without versions the tab shows its empty state.
    for (const versionName of ["First draft", "Reviewed with the team"]) {
      await page
        .getByRole("button", { name: new RegExp(`^${versionName}, tagged `) })
        .press("Shift+F10");
      await page.getByRole("menuitem", { name: "Delete version" }).click();
      await page.getByRole("dialog").getByRole("button", { name: "Delete version" }).click();
      await expect(page.getByRole("dialog")).toHaveCount(0);
    }
    await expect(page.getByText("No versions yet.")).toBeVisible();
    // A message that is fading is not checked.
    await expect(page.locator("[data-sonner-toast]")).toHaveCount(0, { timeout: 15_000 });
    await inBothThemes(page, () => expectNoAxeViolations(page, "the empty History tab"));
  });

  test("TH-04.4 a version's page, and one that is not there", async ({ page }) => {
    await page.goto(`${basePath}/d/online-shop/versions/first-draft`);
    await expectVersionPage(page, "First draft");
    await inBothThemes(page, () => expectNoAxeViolations(page, "a version's page"));

    await page.goto(`${basePath}/d/online-shop/versions/no-such-version`);
    await expect(page.getByTestId("editor-problem")).toBeVisible();
    await inBothThemes(page, () => expectNoAxeViolations(page, "a version that is not there"));
  });

  test("TH-04.4 compare mode on the design preview", async ({ page }) => {
    await page.goto(`${basePath}/d/online-shop?compare=first-draft`);
    await expectComparison(page, "First draft");
    await inBothThemes(page, () => expectNoAxeViolations(page, "compare mode"));
    await page.getByRole("button", { name: "Next change" }).click();
    await inBothThemes(page, () => expectNoAxeViolations(page, "compare mode at a change"));
    await compareView(page, "List").click();
    await expect(changeList(page)).toBeVisible();
    await inBothThemes(page, () => expectNoAxeViolations(page, "the list of changes"));
    await showUnchanged(page).check();
    await inBothThemes(page, () => expectNoAxeViolations(page, "the list with unchanged tables"));
  });

  test("TH-04.4 compare mode on the real editor, over the editor behind it", async ({ page }) => {
    await withoutFileSystemAccess(page);
    await openBlogFromTheList(page);
    await saveInBrowser(page);
    await tagVersion(page, "First draft");
    await openHistoryTab(page);
    await compareWithCurrent(page, "First draft");
    // The "Tagged" message has too little contrast while it fades out.
    await expect(page.locator("[data-sonner-toast]")).toHaveCount(0, { timeout: 10_000 });
    await inBothThemes(page, () => expectNoAxeViolations(page, "compare mode, nothing changed"));
    await compareView(page, "List").click();
    await inBothThemes(page, () => expectNoAxeViolations(page, "an empty list of changes"));
  });

  // The preview links columns inline in the Tables list.
  test("TH-04.4 the Link column dialog", async ({ page }) => {
    await openSample(page, "real");
    await inBothThemes(page, () =>
      checkDialog(
        page,
        /^Link/,
        () => openColumnMenuItem(page, /^Link to/),
        "the Link column dialog",
      ),
    );
  });

  test("TH-04.4 the Reset all positions dialog", async ({ page }) => {
    await openSample(page, "preview");
    await inBothThemes(page, () =>
      checkDialog(
        page,
        "Are you sure you want to reset all positions?",
        async () => {
          await page.getByRole("button", { name: "More canvas options" }).click();
          await page.getByRole("menuitem", { name: /^Reset all positions/ }).click();
        },
        "the Reset all positions dialog",
      ),
    );
  });

  test("TH-04.4 the New diagram dialog", async ({ page }) => {
    await page.goto(`${basePath}/`);
    await expect(page.getByRole("heading", { level: 1, name: "Your diagrams" })).toBeVisible();
    await inBothThemes(page, () =>
      checkDialog(
        page,
        "New diagram",
        () => page.getByRole("button", { name: "New diagram" }).click(),
        "the New diagram dialog",
      ),
    );
  });

  test("TH-04.4 the Delete diagram dialog", async ({ page }) => {
    await page.goto(`${basePath}/`);
    await expect(page.getByText("No diagrams in this browser yet")).toBeVisible();
    await saveDiagramsInBrowser(page, [
      { id: "blog", name: "Blog", dialect: "postgresql", tableCount: 3, savedAt: minutesAgo(5) },
    ]);
    await page.reload();
    await inBothThemes(page, () =>
      checkDialog(
        page,
        'Delete "Blog"?',
        async () => {
          await page.getByRole("button", { name: "Actions for Blog" }).click();
          await page.getByRole("menuitem", { name: "Delete" }).click();
        },
        "the Delete diagram dialog",
      ),
    );
  });

  for (const colorScheme of colorSchemes) {
    test(`TH-04.4 the Leave without saving dialog (${colorScheme})`, async ({ page }) => {
      await page.emulateMedia({ colorScheme });
      await withoutFileSystemAccess(page);
      await openBlogFromTheList(page);
      await saveInBrowser(page);
      await renameDiagram(page, "Company blog");
      await checkDialog(
        page,
        "Save changes before leaving?",
        () => page.getByRole("link", { name: "Back to your diagrams" }).click(),
        "the Leave without saving dialog",
        "Cancel",
      );
    });
  }

  test("TH-04.4 a read-only tab", async ({ page, context }) => {
    await withoutFileSystemAccess(page);
    await openBlogFromTheList(page);
    await saveInBrowser(page);
    const secondTab = await context.newPage();
    await secondTab.goto(`${basePath}/d/${blogId}`);
    await expect(secondTab.getByTestId("read-only-banner")).toContainText("read-only here");
    await inBothThemes(secondTab, () => expectNoAxeViolations(secondTab, "a read-only tab"));
  });
});
