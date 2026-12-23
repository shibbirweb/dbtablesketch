// Keyboard reach and regions (TH-04.1, TH-04.5), the same steps on the design preview and on the
// real editor: every control outside the canvas objects is reached by Tab with a visible focus
// ring, a relationship opens by keyboard from its column's menu, F6 and Shift+F6 cycle the
// regions, Escape on the canvas focuses the canvas region, and Tab leaves the canvas.
import { expect, test, type Page } from "@playwright/test";

import { basePath } from "../../playwright.config";
import { minutesAgo, saveDiagramsInBrowser } from "./browser-storage";
import { card, clickHeader, openSample, sides } from "./canvas-behavior-pages";

test.use({ viewport: { width: 1600, height: 1000 } });

/**
 * What has focus: its region, whether it is the region itself, and whether focus shows. A stop
 * shows focus when it matches `:focus-visible` and its look, or its `::before` or `::after`
 * look, differs from its look without focus (a ring, an outline, a background, a border), read
 * with transitions off (`withoutTransitions`). A region itself shows its outline.
 */
type FocusStop = {
  description: string;
  region: string | null;
  isRegionItself: boolean;
  isCanvasObject: boolean;
  isInCanvasToolbar: boolean;
  hasFocusIndicator: boolean;
};

async function focusStop(page: Page): Promise<FocusStop | null> {
  return page.evaluate(() => {
    const focused = document.activeElement;
    if (!(focused instanceof HTMLElement) || focused === document.body) {
      return null;
    }
    const region = focused.closest<HTMLElement>("[data-editor-region]");
    const isRegionItself = region === focused;
    const style = getComputedStyle(focused);
    const hasOutline = style.outlineStyle !== "none" && parseFloat(style.outlineWidth) > 0;
    const lookOf = (element: HTMLElement) =>
      [null, "::before", "::after"]
        .map((pseudoElement) => {
          const look = getComputedStyle(element, pseudoElement);
          return [
            look.outlineStyle,
            look.outlineWidth,
            look.outlineColor,
            look.boxShadow,
            look.backgroundColor,
            look.borderColor,
          ].join(" ");
        })
        .join(" | ");
    let looksFocused = hasOutline;
    if (!isRegionItself) {
      // A region gives up its tabindex when it loses focus, so only other stops are compared.
      const focusedLook = lookOf(focused);
      focused.blur();
      const unfocusedLook = lookOf(focused);
      focused.focus({ preventScroll: true });
      looksFocused = focusedLook !== unfocusedLook;
    }
    const name =
      focused.getAttribute("aria-label") ??
      focused.getAttribute("title") ??
      focused.textContent?.trim().slice(0, 40) ??
      "";
    return {
      description: `${focused.tagName.toLowerCase()}[role=${focused.getAttribute("role") ?? ""}] "${name}"`,
      region: region?.dataset.editorRegion ?? null,
      isRegionItself,
      isCanvasObject:
        focused.closest(
          ".svelte-flow__node, [data-table-node], [data-note-node], [data-group-region]",
        ) !== null,
      isInCanvasToolbar: focused.closest('[role=toolbar][aria-label="Canvas tools"]') !== null,
      hasFocusIndicator: focused.matches(":focus-visible") && looksFocused,
    };
  });
}

/** Turns transitions off, so a focus ring is read at once. */
async function withoutTransitions(page: Page) {
  await page.addStyleTag({
    content: "*, *::before, *::after { transition: none !important; animation: none !important; }",
  });
}

/** Leaves focus on the page itself, as after a click on empty space. */
async function blurFocus(page: Page) {
  await page.evaluate(() => (document.activeElement as HTMLElement | null)?.blur());
}

/** Whether focus is on the table's card or the canvas node holding it. */
async function isTableFocused(page: Page, tableId: string): Promise<boolean> {
  return page.evaluate((wantedTableId) => {
    const focused = document.activeElement;
    if (!(focused instanceof HTMLElement)) {
      return false;
    }
    const selector = `[data-table-node="${wantedTableId}"]`;
    return focused.matches(selector) || focused.querySelector(selector) !== null;
  }, tableId);
}

/** Opens or closes the Issues panel (open by default on a wide screen). */
async function setIssuesPanelOpen(page: Page, isOpen: boolean) {
  const issuesToggle = page.getByRole("button", { name: "Toggle the right panel" });
  if (((await issuesToggle.getAttribute("aria-pressed")) === "true") !== isOpen) {
    await issuesToggle.click();
  }
  await expect(page.getByRole("tabpanel", { name: "Issues" })).toHaveCount(isOpen ? 1 : 0);
}

test.describe("keyboard reach on the diagram list", () => {
  test("TH-04.1 every control of the diagram list is reached by Tab and shows a focus ring", async ({
    page,
  }) => {
    await page.goto(`${basePath}/`);
    await expect(page.getByText("No diagrams in this browser yet")).toBeVisible();
    await saveDiagramsInBrowser(page, [
      { id: "blog", name: "Blog", dialect: "postgresql", tableCount: 3, savedAt: minutesAgo(5) },
    ]);
    await page.reload();
    await expect(page.getByRole("list", { name: "Your diagrams" })).toBeVisible();
    await withoutTransitions(page);
    await blurFocus(page);

    const reached: string[] = [];
    const withoutRing: string[] = [];
    for (let press = 0; press < 80; press += 1) {
      await page.keyboard.press("Tab");
      const stop = await focusStop(page);
      if (!stop || reached.includes(stop.description)) {
        break;
      }
      reached.push(stop.description);
      if (!stop.hasFocusIndicator) {
        withoutRing.push(stop.description);
      }
    }
    expect(reached.join("\n")).toContain("New diagram");
    expect(reached.join("\n")).toContain("Actions for Blog");
    expect(reached.join("\n")).toContain("Online shop");
    expect(withoutRing).toEqual([]);
  });
});

for (const side of sides) {
  test.describe(`keyboard reach and regions on the ${side} page`, () => {
    test(`TH-04.1 the editor's top bar, left panel, canvas toolbar and status bar are reached by Tab with a visible ring (${side})`, async ({
      page,
    }) => {
      await openSample(page, side);
      await withoutTransitions(page);
      await blurFocus(page);

      const regionsReached = new Set<string>();
      const withoutRing: string[] = [];
      let hasReachedCanvasToolbar = false;
      for (let press = 0; press < 600 && !regionsReached.has("status-bar"); press += 1) {
        await page.keyboard.press("Tab");
        const stop = await focusStop(page);
        if (!stop) {
          continue;
        }
        if (stop.region) {
          regionsReached.add(stop.region);
        }
        hasReachedCanvasToolbar ||= stop.isInCanvasToolbar;
        // Tables, notes and groups on the canvas are part 3's and part 4's (TH-04.2, TH-04.3).
        if (!stop.isCanvasObject && !stop.hasFocusIndicator) {
          withoutRing.push(stop.description);
        }
      }
      expect([...regionsReached]).toEqual(
        expect.arrayContaining(["top-bar", "left-panel", "canvas", "status-bar"]),
      );
      expect(hasReachedCanvasToolbar).toBe(true);
      expect(withoutRing).toEqual([]);
    });

    test(`TH-04.1 a relationship opens by keyboard from its column's menu (${side})`, async ({
      page,
    }) => {
      await openSample(page, side);
      await card(page, "orders").locator('[data-column-row="orders.user_id"]').dblclick();
      const menuButton = page
        .getByRole("tabpanel", { name: "Tables" })
        .getByRole("button", { name: "More actions for column user_id" });
      await menuButton.focus();
      await page.keyboard.press("Enter");
      const editLink = page.getByRole("menuitem", { name: "Edit link to users.id" });
      await expect(editLink).toBeVisible();
      await editLink.focus();
      await page.keyboard.press("Enter");

      // The popup opens with focus on the line's kind, so its options are a Tab away.
      const focused = page.locator(":focus");
      await expect(focused).toHaveAttribute("role", "radio");
      await expect(focused).toHaveAttribute("aria-checked", "true");
      await expect(page.getByRole("menu")).toHaveCount(0);
    });

    test(`TH-04.5 F6 and Shift+F6 cycle the top bar, left panel, canvas, right panel and status bar (${side})`, async ({
      page,
    }) => {
      await openSample(page, side);
      await setIssuesPanelOpen(page, true);
      await blurFocus(page);

      const order = ["top-bar", "left-panel", "canvas", "right-panel", "status-bar", "top-bar"];
      for (const region of order) {
        await page.keyboard.press("F6");
        const stop = await focusStop(page);
        expect(stop?.region).toBe(region);
        expect(stop?.isRegionItself).toBe(true);
        expect(stop?.hasFocusIndicator).toBe(true);
      }
      await page.keyboard.press("Shift+F6");
      expect((await focusStop(page))?.region).toBe("status-bar");
      await page.keyboard.press("Shift+F6");
      expect((await focusStop(page))?.region).toBe("right-panel");

      // With a table selected, the canvas's stop is that table: from the page, Shift+F6 goes to
      // the status bar, the Issues panel, then the canvas.
      await clickHeader(page, "users");
      await blurFocus(page);
      for (let press = 0; press < 3; press += 1) {
        await page.keyboard.press("Shift+F6");
      }
      expect(await isTableFocused(page, "users")).toBe(true);
    });

    test(`TH-04.5 Escape on the canvas focuses the canvas region and the next Tab leaves it (${side})`, async ({
      page,
    }) => {
      await openSample(page, side);
      await setIssuesPanelOpen(page, false);
      await clickHeader(page, "users");
      await blurFocus(page);
      // F6 three times: the top bar, the left panel, then the selected table on the canvas.
      for (let press = 0; press < 3; press += 1) {
        await page.keyboard.press("F6");
      }
      expect(await isTableFocused(page, "users")).toBe(true);

      await page.keyboard.press("Escape");
      const onRegion = await focusStop(page);
      expect(onRegion?.region).toBe("canvas");
      expect(onRegion?.isRegionItself).toBe(true);
      await expect(card(page, "users")).not.toHaveAttribute("aria-pressed", "true");

      await page.keyboard.press("Tab");
      expect((await focusStop(page))?.region).toBe("status-bar");

      await page.keyboard.press("Shift+F6");
      expect((await focusStop(page))?.isRegionItself).toBe(true);
      await page.keyboard.press("Shift+Tab");
      expect((await focusStop(page))?.region).toBe("left-panel");
    });

    test(`TH-04.5 Tab from the canvas reaches the status bar (${side})`, async ({ page }) => {
      await openSample(page, side);
      await setIssuesPanelOpen(page, false);
      await clickHeader(page, "users");
      await blurFocus(page);
      for (let press = 0; press < 3; press += 1) {
        await page.keyboard.press("F6");
      }
      expect(await isTableFocused(page, "users")).toBe(true);

      let presses = 0;
      while (presses < 300 && (await focusStop(page))?.region !== "status-bar") {
        await page.keyboard.press("Tab");
        presses += 1;
      }
      expect((await focusStop(page))?.region).toBe("status-bar");
    });
  });
}
