// Throwaway diagnostic for CR-02.2 (part 10): where the long task goes. Removed before the part ends.
import { expect, test } from "@playwright/test";

import { openSample, tableCount } from "../e2e/canvas-behavior-pages";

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

function installTimeline() {
  const timeline: string[] = [];
  const longTasks: { start: number; duration: number }[] = [];
  (window as unknown as { importTimeline: unknown }).importTimeline = { timeline, longTasks };
  new PerformanceObserver((list) => {
    for (const entry of list.getEntries()) {
      longTasks.push({ start: entry.startTime, duration: entry.duration });
    }
  }).observe({ type: "longtask", buffered: false });
  const PageWorker = window.Worker;
  class TimedWorker extends PageWorker {
    constructor(url: string | URL, options?: WorkerOptions) {
      super(url, options);
      this.addEventListener("message", (event: MessageEvent<Record<string, unknown>>) => {
        const message = event.data ?? {};
        const kind = (message.event ??
          message.type ??
          (message.id !== undefined ? `reply ${String(message.id)}` : "?")) as string;
        let size: number;
        try {
          size = JSON.stringify(message).length;
        } catch {
          size = -1;
        }
        timeline.push(
          `${performance.now().toFixed(1)} in ${kind} ${size} bytes keys=${Object.keys(message).join(",")}`,
        );
      });
    }
    override postMessage(
      message: unknown,
      transferOrOptions?: Transferable[] | StructuredSerializeOptions,
    ): void {
      const request = message as { id?: number; type?: string } | null;
      timeline.push(
        `${performance.now().toFixed(1)} out ${request?.type ?? "?"} id=${String(request?.id)}`,
      );
      super.postMessage(message, transferOrOptions as StructuredSerializeOptions);
    }
  }
  window.Worker = TimedWorker;
}

type ProfileNode = {
  id: number;
  callFrame: { functionName: string; url: string; lineNumber: number; columnNumber: number };
  children?: number[];
};

test("diagnostic: where the import's long task goes", async ({ page }) => {
  test.setTimeout(240_000);
  const { sql, tableCount: importedTableCount } = generateSql(1048576);
  await page.addInitScript(installTimeline);
  await openSample(page, "real");
  const statusBarText = (await tableCount(page).textContent()) ?? "";
  const tablesBefore = Number(/(\d+) tables/.exec(statusBarText)?.[1]);
  await page.keyboard.press("ControlOrMeta+i");
  const dialog = page.getByRole("dialog", { name: "Import" });
  await dialog.getByText("Upload a file", { exact: true }).click();

  const cdp = await page.context().newCDPSession(page);
  await cdp.send("Profiler.enable");
  await cdp.send("Profiler.setSamplingInterval", { interval: 200 });
  await cdp.send("Profiler.start");
  await page.evaluate(() =>
    (window as unknown as { importTimeline: { timeline: string[] } }).importTimeline.timeline.push(
      `${performance.now().toFixed(1)} START`,
    ),
  );
  const fileChooser = page.waitForEvent("filechooser");
  await dialog.getByRole("button", { name: "Choose file" }).click();
  await (
    await fileChooser
  ).setFiles({ name: "large-import.sql", mimeType: "application/sql", buffer: Buffer.from(sql) });
  await expect(dialog.locator("[data-import-counts]")).toContainText(
    `${importedTableCount} tables`,
    { timeout: 60_000 },
  );
  await page.evaluate(() =>
    (window as unknown as { importTimeline: { timeline: string[] } }).importTimeline.timeline.push(
      `${performance.now().toFixed(1)} COUNTS SHOWN, clicking Import`,
    ),
  );
  await dialog.getByRole("button", { name: "Import", exact: true }).click();
  await expect(dialog).toBeHidden({ timeout: 60_000 });
  await expect(tableCount(page)).toContainText(
    new RegExp(`(^|\\D)${tablesBefore + importedTableCount} tables`),
    { timeout: 60_000 },
  );
  await page.waitForTimeout(500);
  const { profile } = (await cdp.send("Profiler.stop")) as unknown as {
    profile: { nodes: ProfileNode[]; samples: number[]; timeDeltas: number[]; startTime: number };
  };
  const recorded = await page.evaluate(
    () =>
      (window as unknown as { importTimeline: { timeline: string[]; longTasks: unknown[] } })
        .importTimeline,
  );
  console.log("TIMELINE\n" + recorded.timeline.join("\n"));
  console.log("LONG TASKS " + JSON.stringify(recorded.longTasks));

  const nodes = new Map(profile.nodes.map((node) => [node.id, node]));
  const parents = new Map<number, number>();
  for (const node of profile.nodes) {
    for (const child of node.children ?? []) {
      parents.set(child, node.id);
    }
  }
  const keyOf = (node: ProfileNode) =>
    `${node.callFrame.functionName || "(anonymous)"} ${node.callFrame.url.split("/").pop()}:${node.callFrame.lineNumber}:${node.callFrame.columnNumber}`;
  const isIdle = (node: ProfileNode) =>
    ["(idle)", "(program)", "(garbage collector)"].includes(node.callFrame.functionName) &&
    node.callFrame.url === "";
  // The longest stretch of samples with JavaScript on the stack (gaps under 2 ms joined).
  const times: number[] = [];
  let time = 0;
  for (const delta of profile.timeDeltas) {
    time += delta;
    times.push(time);
  }
  let best = { from: 0, to: 0 };
  let runFrom = -1;
  let lastBusy = -1;
  for (let index = 0; index < profile.samples.length; index++) {
    const node = nodes.get(profile.samples[index]!)!;
    if (!isIdle(node) || node.callFrame.functionName === "(garbage collector)") {
      if (runFrom < 0 || times[index]! - times[lastBusy]! > 2000) {
        runFrom = index;
      }
      lastBusy = index;
      if (times[lastBusy]! - times[runFrom]! > times[best.to]! - times[best.from]!) {
        best = { from: runFrom, to: lastBusy };
      }
    }
  }
  console.log(
    `LONGEST BUSY STRETCH ${((times[best.to]! - times[best.from]!) / 1000).toFixed(1)} ms`,
  );
  const selfTime = new Map<string, number>();
  const totalTime = new Map<string, number>();
  for (let index = best.from; index <= best.to; index++) {
    const delta = (profile.timeDeltas[index + 1] ?? 0) / 1000;
    let node = nodes.get(profile.samples[index]!)!;
    selfTime.set(keyOf(node), (selfTime.get(keyOf(node)) ?? 0) + delta);
    const seen = new Set<string>();
    for (;;) {
      const key = keyOf(node);
      if (!seen.has(key)) {
        seen.add(key);
        totalTime.set(key, (totalTime.get(key) ?? 0) + delta);
      }
      const parentId = parents.get(node.id);
      if (parentId === undefined) {
        break;
      }
      node = nodes.get(parentId)!;
    }
  }
  const top = (map: Map<string, number>) =>
    [...map.entries()]
      .sort((first, second) => second[1] - first[1])
      .slice(0, 40)
      .map(([key, milliseconds]) => `${milliseconds.toFixed(1)} ms ${key}`)
      .join("\n");
  console.log("SELF\n" + top(selfTime));
  console.log("TOTAL\n" + top(totalTime));
  // Source around the heaviest app frames, so minified names can be read.
  const sources = new Map<string, string>();
  const heavy = [...totalTime.entries()].sort((first, second) => second[1] - first[1]).slice(0, 40);
  for (const [key] of heavy) {
    const node = profile.nodes.find((candidate) => keyOf(candidate) === key)!;
    const url = node.callFrame.url;
    if (!url.startsWith("http")) {
      continue;
    }
    if (!sources.has(url)) {
      sources.set(url, await (await page.request.get(url)).text());
    }
    const line = sources.get(url)!.split("\n")[node.callFrame.lineNumber] ?? "";
    console.log(
      `SOURCE ${key}\n  ${line.slice(Math.max(0, node.callFrame.columnNumber - 60), node.callFrame.columnNumber + 240)}`,
    );
  }
});
