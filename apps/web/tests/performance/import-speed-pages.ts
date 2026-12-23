// The steps the import speed checks share (import-speed.spec.ts, import-dbml-speed.spec.ts): one
// import through the real editor's dialog, with its long tasks and its time in the page's clock.
import { basename } from "node:path";

import { expect, type Locator, type Page } from "@playwright/test";

import { openSample, tableCount } from "../e2e/canvas-behavior-pages";
import { nextButton } from "../e2e/import-dialog-pages";

/** The step the import dialog's indicator marks as the open one. */
const openStepSelector = '[data-import-dialog] [aria-current="step"]';

const escapeForPattern = (text: string) => text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

/** Keeps the duration of every main-thread task over 50 ms between start and stop, in the page. */
function installLongTaskRecorder() {
  const recorder = {
    longTasks: [] as number[],
    observer: null as PerformanceObserver | null,
    start() {
      this.longTasks = [];
      this.observer = new PerformanceObserver((list) => {
        for (const entry of list.getEntries()) {
          this.longTasks.push(entry.duration);
        }
      });
      this.observer.observe({ type: "longtask", buffered: false });
    },
    stop(): number[] {
      for (const entry of this.observer?.takeRecords() ?? []) {
        this.longTasks.push(entry.duration);
      }
      this.observer?.disconnect();
      return this.longTasks;
    },
  };
  (window as unknown as { longTaskRecorder: typeof recorder }).longTaskRecorder = recorder;
}

type LongTaskRecorder = { start: () => void; stop: () => number[] };

/** One import's long tasks and its time, in two spans and in total. */
export type ImportMeasurement = {
  longTasks: number[];
  countsMilliseconds: number;
  applyMilliseconds: number;
  importMilliseconds: number;
};

type EventTimes = Record<string, number>;

/**
 * Keeps the page clock, as `timeName`, when `eventName` next reaches the element. The time is
 * kept on the window, since the element may be gone (the dialog closed) by the time it is read.
 */
async function recordEventTime(element: Locator, eventName: string, timeName: string) {
  await element.evaluate(
    (target, { name, key }) => {
      target.addEventListener(
        name,
        () => {
          const pageWindow = window as unknown as { eventTimes?: EventTimes };
          pageWindow.eventTimes = { ...pageWindow.eventTimes, [key]: performance.now() };
        },
        { capture: true, once: true },
      );
    },
    { name: eventName, key: timeName },
  );
}

/** The page clock kept as `timeName` by `recordEventTime`. */
async function readEventTime(page: Page, timeName: string): Promise<number> {
  const eventTime = await page.evaluate(
    (key) => (window as unknown as { eventTimes?: EventTimes }).eventTimes?.[key],
    timeName,
  );
  expect(eventTime, `the page kept no time for ${timeName}`).toBeDefined();
  return eventTime!;
}

/**
 * The page clock on the first frame where the element matching `selector` has text matching
 * `textPattern`, checked inside the page every frame so no polling delay is added.
 */
async function timeWhenTextShows(page: Page, selector: string, textPattern: RegExp) {
  const shownAt = await page.waitForFunction(
    ({ selector: elementSelector, source }) => {
      const text = document.querySelector(elementSelector)?.textContent ?? "";
      return new RegExp(source).test(text) ? performance.now() : false;
    },
    { selector, source: textPattern.source },
    { polling: "raf", timeout: 60_000 },
  );
  return (await shownAt.jsonValue()) as number;
}

/** The table count the status bar shows. */
async function tablesInStatusBar(page: Page): Promise<number> {
  const statusBarText = (await tableCount(page).textContent()) ?? "";
  const count = /(\d+) tables/.exec(statusBarText)?.[1];
  expect(count).toBeDefined();
  return Number(count);
}

/**
 * Opens the online shop on a fresh page, imports the file and returns the long tasks seen
 * and the time the import took.
 * The file is handed over by its path, as a person choosing it does: a file given to Playwright
 * as a buffer is decoded inside the page, one task of about 70 ms that is not the app's
 * (measured with a CPU profile, part 10).
 */
export async function importOnce(
  page: Page,
  filePath: string,
  importedTableCount: number,
): Promise<ImportMeasurement> {
  await page.addInitScript(installLongTaskRecorder);
  await openSample(page, "real");
  const tablesBefore = await tablesInStatusBar(page);
  await page.keyboard.press("ControlOrMeta+i");
  const dialog = page.getByRole("dialog", { name: "Import" });
  await expect(dialog).toBeVisible();
  await dialog.getByText("Upload a file", { exact: true }).click();

  await page.evaluate(() =>
    (window as unknown as { longTaskRecorder: LongTaskRecorder }).longTaskRecorder.start(),
  );
  const fileInput = dialog.locator("[data-import-file-input]");
  await recordEventTime(fileInput, "change", "fileChosen");
  const fileChooser = page.waitForEvent("filechooser");
  await dialog.getByRole("button", { name: "Choose file" }).click();
  await (await fileChooser).setFiles(filePath);
  const fileNameShownAt = await timeWhenTextShows(
    page,
    "[data-import-file-name]",
    new RegExp(`^\\s*${escapeForPattern(basename(filePath))}\\s*$`),
  );
  const fileChosenAt = await readEventTime(page, "fileChosen");

  await recordEventTime(nextButton(dialog), "click", "readClicked");
  await nextButton(dialog).click();
  const optionsShownAt = await timeWhenTextShows(page, openStepSelector, /Options/);
  const readClickedAt = await readEventTime(page, "readClicked");

  await recordEventTime(nextButton(dialog), "click", "reviewClicked");
  await nextButton(dialog).click();
  const countsShownAt = await timeWhenTextShows(
    page,
    "[data-import-counts]",
    new RegExp(`(^|\\D)${importedTableCount} tables`),
  );
  const reviewClickedAt = await readEventTime(page, "reviewClicked");

  const importButton = dialog.getByRole("button", { name: "Import", exact: true });
  await recordEventTime(importButton, "click", "importClicked");
  await importButton.click();
  const tablesCountedAt = await timeWhenTextShows(
    page,
    '[data-testid="status-bar"]',
    new RegExp(`(^|\\D)${tablesBefore + importedTableCount} tables`),
  );
  const importClickedAt = await readEventTime(page, "importClicked");
  await expect(dialog).toBeHidden({ timeout: 60_000 });

  const longTasks = await page.evaluate(() =>
    (window as unknown as { longTaskRecorder: LongTaskRecorder }).longTaskRecorder.stop(),
  );
  // What the app takes for each step, without the time between a step and the next click.
  const countsMilliseconds =
    fileNameShownAt -
    fileChosenAt +
    (optionsShownAt - readClickedAt) +
    (countsShownAt - reviewClickedAt);
  const applyMilliseconds = tablesCountedAt - importClickedAt;
  return {
    longTasks,
    countsMilliseconds,
    applyMilliseconds,
    importMilliseconds: countsMilliseconds + applyMilliseconds,
  };
}

/** An import's time as a sentence says it, with its two spans. */
export const describeMeasurement = (measurement: ImportMeasurement) =>
  `${measurement.importMilliseconds.toFixed(0)} ms (counts ${measurement.countsMilliseconds.toFixed(0)} ms, apply ${measurement.applyMilliseconds.toFixed(0)} ms)`;
