// Writes the recovery drafts of large diagrams away from the page (CM-03.6): the browser copies and
// packs a draft's bytes in the thread that stores it, about 35 ms for 2,000 tables in the middle of
// typing. Started by `draft-worker-client.ts`, which has checked that the database is there.
import {
  openBrowserDatabase,
  sharedDatabaseConnection,
  storeNames,
  transactionDone,
} from "./browser-database.ts";
import type { DraftWorkerAnswer, DraftWorkerRequest } from "./draft-worker-messages.ts";
import { toStorageError } from "./storage-adapter.ts";

const send = (answer: DraftWorkerAnswer) => self.postMessage(answer);

let database: (() => Promise<IDBDatabase>) | null = null;

self.onmessage = async ({ data: request }: MessageEvent<DraftWorkerRequest>) => {
  try {
    database ??= sharedDatabaseConnection(() =>
      openBrowserDatabase(undefined, request.databaseName),
    );
    const transaction = (await database()).transaction(storeNames.recoveryDrafts, "readwrite");
    const written = transactionDone(transaction);
    transaction.objectStore(storeNames.recoveryDrafts).put(request.draft);
    await written;
    send({ kind: "written" });
  } catch (error) {
    const { problem, message } = toStorageError(error, "The recovery draft could not be written.");
    send({ kind: "failed", problem, message });
  }
};

send({ kind: "started" });
