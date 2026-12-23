// Keeps the page's import worker running (CR-04.7, CR-04.8, part 6 of the rust-core-wasm plan).
// The page starts the import worker next to the WebAssembly core worker, connects the two with a
// MessagePort and serves it `import.wasm`, `dbml.wasm` and `export.wasm` (D16). It replaces the worker, with fresh
// instances from the kept compiled modules (no fetch), when:
//
// - `import.wasm` crashed on a parse (a stack overflow on one statement): the worker reports the
//   parse and the statement, and the core worker sends the parse again without that statement;
// - a parse stopped answering: the worker reports each slice before it runs, and no slice for
//   longer than the time limit while a parse runs means it is stuck. A WebAssembly call that
//   never returns can only be stopped by terminating its worker, and the core worker fails the
//   parse with a message. A framework export that never ends is stopped the same way.
//
// Either way the core worker gets the new port with the reason (`previousWorkerStop`).
import {
  isImportWorkerReport,
  type ImportWorkerConnection,
  type ImportWorkerReport,
  type ImportWorkerStop,
} from "./import-module-host";
import {
  serveImportModule,
  type ImportModuleLoaders,
  type ImportModuleMessage,
  type ImportWorkerOnPage,
} from "./import-module-loading";

/**
 * How long a running parse may go without starting a slice (about 20 ms each) before it counts
 * as stuck: far above any slice of a working import, a 10 MiB one included.
 */
export const IMPORT_TIME_LIMIT_MILLISECONDS = 10_000;

/**
 * The time limit now. Tests set a shorter one in `importTimeLimitForTests` on the page's global
 * object (an init script or `page.evaluate`); no URL or setting reaches it. It is read at every
 * slice, so a test can set it back.
 */
export function importTimeLimitMilliseconds(pageGlobal: object = globalThis): number {
  const limitForTests = (pageGlobal as { importTimeLimitForTests?: unknown })
    .importTimeLimitForTests;
  return typeof limitForTests === "number" && limitForTests > 0
    ? limitForTests
    : IMPORT_TIME_LIMIT_MILLISECONDS;
}

/** An import worker as the page uses it. */
export type ImportWorkerHandle = ImportWorkerOnPage & Pick<Worker, "terminate">;

/** The page's timers; tests pass fakes. */
export type WatchdogTimers = {
  setTimeout(run: () => void, milliseconds: number): unknown;
  clearTimeout(timer: unknown): void;
};

export type ImportWorkerKeeperOptions = {
  startImportWorker: () => ImportWorkerHandle;
  importModules: ImportModuleLoaders;
  /** Sends the core worker the port of a new import worker (moving the port). */
  connectCoreWorker: (connection: ImportWorkerConnection, transfer: Transferable[]) => void;
  timeLimitMilliseconds?: () => number;
  timers?: WatchdogTimers;
};

export type ImportWorkerKeeper = {
  /** Stops the watchdog and terminates the import worker. */
  stop(): void;
};

const pageTimers: WatchdogTimers = {
  setTimeout: (run, milliseconds) => globalThis.setTimeout(run, milliseconds),
  clearTimeout: (timer) => globalThis.clearTimeout(timer as ReturnType<typeof setTimeout>),
};

/**
 * Starts an import worker, connects it to the core worker and serves it the modules, then
 * replaces it whenever it crashes or a parse runs past the time limit.
 */
export function keepImportWorker({
  startImportWorker,
  importModules,
  connectCoreWorker,
  timeLimitMilliseconds = importTimeLimitMilliseconds,
  timers = pageTimers,
}: ImportWorkerKeeperOptions): ImportWorkerKeeper {
  let importWorker: ImportWorkerHandle;
  let stopServingModule: () => void;
  let watchdogTimer: unknown = null;
  let isStopped = false;

  const stopWatchdog = () => {
    if (watchdogTimer !== null) {
      timers.clearTimeout(watchdogTimer);
      watchdogTimer = null;
    }
  };

  const hearReport = (report: ImportWorkerReport) => {
    if (report.kind === "slice-starts") {
      stopWatchdog();
      watchdogTimer = timers.setTimeout(() => {
        watchdogTimer = null;
        restart({ kind: "timed-out", workKind: report.workKind });
      }, timeLimitMilliseconds());
    } else if (report.kind === "idle") {
      stopWatchdog();
    } else {
      restart({
        kind: "crashed",
        workId: report.workId,
        statementIndex: report.statementIndex,
        reason: report.reason,
      });
    }
  };

  const onMessage = (event: MessageEvent<unknown>) => {
    if (isImportWorkerReport(event.data)) {
      hearReport(event.data);
    }
  };

  const stopImportWorker = () => {
    stopWatchdog();
    stopServingModule();
    importWorker.removeEventListener("message", onMessage);
    importWorker.terminate();
  };

  const start = (previousWorkerStop?: ImportWorkerStop) => {
    importWorker = startImportWorker();
    importWorker.addEventListener("message", onMessage);
    stopServingModule = serveImportModule(importWorker, importModules);
    const channel = new MessageChannel();
    importWorker.postMessage(
      { kind: "connect", port: channel.port2 } satisfies ImportModuleMessage,
      [channel.port2],
    );
    const connection: ImportWorkerConnection = previousWorkerStop
      ? { importWorkerPort: channel.port1, previousWorkerStop }
      : { importWorkerPort: channel.port1 };
    connectCoreWorker(connection, [channel.port1]);
  };

  const restart = (previousWorkerStop: ImportWorkerStop) => {
    if (isStopped) {
      return;
    }
    stopImportWorker();
    start(previousWorkerStop);
  };

  start();
  return {
    stop() {
      if (isStopped) {
        return;
      }
      isStopped = true;
      stopImportWorker();
    },
  };
}
