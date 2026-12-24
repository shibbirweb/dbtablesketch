# Part 1: Where a diagram lives

## Goal

What depends on where a diagram is kept asks for that place, so that the server build can have a list and an editor on browser storage.

## Read first

1. This plan's README.
2. D22 in `docs/plans/04-decisions.md` and the routes in `docs/plans/11-ui-architecture.md` (`grep -n '/draw'`).
3. The files the Code section names.

## Known facts

- `isServerMode` (`app-info.ts`) is a constant of the build. About 45 places read it (`grep -rn isServerMode apps/web/src`): `routes/+page.svelte`, `diagram-editor.svelte`, `create-diagram-commands.ts`, `editor-commands.ts`, `version-page.svelte`, the tools pages, About and the source link.
- They mean two things: which build this is (About, the source link, the server-only pages, signing in) and where diagrams are kept (saving, the first-visit question, autosave, versions, the list or the dashboard, addresses). Only the second changes on `/draw`.
- `routes/+layout.svelte` provides one `AppStorage` for the whole app: `createServerAppStorage()` or `createBrowserAppStorage()`; both keep recovery drafts, file links and preferences in this browser.
- The built static app has none of the server's code, since the constant lets the bundler drop it: this must stay so (the size checks, `wasm` and `js` jobs).

## Code

Files: `apps/web/src/lib/storage/` (`diagram-place.ts` new, `storage-context.ts`), `routes/+layout.svelte`, `routes/+page.svelte` (its two pages taken out into `features/diagrams/browser-diagram-list.svelte` and the dashboard's own), `diagram-editor.svelte`, `version-page.svelte`, the commands, the tools pages.

1. **`DiagramPlace`**: `{ kind: "browser" | "server", listPath, diagramPath(id), versionPath(id, versionId) }`, provided through context beside the storage. In the static build it is always the browser's, in the server build the server's for now.
2. **Every reader sorted**: what is about keeping diagrams asks the place, what is about the build stays with the constant. List each in the commit message or Handoff, so that the next part finds what it needs.
3. **The addresses** of the editor, a version's page, the list and Close come from the place, never written out (`resolve("/d/[id]")` in one file only).
4. **The start page** becomes two components, each loaded only where it is shown: the browser's list and the server's dashboard.
5. **Tests**: every existing test passes unchanged; Vitest for the place. No test is added end to end: nothing changes for users.

## Steps

1. `git pull` on `feat/playground`; `bun install` if `bun.lock` changed.
2. Follow the Code section.
3. Run the local checks the README names, then `cargo clean` when Rust changed.
4. Tick this part, rewrite Handoff, commit, push, wait for CI on the head commit and fix what this part broke.

## Done when

- `grep` finds `isServerMode` only where the build itself is meant, each with its reason in Handoff.
- No size grows by more than 1,000 bytes.
- Every check on the head commit passes.

## Review before ending

- No em-dash characters.
- No behavior changed on either build.
- Tick this part in README Status and rewrite README Handoff.
