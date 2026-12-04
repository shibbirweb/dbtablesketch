// The real canvas matches the design preview pixel for pixel (CV-19.3, CV-19.4): both preview
// samples, opened in the preview and in the real editor in the same run, light and dark, compared
// object by object. Only anti-aliased edge pixels may differ; no baseline image is stored, so the
// comparison passes on any operating system as long as both sides look the same. What the real
// canvas cannot draw yet is listed in design-parity-pages.ts and hidden in both.
import { expect, test, type Browser, type TestInfo } from "@playwright/test";

import {
  comparisonLevels,
  compareElements,
  compareRect,
  type CanvasSide,
  type ComparisonLevel,
  type Comparison,
  diagramRectOf,
  acceptedGroupAreas,
  openPreview,
  openRealEditor,
  previewTableRect,
  readFixture,
  type Point,
  type SampleId,
  screenPoint,
} from "./design-parity-pages";

const samples: { id: SampleId; name: string }[] = [
  { id: "online-shop", name: "online shop" },
  { id: "blog", name: "Blog" },
];
const themes = ["light", "dark"] as const;
type Theme = (typeof themes)[number];

// A window large enough for either sample at 100%, at one device pixel per CSS pixel, so both
// canvases rasterize the same way on every machine. Text is drawn in grayscale, as on macOS:
// Chromium on Linux picks LCD (colored) antialiasing per compositing layer, and keeps it on a
// table card the preview resizes in place (Table names only) while the real canvas mounts a
// new node for it, drawn in grayscale; the same text then differs in every glyph pixel.
// Without LCD text Chromium also prefers to give boxes their own layer, and the preview's
// scrolling board got one (it overlaps the table cards' layers) while the real canvas still
// draws its groups on the page's layer. Chromium's software rasterizer on x86 then drew one
// point of a group's dashed corner a few levels apart on the two layers (dark theme), so the
// second flag keeps the layers Chromium makes when LCD text is on: both canvases draw their
// groups on the page's layer, as before the first flag.
test.use({
  viewport: { width: 3000, height: 1800 },
  deviceScaleFactor: 1,
  launchOptions: { args: ["--disable-lcd-text", "--disable-prefer-compositing-to-lcd-text"] },
});
test.describe.configure({ mode: "parallel" });

async function openBoth(
  browser: Browser,
  sampleId: SampleId,
  theme: Theme,
  level: ComparisonLevel,
): Promise<{ preview: CanvasSide; real: CanvasSide; close: () => Promise<void> }> {
  const contextOptions = {
    viewport: { width: 3000, height: 1800 },
    deviceScaleFactor: 1,
    colorScheme: theme,
    reducedMotion: "reduce" as const,
  };
  const previewContext = await browser.newContext(contextOptions);
  const realContext = await browser.newContext(contextOptions);
  const preview = await openPreview(await previewContext.newPage(), sampleId, level);
  const real = await openRealEditor(await realContext.newPage(), sampleId, level, preview);
  return {
    preview,
    real,
    close: async () => {
      await previewContext.close();
      await realContext.close();
    },
  };
}

function expectNoDifferences(comparisons: Comparison[]): void {
  const different = comparisons.filter((comparison) => comparison.differentPixels > 0);
  expect(
    different.map(
      (comparison) =>
        `${comparison.label}: ${comparison.differentPixels} of ${comparison.width * comparison.height} pixels`,
    ),
    "objects that differ from the design preview (images attached to the test)",
  ).toEqual([]);
}

/**
 * Each group, note, table and line at a level. At the 50% level the groups' accepted
 * difference (border corners and folder icon) applies (design-parity-pages.ts, `acceptedGroupPixels`), in every object
 * whose picture takes in a corner.
 */
async function compareEveryObject(
  testInfo: TestInfo,
  preview: CanvasSide,
  real: CanvasSide,
  sampleId: SampleId,
  level: ComparisonLevel,
): Promise<Comparison[]> {
  const { diagram } = readFixture(sampleId);
  const comparisons: Comparison[] = [];
  const acceptedAreas = level.acceptsGroupDifference ? await acceptedGroupAreas(preview) : [];
  // Every group region and note (CV-19.3), as the shared components draw them.
  for (const group of diagram.schema.groups) {
    // The preview's own id: the fixture renames a group that shares a table's id.
    const previewGroupId = group.id.replace(/-group$/, "");
    const rect = await diagramRectOf(preview, `[data-group-region="${previewGroupId}"]`);
    comparisons.push(
      await compareRect(testInfo, preview, real, `group ${group.id}`, rect, 12, acceptedAreas),
    );
  }
  for (const note of diagram.schema.notes) {
    const rect = await diagramRectOf(preview, `[data-note-node="${note.id}"]`);
    comparisons.push(
      await compareRect(testInfo, preview, real, `note ${note.id}`, rect, 12, acceptedAreas),
    );
  }
  for (const table of diagram.schema.tables) {
    const rect = await previewTableRect(preview, table.id);
    comparisons.push(
      await compareRect(testInfo, preview, real, `table ${table.id}`, rect, 12, acceptedAreas),
    );
  }
  for (const relationship of diagram.schema.relationships) {
    const hitPath = `[data-relationship-hit="${relationship.id}"]`;
    const rect = await diagramRectOf(preview, hitPath);
    comparisons.push(
      await compareRect(testInfo, preview, real, `line ${relationship.id}`, rect, 4, acceptedAreas),
    );
  }
  return comparisons;
}

for (const sample of samples) {
  for (const theme of themes) {
    test(`CV-19.3 every table, group, note and line of the ${sample.name} matches the design preview at 100% in the ${theme} theme`, async ({
      browser,
    }, testInfo) => {
      test.setTimeout(120_000);
      const { preview, real, close } = await openBoth(
        browser,
        sample.id,
        theme,
        comparisonLevels[0]!,
      );
      expectNoDifferences(
        await compareEveryObject(testInfo, preview, real, sample.id, comparisonLevels[0]!),
      );
      await close();
    });

    for (const level of comparisonLevels.slice(1)) {
      test(`CV-19.4 the ${sample.name} at the ${level.name} level of detail matches the design preview in the ${theme} theme`, async ({
        browser,
      }, testInfo) => {
        test.setTimeout(120_000);
        const { preview, real, close } = await openBoth(browser, sample.id, theme, level);
        expectNoDifferences(await compareEveryObject(testInfo, preview, real, sample.id, level));
        await close();
      });
    }
  }
}

/** A table whose header both canvases can be pointed at: the first one of the sample. */
async function headerPoint(side: CanvasSide, tableId: string) {
  const rect = await diagramRectOf(
    side,
    side.name === "preview"
      ? `[data-table-node="${tableId}"]`
      : `.svelte-flow__node[data-id="${tableId}"] [data-table-node]`,
  );
  return screenPoint(side, { x: rect.x + rect.width / 2, y: rect.y + 17 });
}

for (const theme of themes) {
  test(`CV-19.4 a hovered and a selected table match the design preview in the ${theme} theme`, async ({
    browser,
  }, testInfo) => {
    test.setTimeout(120_000);
    const { preview, real, close } = await openBoth(
      browser,
      "online-shop",
      theme,
      comparisonLevels[0]!,
    );
    const comparisons: Comparison[] = [];
    for (const [state, tableId] of [
      ["hovered", "orders"],
      ["selected", "products"],
    ] as const) {
      for (const side of [preview, real]) {
        const point = await headerPoint(side, tableId);
        await side.page.mouse.move(point.x, point.y);
        if (state === "selected") {
          await side.page.mouse.click(point.x, point.y);
          // Away from the table, so only the selection shows.
          await side.page.mouse.move(side.canvasBox.x + 4, side.canvasBox.y + 4);
        }
        await side.page.waitForTimeout(150);
      }
      if (state === "selected") {
        await expect(preview.page.locator(`[data-table-node="${tableId}"]`)).toHaveAttribute(
          "aria-pressed",
          "true",
        );
        await expect(real.page.locator(`.svelte-flow__node[data-id="${tableId}"]`)).toHaveClass(
          /selected/,
        );
      }
      const rect = await previewTableRect(preview, tableId);
      comparisons.push(
        await compareRect(testInfo, preview, real, `${state} table ${tableId}`, rect),
      );
    }
    expectNoDifferences(comparisons);
    await close();
  });
}

for (const theme of themes) {
  test(`TB-13.1 a collapsed table and the lines meeting its header match the design preview in the ${theme} theme`, async ({
    browser,
  }, testInfo) => {
    test.setTimeout(120_000);
    const { preview, real, close } = await openBoth(
      browser,
      "online-shop",
      theme,
      comparisonLevels[0]!,
    );
    const tableId = "users";
    for (const side of [preview, real]) {
      const point = await headerPoint(side, tableId);
      await side.page.mouse.move(point.x, point.y);
      await side.page.locator(`[data-collapse-toggle="${tableId}"]`).click();
      await expect(
        side.page.locator(`[data-table-node="${tableId}"] [data-collapsed-count]`),
      ).toBeVisible();
      // Away from the table, so it is drawn neither hovered nor selected.
      await side.page.mouse.move(side.canvasBox.x + 4, side.canvasBox.y + 4);
      await side.page.waitForTimeout(150);
    }
    const comparisons: Comparison[] = [
      await compareRect(
        testInfo,
        preview,
        real,
        `collapsed table ${tableId}`,
        await previewTableRect(preview, tableId),
      ),
    ];
    for (const relationshipId of ["orders.user_id->users.id", "user_profiles.user_id->users.id"]) {
      const rect = await diagramRectOf(preview, `[data-relationship-hit="${relationshipId}"]`);
      comparisons.push(
        await compareRect(testInfo, preview, real, `line ${relationshipId}`, rect, 4),
      );
    }
    expectNoDifferences(comparisons);
    await close();
  });
}

for (const theme of themes) {
  test(`TB-14.1 a locked table with its lock icon matches the design preview in the ${theme} theme`, async ({
    browser,
  }, testInfo) => {
    test.setTimeout(120_000);
    const { preview, real, close } = await openBoth(
      browser,
      "online-shop",
      theme,
      comparisonLevels[0]!,
    );
    const tableId = "users";
    for (const side of [preview, real]) {
      const table = side.page.locator(`[data-table-node="${tableId}"]`);
      await table.locator("[data-column-row]").first().click({ button: "right" });
      await side.page
        .locator("[data-canvas-context-menu]")
        .getByRole("menuitem", { name: "Lock in place" })
        .click();
      await expect(table.locator("[data-lock-badge]")).toBeVisible();
      // A click on empty canvas clears the selection, so it is drawn neither hovered nor
      // selected.
      await side.page.mouse.click(side.canvasBox.x + 12, side.canvasBox.y + 60);
      await expect(table).not.toHaveClass(/ring-2/);
      await side.page.mouse.move(side.canvasBox.x + 4, side.canvasBox.y + 4);
      await side.page.waitForTimeout(150);
    }
    expectNoDifferences([
      await compareRect(
        testInfo,
        preview,
        real,
        `locked table ${tableId}`,
        await previewTableRect(preview, tableId),
      ),
    ]);
    await close();
  });
}

for (const theme of themes) {
  test(`CV-24.1 the first-run tips card on an empty diagram matches the design preview in the ${theme} theme`, async ({
    browser,
  }, testInfo) => {
    test.setTimeout(120_000);
    const { preview, real, close } = await openBoth(
      browser,
      "online-shop",
      theme,
      comparisonLevels[0]!,
    );
    for (const side of [preview, real]) {
      await side.page
        .locator('[data-table-node="users"] .table-header')
        .click({ position: { x: 40, y: 12 } });
      await side.page.keyboard.press("ControlOrMeta+a");
      await side.page.keyboard.press("Delete");
      await expect(side.page.locator("[data-table-node]")).toHaveCount(0);
      await expect(side.page.locator("[data-empty-canvas-tips]")).toBeVisible();
      await side.page.mouse.move(0, 0);
      await side.page.waitForTimeout(150);
    }
    expectNoDifferences([
      await compareElements(
        testInfo,
        preview,
        real,
        "first-run tips",
        "[data-empty-canvas-tips]",
        "[data-empty-canvas-tips]",
      ),
    ]);
    await close();
  });
}

for (const theme of themes) {
  test(`CV-04.1 the minimap with every table, group and note and the view's frame matches the design preview in the ${theme} theme`, async ({
    browser,
  }, testInfo) => {
    test.setTimeout(120_000);
    const { preview, real, close } = await openBoth(
      browser,
      "online-shop",
      theme,
      comparisonLevels[0]!,
    );
    // The comparison style hides the overlays; the minimap alone is shown again on both pages.
    for (const side of [preview, real]) {
      await side.page.addStyleTag({
        content: "[data-minimap] { visibility: visible !important; }",
      });
      await expect(side.page.locator("[data-minimap-table]")).toHaveCount(17);
      await side.page.waitForTimeout(150);
    }
    expectNoDifferences([
      await compareElements(testInfo, preview, real, "minimap", "[data-minimap]", "[data-minimap]"),
    ]);
    await close();
  });
}

for (const display of ["Keys only", "Table names only"] as const) {
  for (const theme of themes) {
    test(`CV-04.1 the minimap under ${display} sizes its bounds and groups from the tables as drawn, as the design preview, in the ${theme} theme`, async ({
      browser,
    }, testInfo) => {
      test.setTimeout(120_000);
      const { preview, real, close } = await openBoth(
        browser,
        "online-shop",
        theme,
        comparisonLevels[0]!,
      );
      for (const side of [preview, real]) {
        await chooseInCanvasMenu(side, display);
        await side.page.addStyleTag({
          content: "[data-minimap] { visibility: visible !important; }",
        });
        await expect(side.page.locator("[data-minimap-table]")).toHaveCount(17);
        await side.page.waitForTimeout(150);
      }
      expectNoDifferences([
        await compareElements(
          testInfo,
          preview,
          real,
          `minimap under ${display}`,
          "[data-minimap]",
          "[data-minimap]",
        ),
      ]);
      await close();
    });
  }
}

for (const theme of themes) {
  test(`CV-23.1 a table with an issue badge matches the design preview in the ${theme} theme`, async ({
    browser,
  }, testInfo) => {
    test.setTimeout(120_000);
    const { preview, real, close } = await openBoth(
      browser,
      "online-shop",
      theme,
      comparisonLevels[0]!,
    );
    // Each page counts issues by its own rules, so the comparison hides every badge; a type
    // neither page knows gives users one issue on both, and only its badge is shown.
    const tableId = "users";
    const columnId = "users.email";
    for (const side of [preview, real]) {
      const table = side.page.locator(`[data-table-node="${tableId}"]`);
      await table.locator(`[data-column-row="${columnId}"]`).dblclick();
      const typeField = side.page.locator(`[data-column-type="${columnId}"]`);
      await typeField.fill("geopoint");
      await typeField.press("Enter");
      await side.page.addStyleTag({
        content: `[data-table-node="${tableId}"] [data-issue-badge="${tableId}"] { display: flex !important; }`,
      });
      const badge = table.locator(`[data-issue-badge="${tableId}"]`);
      await expect(badge).toHaveText("1");
      await expect(badge).toBeVisible();
      // A click on empty canvas clears the selection, so it is drawn neither hovered nor
      // selected.
      await side.page.mouse.click(side.canvasBox.x + 12, side.canvasBox.y + 60);
      await expect(table).not.toHaveClass(/ring-2/);
      await side.page.mouse.move(side.canvasBox.x + 4, side.canvasBox.y + 4);
      await side.page.waitForTimeout(150);
    }
    expectNoDifferences([
      await compareRect(
        testInfo,
        preview,
        real,
        `table ${tableId} with an issue badge`,
        await previewTableRect(preview, tableId),
      ),
    ]);
    await close();
  });
}

for (const theme of themes) {
  test(`CV-21.1 focus mode's dimmed tables and lines match the design preview in the ${theme} theme`, async ({
    browser,
  }, testInfo) => {
    test.setTimeout(120_000);
    const { preview, real, close } = await openBoth(
      browser,
      "online-shop",
      theme,
      comparisonLevels[0]!,
    );
    // Orders is focused: products and categories are not linked to it, so they are dimmed and
    // so is the line between them.
    for (const side of [preview, real]) {
      const point = await headerPoint(side, "orders");
      await side.page.mouse.click(point.x, point.y);
      await side.page.keyboard.press("f");
      await expect(side.page.locator('[data-table-node="products"]')).toHaveAttribute(
        "data-dimmed",
        "",
      );
      // Away from the tables, so none is drawn hovered.
      await side.page.mouse.move(side.canvasBox.x + 4, side.canvasBox.y + 4);
      await side.page.waitForTimeout(300);
    }
    const comparisons: Comparison[] = [];
    for (const tableId of ["products", "categories"]) {
      comparisons.push(
        await compareRect(
          testInfo,
          preview,
          real,
          `dimmed table ${tableId}`,
          await previewTableRect(preview, tableId),
        ),
      );
    }
    const relationshipId = "products.category_id->categories.id";
    const rect = await diagramRectOf(preview, `[data-relationship-hit="${relationshipId}"]`);
    comparisons.push(
      await compareRect(testInfo, preview, real, `dimmed line ${relationshipId}`, rect, 4),
    );
    expectNoDifferences(comparisons);
    await close();
  });
}

for (const theme of themes) {
  test(`NV-07.2 the Tables list search's dimmed tables and highlighted columns match the design preview in the ${theme} theme`, async ({
    browser,
  }, testInfo) => {
    test.setTimeout(120_000);
    const { preview, real, close } = await openBoth(
      browser,
      "online-shop",
      theme,
      comparisonLevels[0]!,
    );
    // "categor" keeps categories (its name) and products (its category_id column, highlighted);
    // users does not match, so it is dimmed.
    for (const side of [preview, real]) {
      await side.page.getByRole("tab", { name: "Tables" }).click();
      await side.page
        .getByRole("tabpanel", { name: "Tables" })
        .getByRole("searchbox")
        .fill("categor");
      await expect(side.page.locator('[data-table-node="users"]')).toHaveAttribute(
        "data-dimmed",
        "",
      );
      await expect(
        side.page.locator('[data-column-row="products.category_id"]').first(),
      ).toHaveClass(/is-relationship-end/);
      await side.page.mouse.move(side.canvasBox.x + 4, side.canvasBox.y + 4);
      await side.page.waitForTimeout(300);
    }
    const comparisons: Comparison[] = [];
    for (const tableId of ["users", "products", "categories"]) {
      comparisons.push(
        await compareRect(
          testInfo,
          preview,
          real,
          `table ${tableId} under a search`,
          await previewTableRect(preview, tableId),
        ),
      );
    }
    expectNoDifferences(comparisons);
    await close();
  });
}

for (const theme of themes) {
  test(`CO-04.2 a column's lit attributes toggle and its open attributes row in the Tables list match the design preview in the ${theme} theme`, async ({
    browser,
  }, testInfo) => {
    test.setTimeout(120_000);
    const { preview, real, close } = await openBoth(browser, "blog", theme, comparisonLevels[0]!);
    const toggle = '[data-column-attributes-toggle="users.id"]';
    const attributesRow = '[data-column-attributes="users.id"]';
    for (const side of [preview, real]) {
      await side.page.locator('[data-table-node="users"] [data-column-row="users.id"]').dblclick();
      await side.page.locator(toggle).click();
      await expect(side.page.locator(attributesRow)).toBeVisible();
      // The table selected alone keeps it open in the list without the real list's highlight
      // of a focused column (CO-17), which the preview does not draw.
      await side.page
        .locator('[data-table-node="users"] .table-header')
        .click({ position: { x: 40, y: 12 } });
      await expect(side.page.locator(attributesRow)).toBeVisible();
      await expect(side.page.locator('[data-column-editor="users.id"]')).not.toHaveAttribute(
        "data-selected",
      );
      await side.page.mouse.move(side.canvasBox.x + 4, side.canvasBox.y + 4);
      await side.page.waitForTimeout(300);
    }
    expectNoDifferences([
      await compareElements(testInfo, preview, real, "attributes toggle", toggle, toggle),
      await compareElements(
        testInfo,
        preview,
        real,
        "attributes row",
        attributesRow,
        attributesRow,
      ),
    ]);
    await close();
  });
}

/**
 * Turns the comparison's style off or back on: it hides the canvas controls, so it is off while
 * the canvas `...` menu is used.
 */
function setComparisonStyleOff(side: CanvasSide, isOff: boolean) {
  return side.page.evaluate((turnOff) => {
    for (const style of document.querySelectorAll("style")) {
      if (style.textContent?.includes("visibility: hidden !important")) {
        style.disabled = turnOff;
      }
    }
  }, isOff);
}

/**
 * Picks a column display (CV-22.1), line labels (RL-10.3) or a grid (CV-02.3) in the canvas
 * `...` menu.
 */
async function chooseInCanvasMenu(
  side: CanvasSide,
  name: "Keys only" | "Table names only" | "Kind (1:1, N:1)" | "Constraint name" | "Dots",
) {
  await setComparisonStyleOff(side, true);
  await side.page.getByRole("button", { name: "More canvas options" }).click();
  const item = side.page.getByRole("menuitemradio", { name });
  await item.click();
  await expect(item).toBeHidden();
  await setComparisonStyleOff(side, false);
  // Away from the tables, so none is drawn hovered.
  await side.page.mouse.move(side.canvasBox.x + 4, side.canvasBox.y + 4);
  await side.page.waitForTimeout(300);
}

for (const theme of themes) {
  test(`CV-05.1 the Reset all positions confirmation matches the design preview in the ${theme} theme`, async ({
    browser,
  }, testInfo) => {
    test.setTimeout(120_000);
    const { preview, real, close } = await openBoth(
      browser,
      "online-shop",
      theme,
      comparisonLevels[0]!,
    );
    const dialog = 'role=dialog[name="Are you sure you want to reset all positions?"]';
    for (const side of [preview, real]) {
      await setComparisonStyleOff(side, true);
      await side.page.getByRole("button", { name: "More canvas options" }).click();
      await side.page.getByRole("menuitem", { name: "Reset all positions…" }).click();
      await expect(side.page.locator(dialog)).toBeVisible();
      await setComparisonStyleOff(side, false);
      await side.page.mouse.move(side.canvasBox.x + 4, side.canvasBox.y + 4);
      await side.page.waitForTimeout(300);
    }
    expectNoDifferences([
      await compareElements(testInfo, preview, real, "reset positions dialog", dialog, dialog),
    ]);
    await close();
  });
}

for (const display of ["Keys only", "Table names only"] as const) {
  for (const theme of themes) {
    test(`CV-22.1 every table, group, note and line under ${display} matches the design preview in the ${theme} theme`, async ({
      browser,
    }, testInfo) => {
      test.setTimeout(120_000);
      const level = comparisonLevels[0]!;
      const { preview, real, close } = await openBoth(browser, "online-shop", theme, level);
      for (const side of [preview, real]) {
        await chooseInCanvasMenu(side, display);
      }
      expectNoDifferences(await compareEveryObject(testInfo, preview, real, "online-shop", level));
      await close();
    });
  }
}

for (const labels of ["Kind (1:1, N:1)", "Constraint name"] as const) {
  for (const theme of themes) {
    test(`RL-10.3 every line labelled with its ${labels === "Constraint name" ? "constraint name" : "kind"}, and every table, group and note, matches the design preview in the ${theme} theme`, async ({
      browser,
    }, testInfo) => {
      test.setTimeout(120_000);
      const level = comparisonLevels[0]!;
      const { preview, real, close } = await openBoth(browser, "online-shop", theme, level);
      for (const side of [preview, real]) {
        await chooseInCanvasMenu(side, labels);
      }
      // Each label on its own too: a label is wider than a short line's box.
      const { diagram } = readFixture("online-shop");
      const labelledLineIds = diagram.schema.relationships.map((relationship) => relationship.id);
      await expect(real.page.locator("[data-line-label]:visible")).toHaveCount(
        labelledLineIds.length,
      );
      const labelComparisons: Comparison[] = [];
      for (const relationshipId of labelledLineIds) {
        const rect = await diagramRectOf(preview, `[data-line-label="${relationshipId}"]`);
        labelComparisons.push(
          await compareRect(testInfo, preview, real, `label ${relationshipId}`, rect, 4),
        );
      }
      expectNoDifferences([
        ...labelComparisons,
        ...(await compareEveryObject(testInfo, preview, real, "online-shop", level)),
      ]);
      await close();
    });
  }
}

for (const level of comparisonLevels.slice(0, 2)) {
  for (const theme of themes) {
    test(`CV-02.3 the dot grid around every table, group, note and line matches the design preview at ${level.name} in the ${theme} theme`, async ({
      browser,
    }, testInfo) => {
      test.setTimeout(120_000);
      const { preview, real, close } = await openBoth(browser, "online-shop", theme, level);
      for (const side of [preview, real]) {
        await chooseInCanvasMenu(side, "Dots");
        await expect(side.page.locator("[data-dot-grid]")).toHaveCount(1);
      }
      // A strip of empty canvas above the diagram, only dots, and every object with the dots
      // around it.
      const { diagram } = readFixture("online-shop");
      const positions = Object.values(diagram.layout.tables);
      const top = Math.min(...positions.map((position) => position.y));
      const left = Math.min(...positions.map((position) => position.x));
      const emptyStrip = { x: left - 40, y: top - 64, width: 600, height: 56 };
      expectNoDifferences([
        await compareRect(testInfo, preview, real, "empty canvas", emptyStrip, 0),
        ...(await compareEveryObject(testInfo, preview, real, "online-shop", level)),
      ]);
      await close();
    });
  }
}

/** A point on a line, as a share of its length, in diagram units (from the preview's path). */
async function pointOnLine(preview: CanvasSide, relationshipId: string, share: number) {
  return preview.page
    .locator(`[data-relationship-hit="${relationshipId}"]`)
    .evaluate((element, wantedShare) => {
      const path = element as SVGPathElement;
      const point = path.getPointAtLength(path.getTotalLength() * wantedShare);
      return { x: point.x, y: point.y };
    }, share);
}

for (const theme of themes) {
  test(`CV-19.4 a selected line with its popup, collapsed and expanded, and its handles matches the design preview in the ${theme} theme`, async ({
    browser,
  }, testInfo) => {
    test.setTimeout(120_000);
    const { preview, real, close } = await openBoth(
      browser,
      "online-shop",
      theme,
      comparisonLevels[0]!,
    );
    const relationshipId = "payments.order_id->orders.id";
    const point = await pointOnLine(preview, relationshipId, 0.3);
    for (const side of [preview, real]) {
      const screen = screenPoint(side, point);
      await side.page.mouse.click(screen.x, screen.y);
      await side.page.mouse.move(side.canvasBox.x + 4, side.canvasBox.y + 4);
      await side.page.waitForTimeout(150);
    }
    // Both really show the line selected: dashed, with its grip.
    await expect(
      preview.page.locator(
        `g:has(> [data-relationship-hit="${relationshipId}"]) .relationship-line-selected`,
      ),
    ).toHaveCount(1);
    await expect(real.page.locator(`[data-relationship-edge="${relationshipId}"]`)).toHaveClass(
      /is-selected/,
    );
    await expect(real.page.locator(`[data-relationship-grip="${relationshipId}"]`)).toBeVisible();
    // Both draw its segment and corner handles (RL-12.1), which the line's comparison includes.
    for (const side of [preview, real]) {
      await expect(side.page.locator("[data-line-corner]")).toHaveCount(2);
    }
    const previewPopup = '[role="dialog"][aria-label^="Relationship"]';
    const realPopup = '[data-testid="relationship-popup"]';
    const comparisons: Comparison[] = [
      await compareElements(testInfo, preview, real, "popup", previewPopup, realPopup),
    ];
    // The popup sits at the same place beside the line on both.
    const previewPopupBox = (await preview.page.locator(previewPopup).boundingBox())!;
    const realPopupBox = (await real.page.locator(realPopup).boundingBox())!;
    expect(Math.round(realPopupBox.x - real.origin.x), "the popup's place, across the canvas").toBe(
      Math.round(previewPopupBox.x - preview.origin.x),
    );
    expect(Math.round(realPopupBox.y - real.origin.y), "the popup's place, down the canvas").toBe(
      Math.round(previewPopupBox.y - preview.origin.y),
    );
    // Expanded, with the two ends and the flow arrow between them (RL-04.2).
    for (const [side, selector] of [
      [preview, previewPopup],
      [real, realPopup],
    ] as const) {
      await side.page.locator(selector).getByRole("button", { name: "Options" }).click();
      await side.page.mouse.move(side.canvasBox.x + 4, side.canvasBox.y + 4);
      await side.page.waitForTimeout(150);
    }
    comparisons.push(
      await compareElements(testInfo, preview, real, "expanded popup", previewPopup, realPopup),
    );
    // The line with its grip, the popup moved out of the way on both.
    for (const [side, selector] of [
      [preview, previewPopup],
      [real, realPopup],
    ] as const) {
      await side.page.addStyleTag({ content: `${selector} { visibility: hidden !important; }` });
    }
    const rect = await diagramRectOf(preview, `[data-relationship-hit="${relationshipId}"]`);
    comparisons.push(
      await compareRect(testInfo, preview, real, `selected line ${relationshipId}`, rect, 16),
    );
    expectNoDifferences(comparisons);
    await close();
  });
}

for (const theme of themes) {
  test(`RL-04.3 a hovered line, its two columns and its tooltip match the design preview in the ${theme} theme`, async ({
    browser,
  }, testInfo) => {
    test.setTimeout(120_000);
    const { preview, real, close } = await openBoth(
      browser,
      "online-shop",
      theme,
      comparisonLevels[0]!,
    );
    const relationshipId = "orders.user_id->users.id";
    const point = await pointOnLine(preview, relationshipId, 0.5);
    for (const side of [preview, real]) {
      const screen = screenPoint(side, point);
      await side.page.mouse.move(screen.x, screen.y - 40);
      await side.page.mouse.move(screen.x, screen.y, { steps: 4 });
      await expect(side.page.locator("[data-line-hover-label]")).toBeVisible();
      await side.page.waitForTimeout(150);
    }
    const lineRect = await diagramRectOf(preview, `[data-relationship-hit="${relationshipId}"]`);
    const tooltip = "[data-line-hover-label]";
    const comparisons: Comparison[] = [
      await compareElements(testInfo, preview, real, "hovered line tooltip", tooltip, tooltip),
      await compareRect(testInfo, preview, real, `hovered line ${relationshipId}`, lineRect, 16),
    ];
    // Both tables, with the line's two columns highlighted.
    for (const tableId of ["users", "orders"]) {
      const rect = await previewTableRect(preview, tableId);
      comparisons.push(
        await compareRect(testInfo, preview, real, `table ${tableId} at the hovered line`, rect),
      );
    }
    expectNoDifferences(comparisons);
    await close();
  });
}

const contextMenu = "[data-canvas-context-menu]";

for (const theme of themes) {
  test(`RL-12.5 a hand-shaped line's expanded popup and right-click menu, with Tidy line and Reset line, match the design preview in the ${theme} theme`, async ({
    browser,
  }, testInfo) => {
    test.setTimeout(120_000);
    const { preview, real, close } = await openBoth(
      browser,
      "online-shop",
      theme,
      comparisonLevels[0]!,
    );
    // Shaped by hand in the sample with 4 corners, so both offer Tidy line.
    const relationshipId = "shipments.order_id->orders.id";
    const point = await pointOnLine(preview, relationshipId, 0.5);
    const menuPoint = await pointOnLine(preview, relationshipId, 0.2);
    const previewPopup = '[role="dialog"][aria-label^="Relationship"]';
    const realPopup = '[data-testid="relationship-popup"]';
    for (const [side, selector] of [
      [preview, previewPopup],
      [real, realPopup],
    ] as const) {
      const screen = screenPoint(side, point);
      await side.page.mouse.click(screen.x, screen.y);
      await side.page.locator(selector).getByRole("button", { name: "Options" }).click();
      await expect(side.page.getByRole("button", { name: "Tidy line" })).toBeVisible();
      await expect(side.page.getByRole("button", { name: "Reset line" })).toBeVisible();
      await side.page.mouse.move(side.canvasBox.x + 4, side.canvasBox.y + 4);
      await side.page.waitForTimeout(150);
    }
    const comparisons: Comparison[] = [
      await compareElements(
        testInfo,
        preview,
        real,
        "hand-shaped line's expanded popup",
        previewPopup,
        realPopup,
      ),
    ];
    // The menu on its own: the popup closed first on both.
    for (const side of [preview, real]) {
      await side.page.keyboard.press("Escape");
      const screen = screenPoint(side, menuPoint);
      await side.page.mouse.click(screen.x, screen.y, { button: "right" });
      const menu = side.page.locator(contextMenu);
      await expect(menu.getByRole("menuitem", { name: /^Tidy line/ })).toBeVisible();
      await expect(menu.getByRole("menuitem", { name: /^Reset line/ })).toBeVisible();
      await side.page.waitForTimeout(150);
    }
    comparisons.push(
      await compareElements(
        testInfo,
        preview,
        real,
        "hand-shaped line menu",
        contextMenu,
        contextMenu,
      ),
    );
    expectNoDifferences(comparisons);
    await close();
  });
}

for (const theme of themes) {
  test(`CV-19.4 several selected tables, the lasso while drawn and the several-tables Inspector match the design preview in the ${theme} theme`, async ({
    browser,
  }, testInfo) => {
    test.setTimeout(120_000);
    const { preview, real, close } = await openBoth(
      browser,
      "online-shop",
      theme,
      comparisonLevels[0]!,
    );
    const comparisons: Comparison[] = [];
    for (const side of [preview, real]) {
      const users = await headerPoint(side, "users");
      const orders = await headerPoint(side, "orders");
      await side.page.mouse.click(users.x, users.y);
      await side.page.keyboard.down("Shift");
      await side.page.mouse.click(orders.x, orders.y);
      await side.page.keyboard.up("Shift");
      await side.page.mouse.move(side.canvasBox.x + 4, side.canvasBox.y + 4);
      await side.page.waitForTimeout(150);
    }
    for (const tableId of ["users", "orders"]) {
      const rect = await previewTableRect(preview, tableId);
      comparisons.push(
        await compareRect(testInfo, preview, real, `selected table ${tableId}`, rect),
      );
    }
    // The same component on both, the Group field included.
    const inspector = 'section[aria-label="Selected tables"]';
    comparisons.push(
      await compareElements(
        testInfo,
        preview,
        real,
        "several-tables Inspector",
        inspector,
        inspector,
      ),
    );

    // Escape clears the selection; the last clicked table keeps the focus, and after a key it
    // shows its focus ring.
    for (const side of [preview, real]) {
      await side.page.keyboard.press("Escape");
      await side.page.waitForTimeout(150);
    }
    const usersRect = await previewTableRect(preview, "users");
    const ordersRect = await previewTableRect(preview, "orders");
    comparisons.push(
      await compareRect(testInfo, preview, real, "focused table orders", ordersRect),
    );

    // The lasso while drawn, with the tables it touches highlighted.
    for (const side of [preview, real]) {
      const start = screenPoint(side, { x: usersRect.x + 40, y: usersRect.y - 70 });
      const end = screenPoint(side, { x: ordersRect.x + 20, y: ordersRect.y + 20 });
      await side.page.keyboard.down("Shift");
      await side.page.mouse.move(start.x, start.y);
      await side.page.mouse.down();
      await side.page.mouse.move(end.x, end.y, { steps: 6 });
      await side.page.waitForTimeout(150);
    }
    const lassoRect = await diagramRectOf(preview, "[data-lasso]");
    comparisons.push(await compareRect(testInfo, preview, real, "lasso", lassoRect, 4));
    for (const side of [preview, real]) {
      await side.page.mouse.up();
      await side.page.keyboard.up("Shift");
    }
    expectNoDifferences(comparisons);
    await close();
  });

  test(`CV-19.4 the right-click menus of a table, several tables, a line, the canvas, a group and a note match the design preview in the ${theme} theme`, async ({
    browser,
  }, testInfo) => {
    test.setTimeout(120_000);
    const { preview, real, close } = await openBoth(
      browser,
      "online-shop",
      theme,
      comparisonLevels[0]!,
    );
    const comparisons: Comparison[] = [];
    const openMenus = async (label: string, point: (side: CanvasSide) => Promise<Point>) => {
      for (const side of [preview, real]) {
        const at = await point(side);
        await side.page.mouse.click(at.x, at.y, { button: "right" });
        await expect(side.page.locator(contextMenu)).toBeVisible();
        await side.page.waitForTimeout(150);
      }
      comparisons.push(
        await compareElements(testInfo, preview, real, label, contextMenu, contextMenu),
      );
      for (const side of [preview, real]) {
        await side.page.keyboard.press("Escape");
        await expect(side.page.locator(contextMenu)).toHaveCount(0);
      }
    };
    const usersRect = await previewTableRect(preview, "users");
    await openMenus("table menu", async (side) =>
      screenPoint(side, { x: usersRect.x + 60, y: usersRect.y + 48 }),
    );
    for (const side of [preview, real]) {
      const orders = await headerPoint(side, "orders");
      const orderItems = await headerPoint(side, "order_items");
      await side.page.mouse.click(orders.x, orders.y);
      await side.page.keyboard.down("Shift");
      await side.page.mouse.click(orderItems.x, orderItems.y);
      await side.page.keyboard.up("Shift");
    }
    await openMenus("several-tables menu", async (side) => headerPoint(side, "order_items"));
    const line = await pointOnLine(preview, "payments.order_id->orders.id", 0.3);
    await openMenus("line menu", async (side) => screenPoint(side, line));
    await openMenus("canvas menu", async (side) =>
      screenPoint(side, { x: usersRect.x + 40, y: usersRect.y - 70 }),
    );
    const salesHeader = await diagramRectOf(preview, '[data-group-header="sales"]');
    await openMenus("group menu", async (side) =>
      screenPoint(side, { x: salesHeader.x + 60, y: salesHeader.y + salesHeader.height / 2 }),
    );
    const noteRect = await diagramRectOf(preview, '[data-note-node="note-ungrouped"]');
    await openMenus("note menu", async (side) =>
      screenPoint(side, { x: noteRect.x + 40, y: noteRect.y + 60 }),
    );
    expectNoDifferences(comparisons);
    await close();
  });

  test(`CV-19.4 a selected group with its toolbar, a group being renamed, the group settings, and a selected note with its toolbar, colors, text sizes and text field match the design preview in the ${theme} theme`, async ({
    browser,
  }, testInfo) => {
    test.setTimeout(120_000);
    const { preview, real, close } = await openBoth(
      browser,
      "online-shop",
      theme,
      comparisonLevels[0]!,
    );
    const comparisons: Comparison[] = [];
    const both = [preview, real];
    const away = async () => {
      for (const side of both) {
        await side.page.mouse.move(side.canvasBox.x + 4, side.canvasBox.y + 4);
        await side.page.waitForTimeout(150);
      }
    };
    // The region and the room above it, where its toggle and toolbar sit.
    const withRoomAbove = (rect: { x: number; y: number; width: number; height: number }) => ({
      x: rect.x - 300,
      y: rect.y - 50,
      width: rect.width + 300,
      height: rect.height + 50,
    });

    // A selected group, its toolbar open.
    const header = await diagramRectOf(preview, '[data-group-header="sales"]');
    const region = await diagramRectOf(preview, '[data-group-region="sales"]');
    for (const side of both) {
      const at = screenPoint(side, { x: header.x + 60, y: header.y + header.height / 2 });
      await side.page.mouse.click(at.x, at.y);
      await expect(side.page.locator('[data-group-header="sales"]')).toHaveAttribute(
        "aria-pressed",
        "true",
      );
      await side.page.locator('button[data-group-controls="sales"]').click();
      await expect(side.page.locator('[role="toolbar"][aria-label="Group"]')).toHaveCount(1);
    }
    await away();
    comparisons.push(
      await compareRect(
        testInfo,
        preview,
        real,
        "selected group with its toolbar",
        withRoomAbove(region),
      ),
    );
    // The group settings in the Inspector.
    comparisons.push(
      await compareElements(
        testInfo,
        preview,
        real,
        "group settings",
        'section[aria-label="Group settings"]',
        'section[aria-label="Group settings"]',
      ),
    );
    // Renaming in the header.
    for (const side of both) {
      await side.page
        .locator('[role="toolbar"][data-group-controls="sales"]')
        .getByRole("button", { name: "Rename group" })
        .click();
      await expect(
        side.page
          .locator('[data-group-region="sales"]')
          .getByRole("textbox", { name: "Group name" }),
      ).toBeFocused();
    }
    await away();
    comparisons.push(await compareRect(testInfo, preview, real, "group being renamed", region));
    for (const side of both) {
      await side.page.keyboard.press("Escape");
    }

    // A selected note with its handles and toolbar, in each color and text size.
    const note = await diagramRectOf(preview, '[data-note-node="note-review-key"]');
    for (const side of both) {
      const at = screenPoint(side, { x: note.x + 40, y: note.y + 60 });
      await side.page.mouse.click(at.x, at.y);
      await expect(side.page.locator('[data-note-node="note-review-key"]')).toHaveAttribute(
        "aria-pressed",
        "true",
      );
      await side.page.getByRole("button", { name: "Note color, text size and delete" }).click();
      await expect(side.page.locator('[role="toolbar"][aria-label="Note"]')).toHaveCount(1);
    }
    const noteArea = {
      x: note.x - 400,
      y: note.y - 50,
      width: note.width + 420,
      height: note.height + 70,
    };
    for (const [colorName, sizeName] of [
      ["Yellow", "small"],
      ["Pink", "medium"],
      ["Blue", "large"],
      ["Gray", "extra large"],
    ] as const) {
      for (const side of both) {
        const toolbar = side.page.locator('[role="toolbar"][aria-label="Note"]');
        await toolbar.getByRole("radio", { name: colorName }).click();
        await toolbar.getByRole("radio", { name: sizeName, exact: true }).click();
      }
      await away();
      comparisons.push(
        await compareRect(
          testInfo,
          preview,
          real,
          `selected note, ${colorName}, ${sizeName} text, with its toolbar`,
          noteArea,
        ),
      );
    }
    // Writing in it.
    for (const side of both) {
      const at = screenPoint(side, { x: note.x + 40, y: note.y + 60 });
      await side.page.mouse.dblclick(at.x, at.y);
      await expect(side.page.getByRole("textbox", { name: "Note text" })).toBeFocused();
    }
    await away();
    comparisons.push(await compareRect(testInfo, preview, real, "note being written", note));
    expectNoDifferences(comparisons);
    await close();
  });

  test(`CV-19.4 snap guides, the shortcuts sheet and the undo message match the design preview in the ${theme} theme`, async ({
    browser,
  }, testInfo) => {
    test.setTimeout(120_000);
    const { preview, real, close } = await openBoth(
      browser,
      "online-shop",
      theme,
      comparisonLevels[0]!,
    );
    const comparisons: Comparison[] = [];
    // A guide while orders is dragged near order_items' top (CV-14.3).
    for (const side of [preview, real]) {
      const orders = await headerPoint(side, "orders");
      await side.page.mouse.move(orders.x, orders.y);
      await side.page.mouse.down();
      await side.page.mouse.move(orders.x, orders.y + 4, { steps: 4 });
      await expect(side.page.locator('[data-alignment-guide="horizontal"]')).toBeVisible();
      await side.page.waitForTimeout(150);
    }
    const guideRect = await diagramRectOf(preview, '[data-alignment-guide="horizontal"]');
    comparisons.push(await compareRect(testInfo, preview, real, "snap guide", guideRect, 3));
    for (const side of [preview, real]) {
      await side.page.mouse.up();
    }

    // The undo message after a nudge (SE-04.4, SE-11.1).
    const toast = "[data-sonner-toast]";
    for (const side of [preview, real]) {
      const users = await headerPoint(side, "users");
      await side.page.mouse.click(users.x, users.y);
      await side.page.keyboard.press("ArrowRight");
      await side.page.keyboard.press("ControlOrMeta+z");
      await expect(
        side.page.locator(toast).filter({ hasText: "Undone: Table users moved" }),
      ).toBeVisible();
      await side.page.mouse.move(side.canvasBox.x + 4, side.canvasBox.y + 4);
      await side.page.waitForTimeout(300);
    }
    comparisons.push(await compareElements(testInfo, preview, real, "undo message", toast, toast));

    // The keyboard shortcuts sheet (NV-11.1).
    const sheet = 'role=dialog[name="Keyboard shortcuts"]';
    for (const side of [preview, real]) {
      await side.page.keyboard.press("ControlOrMeta+/");
      await expect(side.page.locator(sheet)).toBeVisible();
      await side.page.waitForTimeout(300);
    }
    comparisons.push(
      await compareElements(testInfo, preview, real, "shortcuts sheet", sheet, sheet),
    );
    expectNoDifferences(comparisons);
    await close();
  });
}
