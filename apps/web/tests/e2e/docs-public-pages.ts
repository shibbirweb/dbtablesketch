// Steps of the docs of a public diagram and of the docs embed (DC-06), shared by the design preview
// and the server build. The embed can be in another page, so its steps take the frame it is in.
import { expect, type Frame, type Page } from "@playwright/test";

import { card } from "./canvas-behavior-pages";
import { embedDialog } from "./embed-pages";
import { allowClipboard, clipboardText } from "./manage-access-pages";
import { expectSharedView, tablePanel } from "./shared-view-pages";

export const docsHeading = (frame: Frame, name: string) =>
  frame.getByRole("heading", { level: 1, name, exact: true });
const docsBar = (frame: Frame) => frame.getByRole("banner");
const openInApp = (frame: Frame) =>
  docsBar(frame).getByRole("link", { name: "Open in DBTableSketch" });

/** Every link of the page starts with one of the addresses, so none leads anywhere else. */
export async function expectLinksOnlyTo(frame: Frame, addresses: string[]): Promise<void> {
  const links = await frame
    .locator("a[href]")
    .evaluateAll((anchors) => anchors.map((anchor) => anchor.getAttribute("href")!));
  expect(links.length).toBeGreaterThan(0);
  const isInside = (link: string) =>
    link.startsWith("#") ||
    addresses.some(
      (address) => link.startsWith(address) && /^($|[/?#])/.test(link.slice(address.length)),
    );
  expect(links.filter((link) => !isInside(link))).toEqual([]);
}

/** DC-06.1: read-only, with Back to diagram, Copy link and Show on canvas in the shared form. */
export async function checkSharedDocs(
  page: Page,
  { sharedView, docs }: { sharedView: string; docs: string },
): Promise<void> {
  await allowClipboard(page);
  await expectSharedView(page, "Online shop");
  await page.getByRole("banner").getByRole("link", { name: "Docs", exact: true }).click();
  await expect(page).toHaveURL(docs);
  const frame = page.mainFrame();
  await expect(docsHeading(frame, "Online shop")).toBeVisible();
  await expect(page.locator("input, select, textarea, [contenteditable]")).toHaveCount(0);
  await expect(page.getByRole("button", { name: /^(Share|Save|Embed)$/ })).toHaveCount(0);
  await expectLinksOnlyTo(frame, [sharedView]);

  await page.locator('[data-docs-table="orders"]').getByRole("link").first().click();
  await expect(page).toHaveURL(`${docs}/orders`);
  await expect(docsHeading(frame, "orders")).toBeVisible();
  await expectLinksOnlyTo(frame, [sharedView]);
  await page.getByRole("button", { name: "Copy link to status", exact: true }).click();
  await expect
    .poll(() => clipboardText(page))
    .toBe(new URL(`${docs}/orders#column-status`, page.url()).href);

  await page.getByRole("link", { name: "Show status on canvas" }).click();
  await expectSharedView(page, "Online shop");
  await expect(page).toHaveURL(sharedView);
  await expect(tablePanel(page).getByRole("heading", { name: "orders" })).toBeVisible();
  await expect(card(page, "orders")).toBeInViewport();

  await page.goBack();
  await expect(docsHeading(frame, "orders")).toBeVisible();
  await page.getByRole("link", { name: "Back to diagram" }).click();
  await expect(page).toHaveURL(sharedView);
  await expectSharedView(page, "Online shop");
}

/** DC-06.3: the overview, a table's page and the search, and no way out but a new tab. */
export async function checkEmbeddedDocs(
  page: Page,
  frame: Frame,
  { docs, inAppDocs }: { docs: string; inAppDocs: string },
): Promise<void> {
  await expect(docsHeading(frame, "Online shop")).toBeVisible();
  await expect(frame.getByRole("link", { name: "Back to diagram" })).toHaveCount(0);
  await expect(frame.getByRole("button", { name: /theme/ })).toHaveCount(0);
  await expectLinksOnlyTo(frame, [docs, inAppDocs]);

  await frame.locator('[data-docs-table="orders"]').getByRole("link").first().click();
  await expect(docsHeading(frame, "orders")).toBeVisible();
  expect(new URL(frame.url()).pathname).toBe(`${docs}/orders`);
  await expect(frame.getByRole("link", { name: /on canvas$/ })).toHaveCount(0);
  await expectLinksOnlyTo(frame, [docs, inAppDocs]);

  await docsBar(frame).getByRole("button", { name: "Search" }).click();
  const field = frame.getByRole("combobox", { name: "Search tables and columns" });
  await expect(field).toBeFocused();
  await field.fill("users.email");
  await expect(frame.getByRole("option")).toHaveCount(1);
  await page.keyboard.press("Enter");
  await expect(docsHeading(frame, "users")).toBeVisible();
  await expect(frame.locator("[data-docs-linked]")).toHaveAttribute("id", "column-email");
  await expect(openInApp(frame)).toHaveAttribute("href", `${inAppDocs}/users`);
  await expect(openInApp(frame)).toHaveAttribute("target", "_blank");
}

/** DC-06.3: the bar and the page fit a small frame. */
export async function checkEmbeddedDocsFitASmallFrame(page: Page, frame: Frame): Promise<void> {
  await page.setViewportSize({ width: 320, height: 400 });
  await expect(openInApp(frame)).toBeVisible();
  const scrollWidth = await frame.evaluate(() => document.documentElement.scrollWidth);
  expect(scrollWidth).toBeLessThanOrEqual(320);
}

/** DC-06.3: Docs in the open Embed dialog; returns the frame of its preview, which shows them. */
export async function chooseDocsInEmbedDialog(page: Page): Promise<Frame> {
  const choice = embedDialog(page).getByRole("radiogroup", { name: "What to show" });
  await expect(choice.getByRole("radio", { name: "Canvas" })).toBeChecked();
  await choice.getByRole("radio", { name: "Docs" }).check();
  const preview = embedDialog(page).locator('iframe[title="Preview of the embed"]');
  await expect(preview).toHaveAttribute("src", /\/docs$/);
  const frame = await (await preview.elementHandle())?.contentFrame();
  if (!frame) {
    throw new Error("The Embed dialog has no preview");
  }
  await expect(docsHeading(frame, "Online shop")).toBeVisible();
  return frame;
}
