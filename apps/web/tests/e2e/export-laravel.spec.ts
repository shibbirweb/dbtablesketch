// File > Export as Laravel migrations on the real editor (EX-03): the zip the core writes, for the
// whole diagram and for the selected tables. `unzip` reads it, as it is on GitHub's runners.
import { execFileSync } from "node:child_process";

import { expect, test, type Page } from "@playwright/test";

import { clickHeader, openSample } from "./canvas-behavior-pages";
import { readFixture } from "./design-parity-pages";

const exportDialog = (page: Page) => page.getByRole("dialog", { name: "Export" });

/** Opens the export dialog, picks Laravel migrations and the scope, and downloads the zip. */
async function downloadMigrations(page: Page, scopeName: "Whole diagram" | "Selected tables") {
  await page.keyboard.press("ControlOrMeta+e");
  const dialog = exportDialog(page);
  await dialog.getByText(scopeName, { exact: true }).click();
  await dialog.getByText("Laravel migrations", { exact: true }).click();
  const downloadPromise = page.waitForEvent("download");
  await dialog.getByRole("button", { name: "Download" }).click();
  const download = await downloadPromise;
  const zipPath = await download.path();
  const paths = execFileSync("unzip", ["-Z1", zipPath], { encoding: "utf8" }).trim().split("\n");
  return { fileName: download.suggestedFilename(), zipPath, paths };
}

/** The tables the zip creates, in the order Laravel runs their files. */
function createdTables(paths: string[]): string[] {
  return [...paths].sort().flatMap((path) => {
    const match = /^database\/migrations\/\d{4}_\d{2}_\d{2}_\d{6}_create_(\w+)_table\.php$/.exec(
      path,
    );
    return match ? [match[1]!] : [];
  });
}

test.describe("Laravel migrations export", () => {
  test("EX-03.1 the sample downloads as a zip with one migration per table", async ({ page }) => {
    const { schema } = JSON.parse(readFixture("online-shop").text) as {
      schema: { tables: { name: string }[] };
    };
    const tableNames = schema.tables.map((table) => table.name);
    await openSample(page, "real");

    const zip = await downloadMigrations(page, "Whole diagram");

    expect(zip.fileName).toBe("online-shop-laravel-migrations.zip");
    const created = createdTables(zip.paths);
    expect([...created].sort()).toEqual([...tableNames].sort());
    expect(created.indexOf("users")).toBeLessThan(created.indexOf("orders"));
    const ordersPath = zip.paths.find((path) => path.endsWith("_create_orders_table.php"))!;
    const ordersFile = execFileSync("unzip", ["-p", zip.zipPath, ordersPath], { encoding: "utf8" });
    expect(ordersFile).toContain("return new class extends Migration");
    expect(ordersFile).toContain("Schema::create('orders'");
    expect(ordersFile).toContain("Schema::dropIfExists('orders')");
  });

  test("EX-03.6 the selected tables' zip has their migrations and no other table's", async ({
    page,
  }) => {
    await openSample(page, "real");
    await clickHeader(page, "users");
    await clickHeader(page, "orders", ["Shift"]);

    const zip = await downloadMigrations(page, "Selected tables");

    expect(createdTables(zip.paths)).toEqual(["users", "orders"]);
  });
});
