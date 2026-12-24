// Steps on the tools pages (IM-12), shared by the specs of the static and the server build.
import type { Page } from "@playwright/test";

export const toolText = (page: Page) => page.locator("[data-tool-text]");
export const toolDialect = (page: Page) => page.getByRole("combobox", { name: "Database" });
export const toolCounts = (page: Page) => page.locator("[data-import-counts]");
export const toolProblem = (page: Page) => page.locator("[data-tool-problem]");
export const createDiagramButton = (page: Page) =>
  page.getByRole("button", { name: "Create diagram" });
