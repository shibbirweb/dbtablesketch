// The app's core, the Rust core from WebAssembly (CR-04.2, CR-04.12): the modules load from
// content-hashed file names under the static build's base path, `core.wasm` opens a diagram and
// an import parses in `import.wasm`, or in `dbml.wasm` when it is DBML.
import { expect, test } from "@playwright/test";

import { tableCount } from "./canvas-behavior-pages";
import {
  expectModuleLoaded,
  moduleUrlPattern,
  newTablesCounts,
  newTablesSql,
  openOnlineShopOnWasmCore,
  readNewTablesSql,
  recordWasmResponses,
} from "./core-wasm-pages";

test.describe("core on WebAssembly", () => {
  test("CR-04.2 core.wasm loads from a content-hashed name under the base path and opens a diagram", async ({
    page,
  }) => {
    const wasmResponses = recordWasmResponses(page);
    const workerUrls: string[] = [];
    page.on("worker", (worker) => workerUrls.push(worker.url()));

    await openOnlineShopOnWasmCore(page);

    await expectModuleLoaded(wasmResponses, "core");
    // The core worker starts from its built script, or from the kept copy once the app has it.
    expect(
      workerUrls.some(
        (workerUrl) => workerUrl.includes("wasm-core-worker") || workerUrl.startsWith("blob:"),
      ),
    ).toBe(true);
    // The TypeScript core's worker is not in the build (CR-04.12).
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
    await dialog.getByLabel("SQL, DBML, schema.rb or diagram file").fill(newTablesSql);
    await dialog.getByRole("button", { name: "Read" }).click();
    await expect(dialog.locator("[data-import-counts]")).toHaveText(
      "2 tables, 4 columns, 1 relationship, 0 indexes",
    );
    await expectModuleLoaded(wasmResponses, "import");

    await dialog.getByRole("button", { name: "Import", exact: true }).click();
    await expect(dialog).toBeHidden();
    await expect(tableCount(page)).toContainText(new RegExp(`(^|\\D)${tableTotal + 2} tables`));
  });

  test("dbml.wasm is fetched when a DBML text is read, not at idle and not for SQL", async ({
    page,
  }) => {
    const wasmResponses = recordWasmResponses(page);
    const dbmlResponseCount = () =>
      wasmResponses.filter((response) =>
        moduleUrlPattern("dbml").test(new URL(response.url()).pathname),
      ).length;
    await openOnlineShopOnWasmCore(page);
    await expect(page.locator("html")).toHaveAttribute("data-app-code-prefetched", "true");
    const dialog = await readNewTablesSql(page);
    await expect(dialog.locator("[data-import-counts]")).toHaveText(newTablesCounts);
    expect(dbmlResponseCount()).toBe(0);

    await page.keyboard.press("Escape");
    await expect(dialog).toBeHidden();
    await page.keyboard.press("ControlOrMeta+i");
    await dialog
      .getByLabel("SQL, DBML, schema.rb or diagram file")
      .fill("Table gift_cards {\n  id int [pk]\n  code varchar(40)\n}\n");
    await dialog.getByRole("button", { name: "Read" }).click();
    await expect(dialog.locator("[data-import-counts]")).toHaveText(
      "1 table, 2 columns, 0 relationships, 0 indexes",
    );
    await expectModuleLoaded(wasmResponses, "dbml");
    expect(dbmlResponseCount()).toBe(1);
  });
});
