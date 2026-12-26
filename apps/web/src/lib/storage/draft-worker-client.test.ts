// The page's side of the draft worker, against a stand-in for the worker.
import { describe, expect, test, vi } from "vitest";

import { DraftWorkerClient } from "./draft-worker-client.ts";
import type { DraftWorkerAnswer } from "./draft-worker-messages.ts";

const draft = () => ({
  diagramId: "large",
  bytes: new ArrayBuffer(8),
  writtenAt: "2026-12-26T10:00:00.000Z",
});

function standInWorker() {
  const worker = {
    onmessage: null as ((event: { data: DraftWorkerAnswer }) => void) | null,
    onerror: null as ((event: { message: string }) => void) | null,
    postMessage: vi.fn(),
    terminate: vi.fn(),
  };
  return {
    worker,
    client: new DraftWorkerClient(() => worker as unknown as Worker),
    answer: (data: DraftWorkerAnswer) => worker.onmessage?.({ data }),
  };
}

describe("DraftWorkerClient", () => {
  test("PG-08.3 a draft's bytes are moved to the worker, and the write ends with its answer", async () => {
    const { worker, client, answer } = standInWorker();
    const ready = client.isReady();
    answer({ kind: "started" });
    expect(await ready).toBe(true);

    const sent = draft();
    const written = client.write("dbtablesketch", sent);
    await vi.waitFor(() => expect(worker.postMessage).toHaveBeenCalledOnce());
    expect(worker.postMessage).toHaveBeenCalledWith(
      { databaseName: "dbtablesketch", draft: sent },
      [sent.bytes],
    );
    answer({ kind: "written" });
    await written;

    const refused = client.write("dbtablesketch", draft());
    const problem = expect(refused).rejects.toMatchObject({ problem: "full", message: "No room" });
    await vi.waitFor(() => expect(worker.postMessage).toHaveBeenCalledTimes(2));
    answer({ kind: "failed", problem: "full", message: "No room" });
    await problem;
  });

  test("PG-08.3 a worker that cannot start or that crashes leaves the writing to the page", async () => {
    const throwing = new DraftWorkerClient(() => {
      throw new Error("No workers here");
    });
    expect(await throwing.isReady()).toBe(false);

    const failing = standInWorker();
    const ready = failing.client.isReady();
    failing.worker.onerror?.({ message: "Not loaded" });
    expect(await ready).toBe(false);

    const crashing = standInWorker();
    const started = crashing.client.isReady();
    crashing.answer({ kind: "started" });
    await started;
    const written = crashing.client.write("dbtablesketch", draft());
    const problem = expect(written).rejects.toMatchObject({ problem: "failed" });
    await vi.waitFor(() => expect(crashing.worker.postMessage).toHaveBeenCalledOnce());
    crashing.worker.onerror?.({ message: "Crashed" });
    await problem;
    expect(await crashing.client.isReady()).toBe(false);
  });
});
