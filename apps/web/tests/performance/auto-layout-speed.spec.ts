// Auto layout stays within its budget (PF-03.1, CV-05.3; the budget in performance-budgets.json,
// PF-03.2). A generated diagram of 200 tables, in groups and with notes, is laid out with Reset
// all positions in the built app. A wrapper around the page's Worker times the core's
// `layout.auto` request, from sending it to the core's answer: reading the diagram, the layout,
// applying the moves as one undo step and the change events. Undo puts the tables back before
// the next attempt; the layout may be measured once more when it misses (as the canvas speed
// check does). Every attempt's time is attached to the test and printed.
import { readFileSync } from "node:fs";

import { expect, test, type Page } from "@playwright/test";

import { generateDiagram, openDiagramFile } from "../e2e/canvas-diagrams";

type AutoLayoutBudget = { tableCount: number; milliseconds: number; attempts: number };

const budget = (
  JSON.parse(
    readFileSync(new URL("../../../../performance-budgets.json", import.meta.url), "utf8"),
  ) as { autoLayout: AutoLayoutBudget }
).autoLayout;

/**
 * Replaces the page's Worker with one that records how long each `layout.auto` request takes,
 * in `window.layoutTimes` (milliseconds, in order).
 */
function timeLayoutRequests() {
  const layoutTimes: number[] = [];
  (window as unknown as { layoutTimes: number[] }).layoutTimes = layoutTimes;
  const PageWorker = window.Worker;
  class TimedWorker extends PageWorker {
    readonly sentAt = new Map<number, number>();

    constructor(url: string | URL, options?: WorkerOptions) {
      super(url, options);
      this.addEventListener("message", (event: MessageEvent<{ id?: number }>) => {
        const requestId = event.data?.id;
        const startedAt = requestId === undefined ? undefined : this.sentAt.get(requestId);
        if (requestId !== undefined && startedAt !== undefined) {
          layoutTimes.push(performance.now() - startedAt);
          this.sentAt.delete(requestId);
        }
      });
    }

    override postMessage(
      message: unknown,
      transferOrOptions?: Transferable[] | StructuredSerializeOptions,
    ): void {
      const request = message as { id?: number; type?: string } | null;
      if (request?.type === "layout.auto" && typeof request.id === "number") {
        this.sentAt.set(request.id, performance.now());
      }
      super.postMessage(message, transferOrOptions as StructuredSerializeOptions);
    }
  }
  window.Worker = TimedWorker;
}

const layoutTimes = (page: Page) =>
  page.evaluate(() => (window as unknown as { layoutTimes: number[] }).layoutTimes);

/** Opens Reset all positions from the canvas `...` menu, confirms it and waits for the answer. */
async function resetAllPositions(page: Page): Promise<number> {
  const timesBefore = (await layoutTimes(page)).length;
  await page.getByRole("button", { name: "More canvas options" }).click();
  await page.getByRole("menuitem", { name: "Reset all positions…" }).click();
  const dialog = page.getByRole("dialog", {
    name: "Are you sure you want to reset all positions?",
  });
  await dialog.getByRole("button", { name: "Reset all positions" }).click();
  await expect(dialog).toHaveCount(0);
  await expect.poll(async () => (await layoutTimes(page)).length).toBe(timesBefore + 1);
  return (await layoutTimes(page)).at(-1)!;
}

test(`PF-03.1 laying out ${budget.tableCount} tables with Reset all positions takes under ${budget.milliseconds} ms`, async ({
  page,
}, testInfo) => {
  const diagram = generateDiagram(budget.tableCount, {
    groupSize: 25,
    noteEvery: 40,
    farLinks: [budget.tableCount - 1, budget.tableCount / 2],
  });
  await page.addInitScript(timeLayoutRequests);
  await openDiagramFile(page, diagram);
  // Every table is in the diagram (the minimap shows them all, CV-04.2).
  await expect(page.locator("[data-minimap-table]")).toHaveCount(budget.tableCount);
  const controls = page.getByRole("toolbar", { name: "Canvas controls" });
  const undo = controls.getByRole("button", { name: "Undo" });
  await expect(undo).toBeDisabled();

  const attempts: number[] = [];
  for (let attempt = 0; attempt < budget.attempts; attempt++) {
    attempts.push(await resetAllPositions(page));
    // The layout ran and is one undo step; undo puts the tables back for the next attempt.
    await expect(undo).toBeEnabled();
    await undo.click();
    await expect(undo).toBeDisabled();
    if (attempts.at(-1)! <= budget.milliseconds) {
      break;
    }
  }
  const line = `${budget.tableCount} tables laid out in ${attempts.map((time) => `${time.toFixed(0)} ms`).join(", then ")}`;
  console.log(line);
  await testInfo.attach(`auto-layout-${budget.tableCount}-tables`, {
    body: JSON.stringify(attempts, null, 2),
    contentType: "application/json",
  });
  expect(attempts.at(-1)!, line).toBeLessThanOrEqual(budget.milliseconds);
});
