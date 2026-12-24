// An edit of a large DBML text reaches the diagram within its budget (CM-03.6; `dbmlSync` in
// performance-budgets.json, PF-03.2). A generated text of 2,000 tables, about 1.4 MB, is typed into
// a diagram of the built app; then a column's type changes again and again. Each edit is timed in
// the page from sending `dbml.edit` to the core worker until its answer: the changed table is read
// again in `dbml.wasm`, compared with the diagram and applied as one undo step. The requests go to the
// app's own core worker, as the code editor sends them. The slowest edit counts; it may be measured
// once more when it misses. Edits of a sticky note, for which the whole text is read again, are timed
// beside them against a budget of their own (`wholeTextMilliseconds`).
import { readFileSync } from "node:fs";

import { expect, test, type Page } from "@playwright/test";

import { generateDiagram, openDiagramFile } from "../e2e/canvas-diagrams";
import { generateLargeDbml } from "./large-dbml";

type DbmlSyncBudget = {
  tableCount: number;
  milliseconds: number;
  /** For an edit that takes a reading of the whole text. */
  wholeTextMilliseconds: number;
  editsPerAttempt: number;
  attempts: number;
};

const budget = (
  JSON.parse(
    readFileSync(new URL("../../../../performance-budgets.json", import.meta.url), "utf8"),
  ) as { dbmlSync: DbmlSyncBudget }
).dbmlSync;

type TimedAnswer = { result: Record<string, unknown>; milliseconds: number };
type AskCore = (type: string, payload: object) => Promise<TimedAnswer>;

/** Keeps the page's core worker and puts `window.askCore`, which sends it a request and times it. */
function installCoreRequests() {
  const PageWorker = window.Worker;
  let coreWorker: Worker | null = null;
  window.Worker = new Proxy(PageWorker, {
    construct(target, workerArguments: [string | URL, WorkerOptions?]) {
      const worker = new target(...workerArguments);
      if (workerArguments[1]?.name === "dbtablesketch-core") {
        coreWorker = worker;
      }
      return worker;
    },
  });
  // Far above the ids the app's own requests use.
  let nextRequestId = 1_000_000_000;
  const askCore: AskCore = (type, payload) =>
    new Promise((resolve, reject) => {
      const worker = coreWorker;
      if (!worker) {
        reject(new Error("The page has no core worker"));
        return;
      }
      const id = nextRequestId++;
      const hear = (event: MessageEvent) => {
        const message = event.data as {
          id?: number;
          ok?: boolean;
          result?: Record<string, unknown>;
          error?: { message: string };
        };
        if (message.id !== id) {
          return;
        }
        const milliseconds = performance.now() - sentAt;
        worker.removeEventListener("message", hear);
        if (message.ok && message.result) {
          resolve({ result: message.result, milliseconds });
        } else {
          reject(new Error(message.error?.message));
        }
      };
      worker.addEventListener("message", hear);
      const sentAt = performance.now();
      worker.postMessage({ v: 1, id, type, payload });
    });
  (window as unknown as { askCore: AskCore }).askCore = askCore;
}

function askCore(page: Page, type: string, payload: object): Promise<TimedAnswer> {
  return page.evaluate(
    ({ requestType, requestPayload }) =>
      (window as unknown as { askCore: AskCore }).askCore(requestType, requestPayload),
    { requestType: type, requestPayload: payload },
  );
}

test(`CM-03.6 an edit of a DBML text of ${budget.tableCount} tables is on the diagram within ${budget.milliseconds} ms`, async ({
  page,
}, testInfo) => {
  test.setTimeout(240_000);
  await page.addInitScript(installCoreRequests);
  await openDiagramFile(page, generateDiagram(1, {}));
  const written = await askCore(page, "dbml.get", {});
  const largeText = generateLargeDbml(budget.tableCount);
  const typed = await askCore(page, "dbml.edit", {
    changes: [{ from: 0, to: (written.result.text as string).length, insert: largeText }],
    editor_revision: written.result.text_revision,
  });
  expect(typed.result.errors).toEqual([]);
  const summary = await askCore(page, "diagram.summary", {});
  expect(summary.result.tables).toBe(budget.tableCount);

  // The type of a column in the middle of the text, changed with every edit.
  const column = `Table table_${budget.tableCount / 2} [`;
  const typeAt = largeText.indexOf("varchar(255)", largeText.indexOf(column)) + "varchar(".length;
  let textRevision = typed.result.text_revision;
  const attempts: number[][] = [];
  for (let attempt = 0; attempt < budget.attempts; attempt++) {
    const times: number[] = [];
    for (let edit = 0; edit < budget.editsPerAttempt; edit++) {
      const { result, milliseconds } = await askCore(page, "dbml.edit", {
        changes: [{ from: typeAt, to: typeAt + 3, insert: String(100 + attempt * 100 + edit) }],
        editor_revision: textRevision,
      });
      expect(result.errors).toEqual([]);
      textRevision = result.text_revision;
      times.push(milliseconds);
    }
    attempts.push(times);
    if (Math.max(...times) <= budget.milliseconds) {
      break;
    }
  }
  // Edits that take a reading of the whole text: what an import, a paste or a renamed table costs.
  const noteAt = largeText.indexOf("'", largeText.indexOf("\nNote ")) + 1;
  const wholeReadings: number[][] = [];
  for (const letters of ["BCDEF", "GHIJK"].slice(0, budget.attempts)) {
    const times: number[] = [];
    for (const letter of letters) {
      const { result, milliseconds } = await askCore(page, "dbml.edit", {
        changes: [{ from: noteAt, to: noteAt + 1, insert: letter }],
        editor_revision: textRevision,
      });
      expect(result.errors).toEqual([]);
      textRevision = result.text_revision;
      times.push(milliseconds);
    }
    wholeReadings.push(times);
    if (Math.max(...times) <= budget.wholeTextMilliseconds) {
      break;
    }
  }
  const history = await askCore(page, "undo", {});
  expect(history.result.revision).toBeGreaterThan(0);

  const timesText = (times: number[]) => times.map((time) => time.toFixed(0)).join(", ");
  const line = `${largeText.length} characters of DBML (${budget.tableCount} tables): first ${typed.milliseconds.toFixed(0)} ms, then edits in ${attempts.map(timesText).join("; ")} ms, and with the whole text read ${wholeReadings.map(timesText).join("; ")} ms`;
  console.log(line);
  await testInfo.attach("dbml-sync-milliseconds", {
    body: JSON.stringify({ first: typed.milliseconds, attempts, wholeReadings }, null, 2),
    contentType: "application/json",
  });
  expect(Math.max(...attempts.at(-1)!), line).toBeLessThanOrEqual(budget.milliseconds);
  expect(Math.max(...wholeReadings.at(-1)!), line).toBeLessThanOrEqual(
    budget.wholeTextMilliseconds,
  );
});
