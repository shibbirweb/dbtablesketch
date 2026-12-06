// Restarts the core when its worker crashes (CR-02.4): a new worker, the diagram reopened from
// its recovery draft or the bytes last opened or saved, and a toast that the work is restored but
// the undo history was lost. Restarts run one at a time, and a core that keeps crashing is
// given up on so it never loops.
import type { CoreClient } from "#lib/core";
import type { DiagramStorageController } from "#lib/features/diagrams/diagram-storage-controller.svelte.ts";
import type { CoreSession } from "#lib/state/core-session.svelte.ts";

/** Restarts allowed within `crashWindowMilliseconds`; one more crash gives up. */
export const crashLimit = 3;
export const crashWindowMilliseconds = 60_000;

type RecoveryTargets = {
  session: Pick<CoreSession, "restart">;
  controller: Pick<
    DiagramStorageController,
    "noteCrash" | "reopenAfterCrash" | "reportCoreStopped" | "status"
  >;
  clientVersion: string;
  /** Tells the user the work is restored (the editor's toast). */
  onRestored: () => void;
};

export class CoreCrashRecovery {
  readonly #startClient: (onFailure: (problem: string) => void) => CoreClient;
  readonly #now: () => number;
  #targets: RecoveryTargets | null = null;
  #crashTimes: number[] = [];
  #restarting: Promise<void> = Promise.resolve();
  #hasGivenUp = false;

  constructor(
    startClient: (onFailure: (problem: string) => void) => CoreClient,
    now: () => number = Date.now,
  ) {
    this.#startClient = startClient;
    this.#now = now;
  }

  /** A core client whose crash restarts the core. */
  client(): CoreClient {
    return this.#startClient(() => this.#crashed());
  }

  /** Call in the same component setup that made the session, before any event can arrive. */
  attach(targets: RecoveryTargets): void {
    this.#targets = targets;
  }

  #crashed(): void {
    const targets = this.#targets;
    if (!targets || this.#hasGivenUp) {
      return;
    }
    const now = this.#now();
    this.#crashTimes = [
      ...this.#crashTimes.filter((time) => now - time < crashWindowMilliseconds),
      now,
    ];
    targets.controller.noteCrash();
    if (this.#crashTimes.length > crashLimit) {
      this.#hasGivenUp = true;
      targets.controller.reportCoreStopped();
      return;
    }
    // One restart at a time: a crash during a restart queues the next one after it.
    this.#restarting = this.#restarting.then(() => this.#restart(targets));
  }

  async #restart(targets: RecoveryTargets): Promise<void> {
    if (this.#hasGivenUp) {
      return;
    }
    try {
      await targets.session.restart(this.client(), targets.clientVersion);
      await targets.controller.reopenAfterCrash();
      if (targets.controller.status === "ready") {
        targets.onRestored();
      }
    } catch {
      // The new core crashed too: its own report queued the next restart.
    }
  }
}
