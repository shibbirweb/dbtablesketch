// Importing a large SQL file never blocks the page (CR-02.2) and stays within its time budget
// (PF-03.1, set from the worst CI measurements, #694; both budgets in performance-budgets.json,
// PF-03.2). A generated PostgreSQL file of 1 MiB is uploaded to the
// real editor's import dialog on the online shop, read, and imported. A recorder in the page
// keeps every main-thread task over 50 ms from choosing the file until the status bar counts the
// imported tables: reading the file, the core's import.parse, the dialog's counts, import.apply
// and the editor taking in the change (index, Tables list, status bar). The import may be
// measured once more, on a fresh page, when it misses. Every attempt's long tasks are attached
// to the test and printed. The import time is measured in the page's own clock: from the file
// input's change until the dialog shows the counts, plus from the Import click until the status
// bar counts the imported tables, each end found on the first frame it shows (the person's own
// click between the two is not counted).
import { readFileSync, writeFileSync } from "node:fs";

import { expect, test, type Locator, type Page } from "@playwright/test";

import { openSample, tableCount } from "../e2e/canvas-behavior-pages";

type ImportBudget = {
  sqlBytes: number;
  longestTaskMilliseconds: number;
  milliseconds: number;
  attempts: number;
};

const budget = (
  JSON.parse(
    readFileSync(new URL("../../../../performance-budgets.json", import.meta.url), "utf8"),
  ) as { import: ImportBudget }
).import;

const columnsPerTable = 30;

/** The type and default of each generated column after `id`, in turn. */
const columnShapes = [
  { type: "integer", defaultValue: "0" },
  { type: "bigint", defaultValue: null },
  { type: "varchar(120)", defaultValue: "'unknown'" },
  { type: "text", defaultValue: null },
  { type: "boolean", defaultValue: "false" },
  { type: "numeric(12,2)", defaultValue: "0" },
  { type: "timestamp with time zone", defaultValue: "now()" },
  { type: "date", defaultValue: null },
  { type: "jsonb", defaultValue: null },
  { type: "uuid", defaultValue: null },
];

const tableName = (tableNumber: number) => `import_table_${String(tableNumber).padStart(4, "0")}`;

/**
 * A PostgreSQL file of at least `bytes`: tables `import_table_0001`, ... of 30 columns each
 * (several types, NOT NULL, defaults, a comment on every fifth column), each with an index and a
 * foreign key to the table before, so the core parses, resolves and lays out real work.
 */
function generateSql(bytes: number): { sql: string; tableCount: number } {
  const statements: string[] = [];
  let length = 0;
  let generatedTables = 0;
  while (length < bytes) {
    generatedTables += 1;
    const name = tableName(generatedTables);
    const columnLines = ["  id bigserial PRIMARY KEY"];
    const comments: string[] = [];
    if (generatedTables > 1) {
      columnLines.push(
        `  previous_id bigint NOT NULL REFERENCES ${tableName(generatedTables - 1)} (id)`,
      );
    }
    for (
      let columnNumber = columnLines.length + 1;
      columnNumber <= columnsPerTable;
      columnNumber++
    ) {
      const shape = columnShapes[columnNumber % columnShapes.length]!;
      const columnName = `column_${String(columnNumber).padStart(2, "0")}`;
      const isRequired = columnNumber % 3 === 0;
      const defaultClause = shape.defaultValue === null ? "" : ` DEFAULT ${shape.defaultValue}`;
      columnLines.push(
        `  ${columnName} ${shape.type}${isRequired ? " NOT NULL" : ""}${defaultClause}`,
      );
      if (columnNumber % 5 === 0) {
        comments.push(
          `COMMENT ON COLUMN ${name}.${columnName} IS 'Column ${columnNumber} of table ${generatedTables}';`,
        );
      }
    }
    const tableSql = [
      `CREATE TABLE ${name} (\n${columnLines.join(",\n")}\n);`,
      `CREATE INDEX ${name}_column_03_index ON ${name} (column_03);`,
      ...comments,
      "",
    ].join("\n");
    statements.push(tableSql);
    length += tableSql.length + 1;
  }
  return { sql: statements.join("\n"), tableCount: generatedTables };
}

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
type ImportMeasurement = {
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
 * Opens the online shop on a fresh page, imports the SQL file and returns the long tasks seen
 * and the time the import took.
 * The file is handed over by its path, as a person choosing it does: a file given to Playwright
 * as a buffer is decoded inside the page, one task of about 70 ms that is not the app's
 * (measured with a CPU profile, part 10).
 */
async function importOnce(
  page: Page,
  sqlFilePath: string,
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
  await (await fileChooser).setFiles(sqlFilePath);
  const countsShownAt = await timeWhenTextShows(
    page,
    "[data-import-counts]",
    new RegExp(`(^|\\D)${importedTableCount} tables`),
  );
  const fileChosenAt = await readEventTime(page, "fileChosen");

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
  const countsMilliseconds = countsShownAt - fileChosenAt;
  const applyMilliseconds = tablesCountedAt - importClickedAt;
  return {
    longTasks,
    countsMilliseconds,
    applyMilliseconds,
    importMilliseconds: countsMilliseconds + applyMilliseconds,
  };
}

test(`CR-04.9 CR-02.2 the main thread never blocks over ${budget.longestTaskMilliseconds} ms while the core imports a 1 MB SQL file`, async ({
  browser,
}, testInfo) => {
  test.setTimeout(240_000);
  const { sql, tableCount: importedTableCount } = generateSql(budget.sqlBytes);
  const sqlFilePath = testInfo.outputPath("large-import.sql");
  writeFileSync(sqlFilePath, sql);

  const attempts: number[][] = [];
  for (let attempt = 0; attempt < budget.attempts; attempt++) {
    // A fresh context each attempt, so nothing from the last import is stored.
    const context = await browser.newContext({
      baseURL: testInfo.project.use.baseURL,
      viewport: testInfo.project.use.viewport,
    });
    const page = await context.newPage();
    try {
      attempts.push((await importOnce(page, sqlFilePath, importedTableCount)).longTasks);
    } finally {
      await context.close();
    }
    if (Math.max(0, ...attempts.at(-1)!) <= budget.longestTaskMilliseconds) {
      break;
    }
  }
  const describeAttempt = (longTasks: number[]) =>
    `${longTasks.length} long tasks, longest ${Math.max(0, ...longTasks).toFixed(0)} ms`;
  const line = `${Buffer.byteLength(sql)} bytes of SQL (${importedTableCount} tables) imported: ${attempts.map(describeAttempt).join(", then ")}`;
  console.log(line);
  await testInfo.attach("import-long-tasks", {
    body: JSON.stringify(attempts, null, 2),
    contentType: "application/json",
  });
  expect(Math.max(0, ...attempts.at(-1)!), line).toBeLessThanOrEqual(
    budget.longestTaskMilliseconds,
  );
});

test(`CR-04.9 PF-03.1 importing a 1 MB SQL file takes under ${budget.milliseconds} ms`, async ({
  browser,
}, testInfo) => {
  test.setTimeout(240_000);
  const { sql, tableCount: importedTableCount } = generateSql(budget.sqlBytes);
  const sqlFilePath = testInfo.outputPath("large-import.sql");
  writeFileSync(sqlFilePath, sql);

  const attempts: ImportMeasurement[] = [];
  for (let attempt = 0; attempt < budget.attempts; attempt++) {
    // A fresh context each attempt, so nothing from the last import is stored.
    const context = await browser.newContext({
      baseURL: testInfo.project.use.baseURL,
      viewport: testInfo.project.use.viewport,
    });
    const page = await context.newPage();
    try {
      attempts.push(await importOnce(page, sqlFilePath, importedTableCount));
    } finally {
      await context.close();
    }
    if (attempts.at(-1)!.importMilliseconds <= budget.milliseconds) {
      break;
    }
  }
  const describeAttempt = (measurement: ImportMeasurement) =>
    `${measurement.importMilliseconds.toFixed(0)} ms (counts ${measurement.countsMilliseconds.toFixed(0)} ms, apply ${measurement.applyMilliseconds.toFixed(0)} ms)`;
  const line = `${Buffer.byteLength(sql)} bytes of SQL (${importedTableCount} tables) imported in ${attempts.map(describeAttempt).join(", then ")}`;
  console.log(line);
  await testInfo.attach("import-milliseconds", {
    body: JSON.stringify(attempts, null, 2),
    contentType: "application/json",
  });
  expect(attempts.at(-1)!.importMilliseconds, line).toBeLessThanOrEqual(budget.milliseconds);
});
