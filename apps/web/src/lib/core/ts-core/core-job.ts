// Long-running requests (09-core-interface.md, Events and Import): a job announces `progress`
// with its id, gives the worker a turn between steps so a `cancel` for it can arrive, and fails
// with `cancelled` once one has. The first progress event goes out before any work, so the UI
// knows the job id to cancel.
import type { Id } from "@dbtablesketch/core-protocol";

import { CoreFailure } from "./core-failure";
import type { CoreState } from "./core-state";

/** How long a job works before it reports progress and lets other messages in. */
const workMillisecondsBetweenTurns = 20;

/** Gives the event loop a turn, so messages waiting for the worker are handled. */
function nextTurn(): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, 0));
}

export class CoreJob {
  readonly id: Id;
  private isCancelled = false;
  private lastTurnAt = Date.now();
  private lastTotal = 1;
  private readonly sessionNumber: number;

  constructor(
    private readonly state: CoreState,
    private readonly label: string,
  ) {
    this.id = state.makeId();
    this.sessionNumber = state.sessionNumber;
    state.jobs.set(this.id, this);
  }

  cancel(): void {
    this.isCancelled = true;
  }

  /** Announces where the job is and lets other messages in; fails once the job is cancelled. */
  async report(done: number, total: number): Promise<void> {
    this.lastTotal = total;
    this.state.announceProgress({ job_id: this.id, label: this.label, done, total });
    await nextTurn();
    this.lastTurnAt = Date.now();
    this.failWhenStopped();
  }

  /** Reports progress only when the job has worked for a while since its last turn. */
  async reportWhenDue(done: number, total: number): Promise<void> {
    if (Date.now() - this.lastTurnAt >= workMillisecondsBetweenTurns) {
      await this.report(done, total);
    }
  }

  /** Fails with `cancelled` when a `cancel` came in or the diagram was replaced meanwhile. */
  failWhenStopped(): void {
    if (this.isCancelled) {
      throw new CoreFailure("cancelled", `${this.label} was cancelled`, { job_id: this.id });
    }
    if (this.state.sessionNumber !== this.sessionNumber) {
      throw new CoreFailure(
        "cancelled",
        `${this.label} stopped because another diagram was opened or the diagram was closed`,
        { job_id: this.id },
      );
    }
  }

  /** Announces the job as done (the last progress event, `done` equal to `total`). */
  announceDone(): void {
    this.state.announceProgress({
      job_id: this.id,
      label: this.label,
      done: this.lastTotal,
      total: this.lastTotal,
    });
  }

  finish(): void {
    this.state.jobs.delete(this.id);
  }
}

/** Runs work as a job: the job is forgotten when the work ends, however it ends. */
export async function runJob<Result>(
  state: CoreState,
  label: string,
  work: (job: CoreJob) => Promise<Result>,
): Promise<Result> {
  const job = new CoreJob(state, label);
  try {
    return await work(job);
  } finally {
    job.finish();
  }
}
