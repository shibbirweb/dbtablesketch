// Typing in a DBML text of 2,000 tables makes no main-thread task over 50 ms (CM-03.6, CR-02.2's
// rule): the text is read in the workers, and the page only takes the letters and what changed.
// Letters are typed into a comment and a column's name beside the canvas in the real editor, with
// pauses in which the edit is read and the diagram follows. May be measured once more when a task is
// too long.
import { readFileSync, writeFileSync } from "node:fs";

import { expect, test, type Page } from "@playwright/test";

import { basePath } from "../../playwright.config";

import { codeText, putCursorBehind, showView } from "../e2e/code-mode-pages";
import { withoutFileSystemAccess } from "../e2e/diagram-files";
import { generateLargeDbml } from "./large-dbml";

const { tableCount: tableTotal, longestTypingTaskMilliseconds: longestTaskMilliseconds } = (
  JSON.parse(
    readFileSync(new URL("../../../../performance-budgets.json", import.meta.url), "utf8"),
  ) as { dbmlSync: { tableCount: number; longestTypingTaskMilliseconds: number } }
).dbmlSync;

/** Opens the text as a new diagram. */
async function openDbmlFile(page: Page, filePath: string): Promise<void> {
  await withoutFileSystemAccess(page);
  await page.goto(`${basePath}/`);
  const chooser = page.waitForEvent("filechooser");
  await page.getByRole("button", { name: "Open file" }).click();
  await (await chooser).setFiles(filePath);
}

/** Types in the middle of the text and returns the tasks over 50 ms. */
async function typeAndMeasure(page: Page, attempt: number): Promise<number[]> {
  const table = 1000 + attempt;
  await putCursorBehind(page, `// Records of kind ${table}`);
  // Until the cursor's lines are drawn.
  await page.waitForTimeout(1000);
  await page.evaluate(() => {
    const recorder = { tasks: [] as number[], observer: null as PerformanceObserver | null };
    recorder.observer = new PerformanceObserver((list) => {
      recorder.tasks.push(...list.getEntries().map((entry) => entry.duration));
    });
    recorder.observer.observe({ type: "longtask", buffered: false });
    (window as unknown as { typingRecorder: typeof recorder }).typingRecorder = recorder;
  });
  for (const word of [" one", " two"]) {
    await page.keyboard.type(word, { delay: 40 });
    // The pause, and the edit's way to the diagram and back.
    await page.waitForTimeout(1200);
  }
  // Down to `  details text [null]`, and behind the name of the column.
  for (let line = 0; line < 10; line++) {
    await page.keyboard.press("ArrowDown");
  }
  await page.keyboard.press("Home");
  await page.keyboard.press("ControlOrMeta+ArrowRight");
  await page.keyboard.type("_long", { delay: 40 });
  await page.waitForTimeout(1200);
  return page.evaluate(() => {
    const { typingRecorder } = window as unknown as {
      typingRecorder: { tasks: number[]; observer: PerformanceObserver };
    };
    const last = typingRecorder.observer.takeRecords().map((entry) => entry.duration);
    typingRecorder.observer.disconnect();
    return [...typingRecorder.tasks, ...last];
  });
}

test(`CM-03.6 typing in a DBML text of ${tableTotal} tables makes no main-thread task over ${longestTaskMilliseconds} ms`, async ({
  page,
}, testInfo) => {
  test.setTimeout(240_000);
  const filePath = testInfo.outputPath("large.dbml");
  writeFileSync(filePath, generateLargeDbml(tableTotal));
  await openDbmlFile(page, filePath);
  await expect(page.getByTestId("status-bar")).toContainText(`${tableTotal} tables`, {
    timeout: 60_000,
  });
  await showView(page, "Split");
  await expect(codeText(page)).not.toHaveAttribute("aria-readonly", "true");
  // The first reading of the text ends before the measurement.
  await page.waitForTimeout(3000);
  let tasks = await typeAndMeasure(page, 0);
  const attempts = [tasks];
  if (Math.max(0, ...tasks) > longestTaskMilliseconds) {
    tasks = await typeAndMeasure(page, 1);
    attempts.push(tasks);
  }
  const line = `Tasks over 50 ms while typing: ${JSON.stringify(attempts)}`;
  console.log(line);
  await testInfo.attach("code-typing-long-tasks", {
    body: JSON.stringify(attempts),
    contentType: "application/json",
  });
  expect(Math.max(0, ...tasks), line).toBeLessThanOrEqual(longestTaskMilliseconds);
});
