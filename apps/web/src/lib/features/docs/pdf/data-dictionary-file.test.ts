// The page's side of the data dictionary's PDF: what it gives the worker, progress and Cancel.
import { readFileSync } from "node:fs";

import type { Diagram } from "@dbtablesketch/core-protocol";
import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";

import { downloadPdfMessages } from "#lib/i18n/download-pdf-messages.ts";

import { describeDocs } from "../docs-description.ts";
import { writeDataDictionaryFile } from "./data-dictionary-file.ts";
import type { DataDictionaryAnswer, DataDictionaryRequest } from "./data-dictionary-worker.ts";

class FakeWorker {
  static latest: FakeWorker;
  requests: DataDictionaryRequest[] = [];
  isStopped = false;
  onmessage: ((event: { data: DataDictionaryAnswer }) => void) | null = null;
  onerror: (() => void) | null = null;

  constructor() {
    FakeWorker.latest = this;
  }

  postMessage(request: DataDictionaryRequest) {
    this.requests.push(structuredClone(request));
  }

  terminate() {
    this.isStopped = true;
  }

  answer(data: DataDictionaryAnswer) {
    this.onmessage?.({ data });
  }
}

const document = JSON.parse(
  readFileSync(
    new URL(
      "../../../../../../../packages/core-protocol/fixtures/online-shop/postgresql.dbts.json",
      import.meta.url,
    ),
    "utf8",
  ),
) as Diagram;

function manyTables(tableCount: number) {
  const [table] = document.schema.tables;
  return describeDocs({
    ...document,
    schema: {
      ...document.schema,
      relationships: [],
      tables: Array.from({ length: tableCount }, (_, position) => ({
        ...table!,
        id: `table-${position}`,
        name: `table_${position}`,
      })),
    },
  });
}

const isAsked = () =>
  vi.waitFor(() => expect(FakeWorker.latest.requests.at(-1)).toEqual({ kind: "write" }));

beforeEach(() => vi.stubGlobal("Worker", FakeWorker));
afterEach(() => vi.unstubAllGlobals());

describe("writing the data dictionary in its worker", () => {
  test("DC-05.5 the tables are handed over in steps, and the progress and the file come back", async () => {
    const description = manyTables(250);
    const onProgress = vi.fn();
    const writing = writeDataDictionaryFile(description, { onProgress });
    await isAsked();
    const worker = FakeWorker.latest;
    const steps = worker.requests.flatMap((request) =>
      request.kind === "tables" ? [request.tables] : [],
    );
    expect(steps.map((tables) => tables.length)).toEqual([100, 100, 50]);
    expect(steps.flat()).toEqual(description.tables);

    worker.answer({ kind: "progress", writtenTables: 10, tableCount: 250 });
    expect(onProgress).toHaveBeenCalledWith({ writtenTables: 10, tableCount: 250 });
    const file = new Blob(["%PDF-"], { type: "application/pdf" });
    worker.answer({ kind: "written", file, missingCharacters: ["漢"] });
    expect(await writing).toEqual({ file, missingCharacters: ["漢"] });
    expect(worker.isStopped).toBe(true);
  });

  test("DC-05.5 Cancel stops the worker at once, also while the tables are handed over", async () => {
    for (const tableCount of [1, 5000]) {
      const canceling = new AbortController();
      const writing = writeDataDictionaryFile(manyTables(tableCount), {
        signal: canceling.signal,
      });
      canceling.abort();
      await expect(writing).rejects.toBe(canceling.signal.reason);
      const { latest } = FakeWorker;
      expect(latest.isStopped).toBe(true);
      const requestCount = latest.requests.length;
      await new Promise((resolve) => setTimeout(resolve, 20));
      expect(latest.requests).toHaveLength(requestCount);
    }
  });

  test("DC-05.5 a worker that fails is said, and stopped", async () => {
    for (const fail of [
      (worker: FakeWorker) => worker.answer({ kind: "failed" }),
      (worker: FakeWorker) => worker.onerror?.(),
    ]) {
      const writing = writeDataDictionaryFile(manyTables(1));
      await isAsked();
      fail(FakeWorker.latest);
      await expect(writing).rejects.toThrow(downloadPdfMessages.couldNotWrite);
      expect(FakeWorker.latest.isStopped).toBe(true);
    }
  });
});
