// The code editor on the design preview and on the real editor (CM-01, CM-02, CM-06), for the
// code mode tests.
import { expect, type Page } from "@playwright/test";

export type ViewName = "Canvas" | "Code" | "Split";

export const viewSwitch = (page: Page) => page.getByRole("group", { name: "Editor view" });
export const viewButton = (page: Page, view: ViewName) =>
  viewSwitch(page).getByRole("button", { name: view, exact: true });
export const codeRegion = (page: Page) => page.getByRole("region", { name: "Code", exact: true });
export const codeText = (page: Page) => page.getByRole("textbox", { name: "DBML code" });
export const codeScroller = (page: Page) => codeRegion(page).locator(".cm-scroller");
export const canvasRegion = (page: Page) => page.locator("[data-editor-region=canvas]");
export const divider = (page: Page) =>
  page.getByRole("separator", { name: "Resize the code editor" });
export const readOnlyBadge = (page: Page) => page.getByTestId("code-read-only");
/** The selected table on either canvas. */
export const selectedTableNode = (page: Page) =>
  page.locator(".svelte-flow__node.selected, [data-table-node][aria-pressed='true']");
/** What the canvas controls say the zoom is. */
export const zoomText = (page: Page) =>
  page.getByRole("toolbar", { name: "Canvas controls" }).getByText(/^\d+%/);

/** Chooses a view in the top bar; with the editor in it, waits for its text. */
export async function showView(page: Page, view: ViewName): Promise<void> {
  await viewButton(page, view).click();
  await expect(viewButton(page, view)).toHaveAttribute("aria-pressed", "true");
  if (view === "Canvas") {
    await expect(codeRegion(page)).toHaveCount(0);
  } else {
    await expect(codeText(page)).toContainText(/\S/);
  }
}
