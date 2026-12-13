// The core worker on the Rust core from WebAssembly (CR-04.2), switched on with `?core=wasm`
// until it becomes the app's core: both modules load from content-hashed file names under the
// static build's base path, `core.wasm` opens a diagram and an import parses in `import.wasm`.
import { expect, test, type Page, type Response } from "@playwright/test";

import { basePath } from "../../playwright.config";
import { tableCount } from "./canvas-behavior-pages";
import { readFixture } from "./design-parity-pages";
import { withoutFileSystemAccess } from "./diagram-files";

/** Two new tables and one relationship, none named like the online shop's. */
const newTablesSql = `CREATE TABLE gift_cards (
  id serial PRIMARY KEY,
  code varchar(40) NOT NULL UNIQUE
);
CREATE TABLE gift_card_uses (
  id serial PRIMARY KEY,
  gift_card_id integer NOT NULL REFERENCES gift_cards (id)
);
`;

/** A module's URL: under the base path, with Vite's content hash in its file name. */
function moduleUrlPattern(moduleName: "core" | "import"): RegExp {
  return new RegExp(`${basePath}/_app/immutable/.*/${moduleName}_bg-[A-Za-z0-9_-]{6,}\\.wasm$`);
}

/** Every `.wasm` response the page and its workers receive. */
function recordWasmResponses(page: Page): Response[] {
  const wasmResponses: Response[] = [];
  page.context().on("response", (response) => {
    if (new URL(response.url()).pathname.endsWith(".wasm")) {
      wasmResponses.push(response);
    }
  });
  return wasmResponses;
}

async function expectModuleLoaded(wasmResponses: Response[], moduleName: "core" | "import") {
  await expect
    .poll(() => wasmResponses.map((response) => new URL(response.url()).pathname))
    .toContainEqual(expect.stringMatching(moduleUrlPattern(moduleName)));
  const moduleResponse = wasmResponses.find((response) =>
    moduleUrlPattern(moduleName).test(new URL(response.url()).pathname),
  );
  expect(moduleResponse?.status()).toBe(200);
  expect(await moduleResponse?.headerValue("content-type")).toBe("application/wasm");
}

/** Opens the online shop's file from the start page loaded with the WebAssembly core. */
async function openOnlineShopOnWasmCore(page: Page) {
  const { text, diagram } = readFixture("online-shop");
  await withoutFileSystemAccess(page);
  await page.goto(`${basePath}/?core=wasm`);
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

test.describe("core on WebAssembly", () => {
  test("CR-04.2 core.wasm loads from a content-hashed name under the base path and opens a diagram", async ({
    page,
  }) => {
    const wasmResponses = recordWasmResponses(page);
    const workerUrls: string[] = [];
    page.on("worker", (worker) => workerUrls.push(worker.url()));

    await openOnlineShopOnWasmCore(page);

    await expectModuleLoaded(wasmResponses, "core");
    expect(workerUrls.some((workerUrl) => workerUrl.includes("wasm-core-worker"))).toBe(true);
    expect(workerUrls.some((workerUrl) => /\/core-worker-[^/]*\.js$/.test(workerUrl))).toBe(false);
  });

  test("CR-04.2 an import parses in import.wasm, loaded from a content-hashed name under the base path", async ({
    page,
  }) => {
    const wasmResponses = recordWasmResponses(page);
    const tableTotal = await openOnlineShopOnWasmCore(page);

    await page.keyboard.press("ControlOrMeta+i");
    const dialog = page.getByRole("dialog", { name: "Import" });
    await expect(dialog).toBeVisible();
    await dialog.getByLabel("SQL or diagram file").fill(newTablesSql);
    await dialog.getByRole("button", { name: "Read" }).click();
    await expect(dialog.locator("[data-import-counts]")).toHaveText(
      "2 tables, 4 columns, 1 relationship, 0 indexes",
    );
    await expectModuleLoaded(wasmResponses, "import");

    await dialog.getByRole("button", { name: "Import", exact: true }).click();
    await expect(dialog).toBeHidden();
    await expect(tableCount(page)).toContainText(new RegExp(`(^|\\D)${tableTotal + 2} tables`));
  });

  test("CR-04.2 without the switch the app runs the TypeScript core and loads no WebAssembly", async ({
    page,
  }) => {
    const wasmResponses = recordWasmResponses(page);
    const workerUrls: string[] = [];
    page.on("worker", (worker) => workerUrls.push(worker.url()));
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
    await expect(tableCount(page)).toContainText(
      new RegExp(`(^|\\D)${diagram.schema.tables.length} tables`),
    );
    expect(workerUrls.some((workerUrl) => workerUrl.includes("wasm-core-worker"))).toBe(false);
    expect(wasmResponses).toEqual([]);
  });
});
