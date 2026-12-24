import { describe, expect, test } from "bun:test";
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";

const repositoryRoot = join(import.meta.dir, "..");
const budgetsFileName = "performance-budgets.json";
const performanceTestsFolder = join(repositoryRoot, "apps", "web", "tests", "performance");

function readText(file: string): string {
  return readFileSync(file, "utf8");
}

/** Every leaf of a budgets object with its path, skipping the `$comment`. */
function budgetLeaves(value: unknown, path: string): Array<{ path: string; leaf: unknown }> {
  if (Array.isArray(value)) {
    return value.flatMap((entry, index) => budgetLeaves(entry, `${path}[${index}]`));
  }
  if (value !== null && typeof value === "object") {
    return Object.entries(value).flatMap(([key, entry]) => {
      if (key === "$comment") {
        return [];
      }
      return budgetLeaves(entry, path === "" ? key : `${path}.${key}`);
    });
  }
  return [{ path, leaf: value }];
}

describe("performance budgets file", () => {
  const budgets = JSON.parse(readText(join(repositoryRoot, budgetsFileName)));

  test("PF-03.2 every budget lives in performance-budgets.json", () => {
    const groups = [
      "canvas",
      "autoLayout",
      "import",
      "dbmlSync",
      "export",
      "docs",
      "pdf",
      "bundle",
      "wasm",
      "docker",
    ];
    for (const group of groups) {
      expect(budgets[group]).toBeDefined();
    }
    for (const { path, leaf } of budgetLeaves(budgets, "")) {
      expect(typeof leaf, path).toBe("number");
      expect(leaf as number, path).toBeGreaterThan(0);
    }
  });

  test("PF-03.2 every performance check reads its budgets from performance-budgets.json", () => {
    const readers = [
      join(performanceTestsFolder, "canvas-speed-pages.ts"),
      join(performanceTestsFolder, "import-speed.spec.ts"),
      join(performanceTestsFolder, "auto-layout-speed.spec.ts"),
      join(performanceTestsFolder, "export-speed.spec.ts"),
      join(performanceTestsFolder, "dbml-sync-speed.spec.ts"),
      join(performanceTestsFolder, "docs-speed.spec.ts"),
      join(performanceTestsFolder, "pdf-speed.spec.ts"),
      join(repositoryRoot, "scripts", "bundle-size.ts"),
      join(repositoryRoot, "scripts", "ci", "docker-image-size.ts"),
    ];
    for (const reader of readers) {
      expect(readText(reader), reader).toContain(budgetsFileName);
    }

    const specFiles = readdirSync(performanceTestsFolder).filter((name) =>
      name.endsWith(".spec.ts"),
    );
    expect(specFiles.length).toBeGreaterThan(0);
    for (const specFile of specFiles) {
      const specText = readText(join(performanceTestsFolder, specFile));
      const readsBudgetsDirectly = specText.includes(budgetsFileName);
      const readsThroughHelper = [...specText.matchAll(/from "\.\/([^"]+)"/g)].some((match) => {
        const helperFile = join(performanceTestsFolder, `${match[1]}.ts`);
        return readText(helperFile).includes(budgetsFileName);
      });
      expect(readsBudgetsDirectly || readsThroughHelper, specFile).toBe(true);
    }
  });

  test("PF-01.4 only the 2,000-table pans at 15% and 35% zoom have their own, wider budgets (#694)", () => {
    const canvas = budgets.canvas;
    expect(canvas.longestTaskMilliseconds).toBe(50);
    expect(canvas.droppedFrameShareByTableCount).toEqual({ "500": 0.1, "2000": 0.2, "5000": 0.2 });

    const zoomBudgets = canvas.budgetsByTableCountAndZoom;
    expect(Object.keys(zoomBudgets)).toEqual(["2000"]);
    expect(Object.keys(zoomBudgets["2000"]).sort()).toEqual(["0.15", "0.35"]);
    expect(canvas.panZooms).toContain(0.15);
    expect(canvas.panZooms).toContain(0.35);

    for (const zoom of ["0.15", "0.35"]) {
      const wideBudget = zoomBudgets["2000"][zoom];
      expect(Object.keys(wideBudget).sort(), zoom).toEqual([
        "droppedFrameShare",
        "longestTaskMilliseconds",
      ]);
      expect(wideBudget.longestTaskMilliseconds, zoom).toBeGreaterThan(
        canvas.longestTaskMilliseconds,
      );
      expect(wideBudget.droppedFrameShare, zoom).toBeGreaterThanOrEqual(
        canvas.droppedFrameShareByTableCount["2000"],
      );
      expect(wideBudget.droppedFrameShare, zoom).toBeLessThan(1);
    }
    expect(zoomBudgets["2000"]["0.15"].droppedFrameShare).toBeGreaterThan(
      canvas.droppedFrameShareByTableCount["2000"],
    );
    expect(budgets.$comment).toContain("budgetsByTableCountAndZoom");
    expect(budgets.$comment).toContain("#694");
  });

  test("CV-25.4 the default view (Optimized view off) has its own budgets at 100%, 35% and 15%, set from CI measurements, and the PF-01.4 defaults are unchanged", () => {
    const canvas = budgets.canvas;
    expect(canvas.longestTaskMilliseconds).toBe(50);
    expect(canvas.droppedFrameShareByTableCount["500"]).toBe(0.1);

    const defaultViewBudgets = canvas.defaultViewBudgetsByZoom;
    expect(Object.keys(defaultViewBudgets).sort()).toEqual(["0.15", "0.35", "1"]);
    for (const zoom of Object.keys(defaultViewBudgets)) {
      expect(canvas.panZooms, zoom).toContain(Number(zoom));
      const zoomBudget = defaultViewBudgets[zoom];
      expect(Object.keys(zoomBudget).sort(), zoom).toEqual([
        "droppedFrameShare",
        "longestTaskMilliseconds",
      ]);
      // Measured budgets, not a measuring stage: a task budget the canvas-lines-and-detail plan
      // would have stopped at (over 200 ms) or a share that lets every frame drop never passes.
      expect(zoomBudget.longestTaskMilliseconds, zoom).toBeLessThanOrEqual(220);
      expect(zoomBudget.droppedFrameShare, zoom).toBeLessThanOrEqual(0.55);
      // Never below PF-01.4's 500-table defaults (D6): a measured longest task of 0 only means
      // no task passed 50 ms.
      expect(zoomBudget.longestTaskMilliseconds, zoom).toBeGreaterThanOrEqual(
        canvas.longestTaskMilliseconds,
      );
      expect(zoomBudget.droppedFrameShare, zoom).toBeGreaterThanOrEqual(
        canvas.droppedFrameShareByTableCount["500"],
      );
    }
    expect(budgets.$comment).toContain("defaultViewBudgetsByZoom (CV-25.4)");
    expect(budgets.$comment).toContain("never below PF-01.4's 50 ms and 0.1");
    expect(budgets.$comment).toContain(
      "docs/plans/archive/canvas-lines-and-detail/measurements.md",
    );
  });

  test("PF-03.1 only the 1 MB import's time budget is wider, set from CI measurements (#694)", () => {
    expect(budgets.import.milliseconds).toBeGreaterThanOrEqual(1000);
    expect(budgets.import.longestTaskMilliseconds).toBe(50);
    expect(budgets.autoLayout.milliseconds).toBe(500);
    expect(budgets.$comment).toContain("docs/plans/archive/canvas-budget-2000/measurements.md");
  });

  test("PF-03.2 the WASM size budgets live in the same file (CR-04.10)", () => {
    expect(Object.keys(budgets.wasm).sort()).toEqual([
      "coreGzipBytes",
      "dbmlGzipBytes",
      "exportGzipBytes",
      "importGzipBytes",
      "totalGzipBytes",
    ]);
    expect(budgets.$comment).toContain("wasm: CR-04.10");
  });
});
