// Steps of the compare mode tests (VH-05).
import { expect, type Page } from "@playwright/test";

export const compareBar = (page: Page) => page.getByRole("banner", { name: "Compare versions" });
export const compareCounts = (page: Page) => page.getByTestId("compare-counts");
/** What the last step went to, as a screen reader hears it. */
export const comparedChange = (page: Page) => page.getByTestId("compare-change");
/** Compare mode's own canvas: in the design preview the editor's is still behind it. */
export const comparedCanvas = (page: Page) => page.locator("[data-compare-mode]");

export const nextChange = (page: Page) => page.getByRole("button", { name: "Next change" });
export const previousChange = (page: Page) => page.getByRole("button", { name: "Previous change" });
export const exitCompare = (page: Page) => page.getByRole("button", { name: "Exit compare" });

/** Canvas or List in the bar (VH-08.1). */
export const compareView = (page: Page, viewName: "Canvas" | "List") =>
  compareBar(page).getByRole("button", { name: viewName, exact: true });
export const showUnchanged = (page: Page) => page.getByRole("checkbox", { name: "Show unchanged" });
export const changeList = (page: Page) => page.getByTestId("compare-list");
/** The list's rows with this text; not its heading or the space around the drawn rows. */
export const listRow = (page: Page, text: string | RegExp) =>
  changeList(page).locator("tr[data-row-key]", { hasText: text });

/** Compare with current in the version's menu, with the History tab open (VH-02.3). */
export async function compareWithCurrent(page: Page, versionName: string): Promise<void> {
  await page
    .getByRole("button", { name: new RegExp(`^${versionName}, tagged `) })
    .press("Shift+F10");
  await page.getByRole("menuitem", { name: "Compare with current" }).click();
  await expectComparison(page, versionName);
}

/** Compare mode is open on this version and its canvas is drawn. */
export async function expectComparison(page: Page, versionName: string): Promise<void> {
  await expect(page.getByTestId("compare-title")).toHaveText(
    `${versionName} compared with the current diagram`,
  );
  await expect(comparedCanvas(page).locator("[data-table-node]").first()).toBeVisible();
  await expect(page.getByTestId("drawing-progress")).toHaveCount(0);
}
