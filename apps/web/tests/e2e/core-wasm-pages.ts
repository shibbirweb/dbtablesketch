// Shared steps for the WebAssembly core's end-to-end tests (CR-04, the app's core): opening a
// diagram on it, importing SQL and watching the `.wasm` requests.
import { expect, type Page, type Response } from "@playwright/test";

import { basePath } from "../../playwright.config";
import { tableCount } from "./canvas-behavior-pages";
import { readFixture } from "./design-parity-pages";
import { withoutFileSystemAccess } from "./diagram-files";
import { choosePastedText } from "./import-dialog-pages";

/** Two new tables and one relationship, none named like the online shop's. */
export const newTablesSql = `CREATE TABLE gift_cards (
  id serial PRIMARY KEY,
  code varchar(40) NOT NULL UNIQUE
);
CREATE TABLE gift_card_uses (
  id serial PRIMARY KEY,
  gift_card_id integer NOT NULL REFERENCES gift_cards (id)
);
`;

/** The app's WebAssembly modules. */
export type WasmModuleName = "core" | "import" | "dbml" | "export";

/**
 * A module's URL: under the base path, with Vite's content hash in its file name. The page loads
 * the modules (D16, D22), so SvelteKit names them `<name>_bg.<hash>.wasm`; a worker bundle
 * would name one `<name>_bg-<hash>.wasm`.
 */
export function moduleUrlPattern(moduleName: WasmModuleName): RegExp {
  return new RegExp(`${basePath}/_app/immutable/.*/${moduleName}_bg[.-][A-Za-z0-9_-]{6,}\\.wasm$`);
}

/** Every `.wasm` response the page and its workers receive. */
export function recordWasmResponses(page: Page): Response[] {
  const wasmResponses: Response[] = [];
  page.context().on("response", (response) => {
    if (new URL(response.url()).pathname.endsWith(".wasm")) {
      wasmResponses.push(response);
    }
  });
  return wasmResponses;
}

export async function expectModuleLoaded(wasmResponses: Response[], moduleName: WasmModuleName) {
  await expect
    .poll(() => wasmResponses.map((response) => new URL(response.url()).pathname))
    .toContainEqual(expect.stringMatching(moduleUrlPattern(moduleName)));
  const moduleResponse = wasmResponses.find((response) =>
    moduleUrlPattern(moduleName).test(new URL(response.url()).pathname),
  );
  expect(moduleResponse?.status()).toBe(200);
  expect(await moduleResponse?.headerValue("content-type")).toBe("application/wasm");
}

/** Opens the online shop's file from the start page. */
export async function openOnlineShopOnWasmCore(page: Page) {
  const { text, diagram } = readFixture("online-shop");
  await withoutFileSystemAccess(page);
  await page.goto(`${basePath}/`);
  const chooser = page.waitForEvent("filechooser");
  await page.getByRole("button", { name: "Open file" }).click();
  await (
    await chooser
  ).setFiles({
    name: "online-shop.dbts.json",
    mimeType: "application/json",
    buffer: Buffer.from(text),
  });
  await expect(page).toHaveURL(new RegExp(`${basePath}/d/${diagram.id}$`));
  const tableTotal = diagram.schema.tables.length;
  await expect(tableCount(page)).toContainText(new RegExp(`(^|\\D)${tableTotal} tables`));
  return tableTotal;
}

/** Opens the import dialog with Mod+I, pastes the two new tables and chooses Next to read them. */
export async function readNewTablesSql(page: Page) {
  return choosePastedText(page, newTablesSql);
}

/** The import's counts once it has read the two new tables. */
export const newTablesCounts = "2 tables, 4 columns, 1 relationship, 0 indexes";

/**
 * Keeps every `requestIdleCallback` until the test runs them (`runHeldIdleCallbacks`), so the
 * test decides when the app is idle.
 */
export async function holdIdleCallbacks(page: Page) {
  await page.addInitScript(() => {
    const heldCallbacks: IdleRequestCallback[] = [];
    window.requestIdleCallback = (callback: IdleRequestCallback) => {
      heldCallbacks.push(callback);
      return heldCallbacks.length;
    };
    (window as unknown as { runHeldIdleCallbacks: () => void }).runHeldIdleCallbacks = () => {
      for (const callback of heldCallbacks.splice(0)) {
        callback({ didTimeout: false, timeRemaining: () => 50 });
      }
    };
  });
}

/** Tells the app it is idle: runs the callbacks `holdIdleCallbacks` kept. */
export async function runHeldIdleCallbacks(page: Page) {
  await page.evaluate(() =>
    (window as unknown as { runHeldIdleCallbacks: () => void }).runHeldIdleCallbacks(),
  );
}

/** Makes the browser ask to save data, as Chromium's `navigator.connection` says it. */
export async function turnOnSaveData(page: Page) {
  await page.addInitScript(() => {
    Object.defineProperty(Navigator.prototype, "connection", {
      configurable: true,
      get: () => ({ saveData: true }),
    });
  });
}
