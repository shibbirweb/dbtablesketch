// The page's side of the draft worker (draft-worker.ts), started with the first large draft. Its
// script is part of the app's own, so it also starts after the network is gone (PG-10.2).
import type { DraftWorkerAnswer, DraftWorkerRequest } from "./draft-worker-messages.ts";
import DraftWorker from "./draft-worker.ts?worker&inline";
import type { RecoveryDraft } from "./recovery-drafts.ts";
import { StorageError } from "./storage-adapter.ts";

export class DraftWorkerClient {
  readonly #startWorker: () => Worker;
  /** The running worker, or null in a browser that could not start it. */
  #worker: Promise<Worker | null> | null = null;

  constructor(startWorker: () => Worker = () => new DraftWorker({ name: "dbtablesketch-drafts" })) {
    this.#startWorker = startWorker;
  }

  /** Resolves once the worker can take a draft; false when the page has to write it itself. */
  async isReady(): Promise<boolean> {
    this.#worker ??= this.#start();
    return (await this.#worker) !== null;
  }

  /**
   * Moves the draft's bytes to the worker (they are empty here afterwards) and resolves once it is
   * stored. One draft at a time, after `isReady`.
   */
  async write(databaseName: string, draft: RecoveryDraft): Promise<void> {
    const worker = await this.#worker;
    if (!worker) {
      throw new StorageError("failed", "The draft worker is not running.");
    }
    const answer = await new Promise<DraftWorkerAnswer>((resolve) => {
      worker.onmessage = ({ data }: MessageEvent<DraftWorkerAnswer>) => resolve(data);
      worker.onerror = ({ message }) => {
        // The page writes the next drafts.
        this.#worker = Promise.resolve(null);
        worker.terminate();
        resolve({ kind: "failed", problem: "failed", message });
      };
      const request: DraftWorkerRequest = { databaseName, draft };
      worker.postMessage(request, [draft.bytes]);
    });
    if (answer.kind === "failed") {
      throw new StorageError(answer.problem, answer.message);
    }
  }

  #start(): Promise<Worker | null> {
    return new Promise((resolve) => {
      try {
        const worker = this.#startWorker();
        worker.onmessage = () => resolve(worker);
        worker.onerror = () => {
          worker.terminate();
          resolve(null);
        };
      } catch {
        resolve(null);
      }
    });
  }
}
