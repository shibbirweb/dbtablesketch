// CoreCrashRecovery with fake core workers: a transport that never answers and fails when the
// test says so, wired through the real reportFailureOnce from startCoreWorker.
import { describe, expect, test } from "vitest";

import { CoreClient, CoreRequestError, reportFailureOnce } from "#lib/core";
import { messages } from "#lib/i18n/en.ts";

import { CoreCrashRecovery, crashLimit, crashWindowMilliseconds } from "./core-crash-recovery.ts";

/** A worker transport that never answers; `crash()` fires its failure listeners. */
function fakeWorkerTransport() {
  const failureListeners = new Set<(problem: string) => void>();
  return {
    send() {},
    onMessage() {
      return () => undefined;
    },
    onFailure(listener: (problem: string) => void) {
      failureListeners.add(listener);
      return () => failureListeners.delete(listener);
    },
    close() {
      failureListeners.clear();
    },
    crash() {
      for (const listener of failureListeners) {
        listener("test crash");
      }
    },
  };
}

/** Lets queued promise callbacks and timers run. */
function settle(): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, 0));
}

function crashRecoveryWithFakes() {
  const workers: { client: CoreClient; transport: ReturnType<typeof fakeWorkerTransport> }[] = [];
  const clock = { time: 1_000_000 };
  const recovery = new CoreCrashRecovery(
    (onFailure) => {
      const transport = fakeWorkerTransport();
      const client = new CoreClient(transport);
      reportFailureOnce(transport, client, onFailure);
      workers.push({ client, transport });
      return client;
    },
    () => clock.time,
  );

  const calls = { restarts: 0, reopens: 0, notedCrashes: 0, coreStopped: 0, restored: 0 };
  let restartsRunning = 0;
  let mostRestartsAtOnce = 0;
  let holdRestart: Promise<void> | null = null;
  const session = {
    async restart(client: CoreClient) {
      calls.restarts += 1;
      restartsRunning += 1;
      mostRestartsAtOnce = Math.max(mostRestartsAtOnce, restartsRunning);
      expect(client).toBe(workers.at(-1)?.client);
      if (holdRestart) {
        await holdRestart;
      }
      restartsRunning -= 1;
    },
  };
  const controller = {
    status: "ready" as const,
    noteCrash() {
      calls.notedCrashes += 1;
    },
    async reopenAfterCrash() {
      calls.reopens += 1;
    },
    reportCoreStopped() {
      calls.coreStopped += 1;
    },
  };
  const firstClient = recovery.client();
  recovery.attach({
    session,
    controller,
    clientVersion: "test",
    onRestored: () => (calls.restored += 1),
  });
  return {
    workers,
    clock,
    calls,
    firstClient,
    mostRestartsAtOnce: () => mostRestartsAtOnce,
    holdRestarts() {
      let release = () => {};
      holdRestart = new Promise((resolve) => (release = resolve));
      return () => {
        holdRestart = null;
        release();
      };
    },
    /** Crashes the newest core worker and lets the restart run. */
    async crashNewestWorker() {
      workers.at(-1)?.transport.crash();
      await settle();
    },
  };
}

describe("CoreCrashRecovery", () => {
  test("CR-02.4 a crash restarts the core once, reopens the diagram and says the work is restored", async () => {
    const fakes = crashRecoveryWithFakes();
    fakes.workers[0]!.transport.crash();
    // A dying worker can report more than once; it still restarts once.
    fakes.workers[0]!.transport.crash();
    await settle();
    expect(fakes.workers).toHaveLength(2);
    expect(fakes.calls).toEqual({
      restarts: 1,
      reopens: 1,
      notedCrashes: 1,
      coreStopped: 0,
      restored: 1,
    });
  });

  test("CR-02.4 a request waiting when the core crashes fails with internal", async () => {
    const fakes = crashRecoveryWithFakes();
    const waiting = fakes.firstClient.request("stats", {});
    fakes.workers[0]!.transport.crash();
    const error = await waiting.catch((problem: unknown) => problem);
    expect(error).toBeInstanceOf(CoreRequestError);
    expect(error).toMatchObject({
      code: "internal",
      message: messages.coreCrash.requestStopped,
    });
  });

  test("CR-02.4 a crash during a restart restarts again after it, never two at once", async () => {
    const fakes = crashRecoveryWithFakes();
    const releaseRestarts = fakes.holdRestarts();
    await fakes.crashNewestWorker();
    expect(fakes.calls.restarts).toBe(1);
    // The new core crashes while the first restart still runs.
    await fakes.crashNewestWorker();
    expect(fakes.calls.restarts).toBe(1);
    releaseRestarts();
    await settle();
    await settle();
    expect(fakes.calls.restarts).toBe(2);
    expect(fakes.calls.reopens).toBe(2);
    expect(fakes.mostRestartsAtOnce()).toBe(1);
    expect(fakes.workers).toHaveLength(3);
  });

  test("CR-02.4 one crash more than the limit within a minute gives up and starts no core", async () => {
    const fakes = crashRecoveryWithFakes();
    for (let crash = 1; crash <= crashLimit; crash += 1) {
      await fakes.crashNewestWorker();
      fakes.clock.time += 1000;
    }
    expect(fakes.calls.restarts).toBe(crashLimit);
    expect(fakes.calls.coreStopped).toBe(0);

    await fakes.crashNewestWorker();
    expect(fakes.calls.coreStopped).toBe(1);
    expect(fakes.calls.restarts).toBe(crashLimit);
    expect(fakes.workers).toHaveLength(crashLimit + 1);
  });

  test("CR-02.4 crashes a minute apart keep restarting", async () => {
    const fakes = crashRecoveryWithFakes();
    for (let crash = 1; crash <= crashLimit + 2; crash += 1) {
      await fakes.crashNewestWorker();
      fakes.clock.time += crashWindowMilliseconds;
    }
    expect(fakes.calls.restarts).toBe(crashLimit + 2);
    expect(fakes.calls.restored).toBe(crashLimit + 2);
    expect(fakes.calls.coreStopped).toBe(0);
  });
});
