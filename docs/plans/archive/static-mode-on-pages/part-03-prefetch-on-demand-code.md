# Part 3: Prefetch on-demand code

## Goal

After the app starts, it loads every route's code and keeps what the core worker needs, so that with the network blocked once the first page has loaded, the diagram list and the editor still open and the core still starts (PG-10.2, first half; D5). The full feature tour and the same-origin check come in part 4.

## Read first

- `README.md` (rules, D5) and Handoff from part 2.
- `docs/plans/acceptance/02-diagrams-and-storage.md` line 69 (PG-10.2) and `docs/plans/11-ui-architecture.md` around line 683.
- The files the Code section names.

## Known facts

- Checked 2026-12-06 on `7867c66`: the routes are `/` (`apps/web/src/routes/+page.svelte`) and `/d/[id]` (`routes/d/[id]/+page.svelte`), with `+layout.svelte` and `+layout.ts`; SvelteKit loads a route's code on its first navigation, so a list opened offline cannot reach the editor until its code is loaded (`preloadCode` from `$app/navigation` loads it ahead).
- The only dynamic import is the design preview's editor (`features/diagrams/sample-diagrams.ts:68`, only when `__HAS_DESIGN_PREVIEW__`).
- Each core session starts a module worker from `new URL("./core-worker.ts", import.meta.url)` (`apps/web/src/lib/core/start-core-worker.ts:13`); a new worker fetches its script each time, so one started offline fails unless its script is kept (for example fetched once into a `Blob` URL, or a spare worker started ahead).
- The app has no web fonts (no `@font-face` in `apps/web/src` or `packages/ui/src`).
- The e2e build is `bun run build && bun run preview` under `PUBLIC_BASE_PATH` (`apps/web/playwright.config.ts:45` to `:50`).

## Code

- Approach (D5): one `prefetchAppCode()` started from the root layout once the first page is idle. It (1) loads both routes' code with SvelteKit's `preloadCode`, (2) loads the preview editor's chunk when the build has it, and (3) fetches the built core worker script once and keeps it as a `Blob` URL, so every later `startCoreWorker` starts from memory instead of the network. Before writing code, run `bun run build` in `apps/web` once and check that the worker is one file with no `import` of other chunks (`ls build/_app/immutable/workers/` and `grep -c "import" <file>`; Vite's default worker format is `iife`, one file). If it is not one file, stop and report `Part 3 blocked: the core worker build has chunks` with what you found.
- Files:
  - `apps/web/src/lib/core/core-worker-script.ts` (new):
    ```ts
    // The core worker's script (PG-10.2): fetched once after start and kept as a Blob URL, so a core
    // session started after the network is gone still starts. Until then, and in development (where
    // the worker is a module with imports a Blob URL cannot resolve), the built URL is used.
    import builtWorkerUrl from "./core-worker.ts?worker&url";

    let keptScriptUrl: string | null = null;
    let fetching: Promise<void> | null = null;

    /** The URL to start the core worker from. */
    export function coreWorkerScriptUrl(): string { return keptScriptUrl ?? builtWorkerUrl; }

    /** Fetches the worker script once and keeps it; a failure leaves the built URL and may be retried. */
    export function keepCoreWorkerScript(fetchScript: typeof fetch = fetch): Promise<void> {
      if (!import.meta.env.PROD || keptScriptUrl !== null) { return Promise.resolve(); }
      fetching ??= fetchScript(builtWorkerUrl)
        .then((response) => { if (!response.ok) { throw new Error(`HTTP ${response.status}`); } return response.blob(); })
        .then((script) => { keptScriptUrl = URL.createObjectURL(new Blob([script], { type: "text/javascript" })); })
        .catch(() => { /* stays on the built URL */ })
        .finally(() => { fetching = null; });
      return fetching;
    }
    ```
    For tests, export `forgetKeptCoreWorkerScript()` (revokes and clears) and let `keepCoreWorkerScript` take an `isProduction = import.meta.env.PROD` second parameter so a test can pass `true`.
  - `apps/web/src/lib/core/start-core-worker.ts`: `new Worker(coreWorkerScriptUrl(), { type: "module", name: "dbtablesketch-core" })`. Check `bun run build` still emits the worker (the `?worker&url` import now bundles it; the `new URL(...)` form is gone). Update the file's top comment. If the `?worker&url` import needs a type, add `/// <reference types="vite/client" />` to `apps/web/src/app.d.ts` only if `bun run check` asks for it.
  - `apps/web/src/lib/core/index.ts`: export `keepCoreWorkerScript`.
  - `apps/web/src/lib/app-prefetch.ts` (new):
    ```ts
    // Loads the app's on-demand code after start (PG-10.2), so with the network gone once the app
    // has loaded every Phase 1 feature still works. A reload offline needs install (PG-18).
    import { preloadCode } from "$app/navigation";
    import { resolve } from "$app/paths";
    import { keepCoreWorkerScript } from "#lib/core";
    import { loadPreviewEditor } from "#lib/features/diagrams/sample-diagrams.ts";

    export async function prefetchAppCode(): Promise<void> {
      await Promise.allSettled([
        preloadCode(resolve("/"), resolve("/d/[id]", { id: "prefetch" })),
        keepCoreWorkerScript(),
        loadPreviewEditor?.(),
      ]);
    }
    /** Starts the prefetch once the browser is idle, so the first page's load is not slowed. */
    export function prefetchAppCodeWhenIdle(): void {
      const start = () => void prefetchAppCode();
      if ("requestIdleCallback" in globalThis) { requestIdleCallback(start, { timeout: 2000 }); } else { setTimeout(start, 500); }
    }
    ```
    Check `preloadCode`'s signature in the installed SvelteKit (`grep -n "export function preloadCode\|export async function preloadCode" -A8 node_modules/@sveltejs/kit/src/runtime/client/client.js` or its types) and pass what it takes.
  - `apps/web/src/routes/+layout.svelte`: `import { onMount } from "svelte";` and `import { prefetchAppCodeWhenIdle } from "#lib/app-prefetch.ts";`, then `onMount(prefetchAppCodeWhenIdle);`.
  - `apps/web/src/lib/core/core-worker-script.test.ts` (new), titles: `PG-10.2 the worker script is fetched once and kept as a Blob URL`, `PG-10.2 a failed fetch keeps the built URL and can be retried`, `PG-10.2 nothing is fetched outside a production build`. Use a fake `fetch` returning `new Response("self.onmessage = () => {};")`.
  - `apps/web/tests/e2e/offline-after-load.spec.ts` (new): one test per step, each from a fresh page (`fullyParallel`):
    - `PG-10.2 with the network gone after load, a new diagram opens in the editor`: `goto(basePath + "/")`, wait until the prefetch is done (`await page.waitForFunction(() => performance.getEntriesByType("resource").some((entry) => entry.name.includes("/workers/")))` or a short `expect.poll` on the same), `await page.context().setOffline(true)`, New diagram, Create, the editor shows (`editor-title`), add a table with the toolbar's Table button, the status bar counts 1 table.
    - `PG-10.2 with the network gone after load, a saved diagram opens from the list`: put a diagram in storage with `saveDiagramsInBrowser` (`tests/e2e/browser-storage.ts`), load the list, wait as above, go offline, open it from the list, its tables show.
    - `PG-10.2 with the network gone after the editor loaded, Make a copy starts a second core`: open a sample (`openSample(page, "real")`), wait, offline, File > Make a copy > A new diagram, the copy opens ("Copy of ...").
    Copy the New diagram steps from `tests/e2e/new-and-copy.spec.ts` and the list steps from `diagram-list.spec.ts`.
- Pattern to copy: `features/diagrams/saving-preferences.svelte.ts` (injected browser APIs with defaults, for tests).

## Steps

1. `git pull` on `feat/static-mode-on-pages`.
2. Follow the Code section, with unit tests where the logic allows.
3. The e2e spec the Code section names (offline after load: the list, a new diagram, the editor); `bun run check`.
4. Commit (`feat:[#249] prefetch the app's code after start so it works offline`) with Status and Handoff, push, wait for CI and fix what this part broke.

## Done when

- The part's PG-10.2 e2e tests pass in CI; every other check passes, the performance job too.

## Review before ending

- The prefetch starts only after the first page is interactive, so the start page's load time does not grow.
- Tick this part in README Status and rewrite README Handoff.
