# Part 9: Worker crash recovery

## Goal

When the core's worker crashes, the real editor starts a new worker, reopens the diagram from its recovery draft (or its saved copy when there is no draft), fails every pending request, and a toast says the work is restored and the undo history was lost (CR-02.4).

## Read first

- `README.md`.
- `docs/plans/acceptance/07-platform.md` lines 15 to 24 (CR-02).
- `apps/web/src/lib/core/worker-transport.ts`, `core-client.ts` lines 80 to 129, `start-core-worker.ts`.
- `apps/web/src/lib/state/core-session.svelte.ts` lines 40 to 140.
- `apps/web/src/lib/storage/recovery-drafts.ts`.
- `apps/web/src/lib/features/diagrams/diagram-storage-controller.svelte.ts` lines 43 to 320; `diagram-editor.svelte` lines 98 to 130 and 514 to 562.

## Known facts

- `workerTransport` reports worker failures through `onFailure(listener)`, which nothing uses yet (`worker-transport.ts:8` to `:40`); `CoreClient.failPending(code, message)` exists (`core-client.ts:85`), checked 2026-12-06.
- The real editor makes its session with `new CoreSession(startCoreWorker())` (`diagram-editor.svelte:98`); `startCoreWorker` returns only the client (`start-core-worker.ts:6` to `:12`).
- Recovery drafts are written about 1 s after the last change with `serialize` `mark_saved: false` and read with `RecoveryDrafts.read(diagramId)` (`recovery-drafts.ts:42`; PG-08.3).

## Code

Checked against the code on 2026-12-06 (head `928b3f8`).

**1. Report the crash once, with pending requests failed** (`apps/web/src/lib/core/start-core-worker.ts`). The optional listener keeps every other caller (`startSecondSession` in both editors, the tests) unchanged:

```ts
export function startCoreWorker(onFailure?: (problem: string) => void): CoreClient {
  const worker = new Worker(/* as now */);
  const transport = workerTransport(worker);
  const client = new CoreClient(transport);
  let hasFailed = false;
  transport.onFailure((problem) => {
    if (hasFailed) { return; }          // a dying worker can fire `error` more than once
    hasFailed = true;
    client.failPending("internal", messages.coreCrash.requestStopped);
    onFailure?.(problem);
  });
  return client;
}
```

`CoreClient` stays as it is (`failPending` exists, `core-client.ts:85`).

**2. `CoreSession.restart(client, clientVersion)`** (`apps/web/src/lib/state/core-session.svelte.ts`). `#client` loses `readonly`. Move the five `client.on(...)` subscriptions in the constructor into `#listenTo(client): (() => void)[]`, so the constructor is `this.#stopListening = this.#listenTo(client)` (`#stopListening` loses `readonly` too). Then:

```ts
/**
 * After the core crashed (CR-02.4): drops the old core (its waiting requests have failed),
 * forgets what the UI knew of its document and greets the new core. Opening the diagram again
 * is the caller's job (DiagramStorageController.reopenAfterCrash).
 */
async restart(client: CoreClient, clientVersion: string): Promise<void> {
  for (const stopListening of this.#stopListening) { stopListening(); }
  this.#client.close();
  this.#client = client;
  this.#stopListening = this.#listenTo(client);
  this.#pendingEdits.clear();
  this.documentId = null;
  this.isDirty = false;
  this.history = emptyHistory;
  this.issues = noIssues;
  await this.start(clientVersion);
}
```

`openCount` goes up when the diagram is opened again (`#adopt`), so the index, render cache, details and enums reload as they do after Restore changes.

**3. `DiagramStorageController.reopenAfterCrash()`** (`apps/web/src/lib/features/diagrams/diagram-storage-controller.svelte.ts`). It needs the newest bytes this visit knows of, since the dead worker cannot be serialized:

- New fields: `#lastKnownBytes: ArrayBuffer | null`, `#lastKnownAt: string` (ISO), `#lastKnownDiagramId: string | null`. Set them in `#openBytes` after the open (bytes as given; `session.open` copies them, so the kept buffer stays whole; the id from `session.documentId`), and in `save()` and `saveToFile()` after a successful write (the serialized bytes, `this.#now()`).
- `DraftWriter` (`apps/web/src/lib/storage/recovery-drafts.ts:84`) gains a public `lastWrittenAt: string | null = null`, set in `#write` after `drafts.write` succeeds (to the same `now()` value it wrote).

```ts
/**
 * After the core restarted (CR-02.4): opens this visit's recovery draft when one was written
 * after the last open or save, otherwise the bytes last opened or saved. A draft's changes stay
 * unsaved; otherwise the unsaved state stays as it was. Changes in the last second before the
 * crash, not yet in a draft, are lost.
 */
async reopenAfterCrash(): Promise<void> {
  this.#draftWriter.cancel();
  const diagramId = this.#lastKnownDiagramId;
  const knownBytes = this.#lastKnownBytes;
  const hadUnwrittenChanges = this.#hasUnwrittenChanges || this.#wasDirtyAtCrash;
  const writtenAt = this.#draftWriter.lastWrittenAt;
  let draft: RecoveryDraft | null = null;
  if (diagramId && writtenAt && writtenAt > this.#lastKnownAt) {
    draft = await this.#recoveryDrafts.read(diagramId).catch(() => null);
  }
  await this.#open(async () => {
    if (draft) { await this.#openBytes(draft.bytes); this.#hasUnwrittenChanges = true; return; }
    if (!knownBytes) { throw new Error(messages.coreCrash.nothingToReopen); }
    await this.#openBytes(knownBytes);
    this.#hasUnwrittenChanges = hadUnwrittenChanges;
  });
}
```

`session.restart` clears `isDirty`, so the crash recovery (step 4) calls `controller.noteCrash()` first, which records `this.#session.isDirty` in a `#wasDirtyAtCrash` field that `reopenAfterCrash` reads. Also add `reportCoreStopped(): void` (status `failed`, `loadProblem = messages.coreCrash.stoppedTooOften`), shown by the editor's existing failure screen (`diagram-editor.svelte:738`).

**4. `CoreCrashRecovery`**, new `apps/web/src/lib/features/shell/core-crash-recovery.ts` (no runes; unit tested on its own):

```ts
export const crashLimit = 3;                 // restarts allowed ...
export const crashWindowMilliseconds = 60_000; // ... within this time

type RecoveryTargets = {
  session: Pick<CoreSession, "restart">;
  controller: Pick<DiagramStorageController, "noteCrash" | "reopenAfterCrash" | "reportCoreStopped" | "status">;
  clientVersion: string;
  onRestored: () => void;     // the editor's toast
};

export class CoreCrashRecovery {
  #targets: RecoveryTargets | null = null;
  #crashTimes: number[] = [];
  #restarting: Promise<void> = Promise.resolve();
  #hasGivenUp = false;

  constructor(
    private readonly startClient: (onFailure: (problem: string) => void) => CoreClient,
    private readonly now: () => number = Date.now,
  ) {}

  /** A core client whose crash restarts the core. */
  client(): CoreClient { return this.startClient(() => this.#crashed()); }

  /** Called in the same component setup that made the session, before any event can arrive. */
  attach(targets: RecoveryTargets): void { this.#targets = targets; }

  #crashed(): void {
    const targets = this.#targets;
    if (!targets || this.#hasGivenUp) { return; }
    const now = this.now();
    this.#crashTimes = [...this.#crashTimes.filter((time) => now - time < crashWindowMilliseconds), now];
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
    if (this.#hasGivenUp) { return; }
    try {
      await targets.session.restart(this.client(), targets.clientVersion);
      await targets.controller.reopenAfterCrash();
      if (targets.controller.status === "ready") { targets.onRestored(); }
    } catch {
      // The new core crashed too: its own report queued the next restart.
    }
  }
}
```

`noteCrash` must only record `isDirty` on the first crash of a burst (a second crash during the restart sees `isDirty` already false): keep `#wasDirtyAtCrash ||= this.#session.isDirty`, cleared at the end of a successful `reopenAfterCrash`.

**5. Editor wiring** (`apps/web/src/lib/features/shell/diagram-editor.svelte:102`):

```ts
const crashRecovery = new CoreCrashRecovery(startCoreWorker);
const session = provideCoreSession(new CoreSession(crashRecovery.client()));
const controller = provideDiagramStorageController(new DiagramStorageController({ /* as now */ }));
crashRecovery.attach({
  session,
  controller,
  clientVersion: appVersion,
  onRestored: () => toast(messages.coreCrash.restored),
});
```

The tab lock, selection and viewport stay as they are (ids are kept in the file). The preview editor (`preview-editor.svelte`) is not changed: CR-02.4 is about the app, and the preview stays as the owner approved it.

**6. Messages** (`apps/web/src/lib/i18n/en.ts`, next to `recovery`):

```ts
coreCrash: {
  restored: "The editor stopped and restarted. Your work is restored, but the undo history was lost.",
  requestStopped: "The editor stopped before it finished this.",
  nothingToReopen: "The editor stopped and the diagram could not be opened again. Reload the page.",
  stoppedTooOften: "The editor keeps stopping. Reload the page; unsaved changes come back from the recovery draft.",
},
```

**7. Tests.**

- Unit, `apps/web/src/lib/features/shell/core-crash-recovery.test.ts` (`test("CR-02.4 ...")`): fake `startClient` returning `CoreClient`s over a fake `Transport` that never answers, keeping each `onFailure` so the test fires it; fake session and controller recording calls. Cases: a crash restarts once and calls `onRestored`; a request waiting at the crash rejects with code `internal` (this one goes through the real `startCoreWorker` logic, so move the once-only failure wiring into an exported `reportFailureOnce(transport, client, onFailure)` in `start-core-worker.ts` and test that); a second crash during the restart restarts again after the first finishes, never two at once; a fourth crash within a minute gives up (`reportCoreStopped`) and starts no client; crashes a minute apart keep restarting.
- Unit, `diagram-storage-controller.svelte.test.ts`: `reopenAfterCrash` opens this visit's draft (unsaved afterwards), else the last opened bytes, else the last saved bytes after a Save; a draft from an earlier visit (written before the open) is not used. Copy the existing fakes in that file.
- E2e, `apps/web/tests/e2e/core-crash-recovery.spec.ts`, no hook in app code: Playwright reaches the worker through `page.workers()` (the one whose `url()` contains `core-worker`), and an uncaught error thrown there fires `error` on the page's `Worker`:

```ts
async function crashCore(page: Page): Promise<void> {
  const coreWorker = page.workers().find((worker) => worker.url().includes("core-worker"));
  expect(coreWorker).toBeDefined();
  await coreWorker!.evaluate(() => { setTimeout(() => { throw new Error("test crash"); }, 0); });
}
```

  Test 1 (`CR-02.4 a crashed core restarts and the diagram comes back from its recovery draft`): steps as `unsaved-changes-and-tabs.spec.ts:222` (`withoutFileSystemAccess`, `openBlogFromTheList`, save, rename to "Company blog", wait 1.5 s for the draft; copy its local `saveInBrowser` and `renameDiagram` into a shared helper in `tests/e2e/diagram-files.ts` rather than duplicating them), then `crashCore`; expect the toast text, `editor-title` "Company blog", `saved-state` containing "unsaved changes", and Undo unavailable (the same check the history tests use; find it with `grep -n "Undo" tests/e2e/*.spec.ts`). Test 2: crash, wait for the toast, crash the new worker (look it up again), expect the diagram back a second time. If `page.workers()` does not list the worker or the error does not reach the page, stop and report it (`Part 9 blocked:`) rather than adding a test hook to the app.

## Steps

1. `git pull` on `feat/core-handoff`.
2. Surface worker failures from `startCoreWorker` and restart in `CoreSession` as the Code section says.
3. Reopen from the recovery draft and show the toast (text in `en.ts`).
4. Unit tests with a fake transport that fails (pending requests rejected, the session reopened from the draft); an e2e test `apps/web/tests/e2e/core-crash-recovery.spec.ts` that makes the worker fail through the test hook from Code and checks the diagram and the toast.
5. `bun run check`; CHANGELOG line.
6. Commit (`feat:[#251] ...`) with Status and Handoff, push, wait for CI.

## Done when

- The CR-02.4 unit and e2e tests pass in CI; every other check passes.

## Review before ending

- A second crash right after the first restarts again and never loops.
- Tick this part in README Status and rewrite README Handoff.
