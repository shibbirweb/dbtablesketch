// What the page and the draft worker (draft-worker.ts) say to each other.
import type { RecoveryDraft } from "./recovery-drafts.ts";
import type { StorageProblem } from "./storage-adapter.ts";

/** One draft to write; its bytes are moved to the worker, not copied. */
export type DraftWorkerRequest = { databaseName: string; draft: RecoveryDraft };

export type DraftWorkerAnswer =
  | { kind: "started" }
  | { kind: "written" }
  | { kind: "failed"; problem: StorageProblem; message: string };
