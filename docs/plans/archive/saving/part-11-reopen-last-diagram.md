# Part 11: Reopen the last diagram

## Goal

Opening the app without a diagram link reopens the diagram that was open last; the logo and File > Close still go to the diagram list, and a diagram that no longer exists opens the list (PG-08.9).

## Read first

- `README.md` and Handoff from part 10.
- `docs/plans/acceptance/02-diagrams-and-storage.md` line 27.
- `apps/web/src/routes/+page.svelte` and `apps/web/src/routes/d/[id]/+page.svelte`.

## Known facts

- The logo links to `resolve("/")` (`features/shell/editor-top-bar.svelte`); File > Close goes to the list with `goto` (PG-08.7). Both are client navigations, never a page load.

- Checked 2026-12-06 on `c7f5fab`: the root layout (`routes/+layout.svelte`) provides app storage and the hand-off; the start page loads the list in `onMount` (`routes/+page.svelte:79` to `:84`) and deletes through `deleteDiagram` (`:197` to `:205`, `diagramList.remove`). The editor opens the diagram in `onMount` and starts the tab lock when `controller.status === "ready"` (`features/shell/diagram-editor.svelte:575` to `:585`).
- `SavingPreferences` (`features/diagrams/saving-preferences.svelte.ts`) keeps `StoredPreferences` (`:12`), `defaults` (`:22`), reads each field with a type check and a default (`:50` to `:55`), and holds `$state` fields (`:72`) set in the constructor (`:83`). The e2e storage states come from `savingPreferencesEntry(isAutosaveOn)` in `tests/e2e/first-visit-answered.ts:10` to `:20` (`answeredStorageState`, `autosaveOffStorageState`).
- About 20 e2e files call `page.goto(\`${basePath}/\`)`, several after opening a diagram (D13).

## Code

- Approach (D13): the editor remembers the diagram it opened; the start page, only on the page load that enters the app (`afterNavigate` with `navigation.type === "enter"`), checks the remembered id against the saved diagrams and replaces the address with the editor's. A diagram that is gone is forgotten and the list stays.
- Files:
  - `apps/web/src/lib/features/diagrams/last-diagram.ts` (new):
    ```ts
    // The diagram that was open last (PG-08.9), so opening the app without a diagram link reopens it.
    export const lastDiagramStorageKey = "dbtablesketch.last-diagram";
    type LastDiagramStorage = Pick<Storage, "getItem" | "setItem" | "removeItem">;
    function browserStorage(): LastDiagramStorage | null  // globalThis.localStorage ?? null, inside try (copy saving-preferences.svelte.ts's browserStorage)
    export function rememberLastDiagram(diagramId: string, storage = browserStorage()): void   // setItem; errors ignored
    export function lastDiagramId(storage = browserStorage()): string | null                    // getItem; errors give null
    export function forgetLastDiagram(storage = browserStorage()): void                         // removeItem; errors ignored
    /** The diagram to reopen: the remembered one when it is still saved here, else null (and forgotten). */
    export function diagramToReopen(savedDiagramIds: readonly string[], storage = browserStorage()): string | null
    ```
  - `apps/web/src/lib/features/diagrams/last-diagram.test.ts` (new), with a `Map`-backed fake storage.
  - `features/diagrams/saving-preferences.svelte.ts`: `StoredPreferences.isReopenLastDiagramOn: boolean`, default `true`, read with the same type check as `isAutosaveOn`, a `$state` field `isReopenLastDiagramOn = $state(true)` set in the constructor and written by `update`. Not shown in `preferences-dialog.svelte` (D13).
  - `features/shell/diagram-editor.svelte`: in the `.then` that sees `controller.status === "ready"` (`:581`), call `rememberLastDiagram(diagramId)` before `tabLock.start()`.
  - `routes/+page.svelte`: `import { afterNavigate, goto } from "$app/navigation"`; after `diagramList` is made:
    ```ts
    // PG-08.9: entering the app at the list reopens the diagram open last; the logo and File > Close
    // reach the list by client navigation, which is never "enter".
    afterNavigate((navigation) => {
      if (navigation.type !== "enter" || !savingPreferences.isReopenLastDiagramOn) {
        return;
      }
      void reopenLastDiagram();
    });
    async function reopenLastDiagram() {
      await diagramList.load();          // load() is cheap and already called in onMount; calling it here is fine
      const diagramId = diagramToReopen(diagramList.diagrams.map((diagram) => diagram.id));
      if (diagramId) {
        await goto(resolve("/d/[id]", { id: diagramId }), { replaceState: true });
      }
    }
    ```
    `deleteDiagram`: after `diagramList.remove`, `if (lastDiagramId() === diagram.id) forgetLastDiagram();`. The first-visit question shows on the list as today; when the redirect happens the editor shows it instead.
  - `tests/e2e/first-visit-answered.ts`: `savingPreferencesEntry` writes `isReopenLastDiagramOn: false` too (both storage states), and a new `export function reopenLastDiagramStorageState(origin: string)` returns the answered state with `isReopenLastDiagramOn: true`.
  - `apps/web/tests/e2e/saving-reopen-last.spec.ts` (new), every test with `test.use({ storageState: reopenLastDiagramStorageState(appOrigin) })` (`appOrigin` from `playwright.config.ts`); diagrams put in storage with `saveDiagramsInBrowser` from `tests/e2e/browser-storage.ts`.
- Test titles: unit `PG-08.9 the remembered diagram is reopened while it is still saved`, `PG-08.9 a diagram that no longer exists is forgotten`, `PG-08.9 nothing is remembered on a first visit`, `storage errors are ignored`; e2e `PG-08.9 opening the app without a diagram link reopens the diagram open last`, `PG-08.9 the logo and File > Close still go to the diagram list`, `PG-08.9 a deleted diagram is not reopened and the list shows`, `PG-08.9 a diagram link opens that diagram, not the last one`.
- Pattern to copy: `saving-preferences.svelte.ts` (`browserStorage`, try and ignore), `saving-first-visit.spec.ts` (a `test.use` storage state per file), `diagram-list.spec.ts:25` to `:50` (diagrams in storage).

## Steps

1. `git pull` on `feat/saving`.
2. Follow the Code section, with unit tests; run the touched folders' vitest.
3. `saving-reopen-last.spec.ts` with the Code section's tests; `bun run check`.
4. Add a CHANGELOG line. Commit (`feat:[#247] reopen the last diagram when the app starts`) with Status and Handoff, push, wait for CI.

## Done when

- PG-08.9 has passing tests in CI; every other check passes.

## Review before ending

- Tick this part in README Status and rewrite README Handoff.
