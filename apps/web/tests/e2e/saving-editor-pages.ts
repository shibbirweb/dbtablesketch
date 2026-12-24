// The saving specs' shared steps on the design preview and the real editor: the real editor opens
// a diagram named like the preview's sample and saved in this browser 2 minutes ago, as the
// preview's sample pretends.
import { expect, type Page } from "@playwright/test";

import { basePath } from "../../playwright.config";

import { staticBuildDiagrams } from "./browser-diagrams";
import { minutesAgo, saveDiagramsInBrowser } from "./browser-storage";
import type { Side } from "./canvas-behavior-pages";

/** The real editor's diagram, named like the preview's sample and saved in this browser. */
export const savedShopId = "saved-online-shop";

/** Opens the editor and waits for the canvas, so window shortcuts are listened to. */
export async function openSavedShopEditor(page: Page, side: Side, diagrams = staticBuildDiagrams) {
  if (side === "preview") {
    await page.goto(`${basePath}/d/online-shop`);
  } else {
    await page.goto(diagrams.listAddress);
    // The list has opened the browser database once it shows what is saved.
    await expect(
      page
        .getByText("No diagrams in this browser yet")
        .or(page.getByRole("list", { name: "Your diagrams" })),
    ).toBeVisible();
    await saveDiagramsInBrowser(
      page,
      [
        {
          id: savedShopId,
          name: "Online shop",
          dialect: "postgresql",
          tableCount: 2,
          savedAt: minutesAgo(2),
        },
      ],
      diagrams,
    );
    await page.goto(diagrams.diagramAddress(savedShopId));
    await expect(page.getByTestId("editor-title")).toHaveText("Online shop");
  }
  await expect(page.locator("[data-table-node]").first()).toBeVisible();
}

/** The top bar's save status (PG-11.3). */
export const saveStatus = (page: Page) => page.getByTestId("saved-state");

export const fileMenuButton = (page: Page) =>
  page.getByRole("navigation", { name: "Menu" }).getByRole("button", { name: "File" });

/** Chooses a menu item by its name from a top bar menu. */
export async function chooseMenuItem(page: Page, menuName: string, itemName: RegExp) {
  await page
    .getByRole("navigation", { name: "Menu" })
    .getByRole("button", { name: menuName })
    .click();
  await page.getByRole("menuitem", { name: itemName }).click();
}
