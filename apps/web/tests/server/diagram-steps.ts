// Shared steps of the server build's diagram tests (SV-06.9 to SV-06.11): the online shop stored
// on the server through the API, opened in the editor, renamed, and read back through the API.
import { readFileSync } from "node:fs";

import type { Browser, Page, Response, Route } from "@playwright/test";

import { answeredStorageState } from "../e2e/first-visit-answered";
import { admin, setUpThroughApi } from "./account-steps";
import { expect } from "./server-fixture";

/**
 * The design preview's online shop with autosave on at 20 seconds, as a new diagram has it
 * (DM-03.4): the preview's file keeps `autosave_seconds: null`, which is autosave off.
 */
export const onlineShopText = readFileSync(
  new URL("../design-parity/fixtures/online-shop.dbts.json", import.meta.url),
  "utf8",
).replace('"autosave_seconds": null', '"autosave_seconds": 20');
export const onlineShopId = (JSON.parse(onlineShopText) as { id: string }).id;

/** Sets the server up, signs the page in and stores the online shop at revision 1. */
export async function storeOnlineShop(page: Page): Promise<void> {
  await setUpThroughApi(page.request);
  const created = await page.request.post("/api/diagrams", {
    data: onlineShopText,
    headers: { "Content-Type": "application/json" },
  });
  expect(created.status()).toBe(201);
  expect(await created.json()).toMatchObject({ id: onlineShopId, revision: 1 });
}

/** Opens the stored online shop in the page's editor, saved. */
export async function openOnlineShop(page: Page): Promise<void> {
  await page.goto(`/d/${onlineShopId}`);
  await expect(page.getByTestId("editor-title")).toHaveText("Online shop");
  await expect(page.getByTestId("saved-state")).toHaveText(/^saved /);
}

/** Sets the server up, signs the page in, stores the online shop at revision 1 and opens it. */
export async function openOnlineShopFromServer(page: Page): Promise<void> {
  await storeOnlineShop(page);
  await openOnlineShop(page);
}

/**
 * A page in a second browser (its own context: its own cookies and storage, so the tab lock of
 * PG-08.6 does not make it read-only), signed in as the admin.
 */
export async function pageInAnotherBrowser(browser: Browser, origin: string): Promise<Page> {
  const context = await browser.newContext({
    baseURL: origin,
    storageState: answeredStorageState(origin),
  });
  const page = await context.newPage();
  const signIn = await page.request.post("/api/auth/sign-in", {
    data: { email: admin.email, password: admin.password },
  });
  expect(signIn.status()).toBe(200);
  return page;
}

/** File > Diagram settings, a new name and Apply: one unsaved change. */
export async function renameDiagram(page: Page, diagramName: string): Promise<void> {
  await page
    .getByRole("navigation", { name: "Menu" })
    .getByRole("button", { name: "File" })
    .click();
  await page.getByRole("menuitem", { name: "Diagram settings" }).click();
  const dialog = page.getByRole("dialog", { name: "Diagram settings" });
  await dialog.getByRole("textbox", { name: "Name" }).fill(diagramName);
  await dialog.getByRole("button", { name: "Apply" }).click();
  await expect(page.getByTestId("editor-title")).toHaveText(diagramName);
}

/** File > Diagram settings, Autosave unchecked and Apply: only Save saves from now on. */
export async function turnAutosaveOff(page: Page): Promise<void> {
  await page
    .getByRole("navigation", { name: "Menu" })
    .getByRole("button", { name: "File" })
    .click();
  await page.getByRole("menuitem", { name: "Diagram settings" }).click();
  const dialog = page.getByRole("dialog", { name: "Diagram settings" });
  const autosave = dialog.getByRole("checkbox", { name: "Autosave" });
  await expect(autosave).toBeChecked();
  await autosave.uncheck();
  await dialog.getByRole("button", { name: "Apply" }).click();
  await expect(dialog).toBeHidden();
}

/** The online shop's own address; its saves add `?base_revision=`. */
export function isOnlineShopAddress(url: URL): boolean {
  return url.pathname === `/api/diagrams/${onlineShopId}`;
}

/** A save (PUT) of the online shop, answered. */
export function isOnlineShopSave(response: Response): boolean {
  return (
    response.request().method() === "PUT" &&
    response.url().includes(`/api/diagrams/${onlineShopId}?`)
  );
}

/** Fails the online shop's saves (PUT) with `failSave`; any other request goes through. */
export async function failSaves(
  page: Page,
  failSave: (route: Route) => Promise<void>,
): Promise<void> {
  await page.route(isOnlineShopAddress, async (route) => {
    if (route.request().method() === "PUT") {
      await failSave(route);
      return;
    }
    await route.continue();
  });
}

/** Lets the online shop's saves through again. */
export async function stopFailingSaves(page: Page): Promise<void> {
  await page.unroute(isOnlineShopAddress);
}

/** The parts of a stored document the server diagram tests read. */
export type StoredDocument = {
  name: string;
  dialect: string;
  settings: { autosave_seconds: number | null };
  schema: { tables: { id: string; name: string; columns: { id: string; name: string }[] }[] };
  layout: { tables: Record<string, { x: number; y: number }> };
};

/** The diagram the server holds now, with its whole document, through the API. */
export async function storedDocument(
  page: Page,
  diagramId = onlineShopId,
): Promise<{ revision: number; document: StoredDocument }> {
  const answer = await page.request.get(`/api/diagrams/${diagramId}`);
  expect(answer.status()).toBe(200);
  return (await answer.json()) as { revision: number; document: StoredDocument };
}

/** The diagram the server holds now, through the API. */
export async function storedDiagram(
  page: Page,
  diagramId = onlineShopId,
): Promise<{ revision: number; name: string }> {
  const { revision, document } = await storedDocument(page, diagramId);
  return { revision, name: document.name };
}
