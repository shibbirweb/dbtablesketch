# Part 3: The full editor without an account

## Goal

On `/draw` the editor does everything the static build does, and links and tools pages open there for a signed-out visitor (PG-01.2, PG-01.3, PG-04.4, PG-06).

## Read first

1. This plan's README and part 2's Handoff.
2. PG-01.2, PG-01.3, PG-04.4 and PG-06 in `docs/plans/acceptance/02-diagrams-and-storage.md` (`grep -n`).
3. The files the Code section names.

## Known facts

- The static build's steps are in `apps/web/tests/e2e/` and its helpers take a page and a base path; the server's fixture starts the real binary.
- The playground keeps its diagrams in a database of its own (`playgroundDatabaseName`, D5) and its addresses come from `createPlaygroundPlace()`. The helpers in `tests/e2e/` that read IndexedDB name `browserDatabaseName` and most open `${basePath}/`: give them the place as a parameter with today's values as the default, so that the static build's specs do not change.
- `/tools` opens its diagram in the root layout's place, the server's (`app-text-to-diagram.svelte`, `kept-tool-text.ts`, `handed-over-text.ts`); a page outside `/draw` reaches the playground's storage with `createBrowserAppStorage(playgroundDatabaseName)`.
- `PlaygroundClient` tells whether the playground is open; a failed request counts as closed.
- A link opened signed out on a server's `/` goes to `/login` with its hash today, and Create diagram on a tools page keeps the text in `sessionStorage` and signs in first (D3 of `archive/links-and-tools/`).

## Code

Files: `apps/web/src/routes/draw/`, `routes/login/`, `features/diagram-links/`, `features/tools/`, `crates/dbtablesketch-server/src/routes.rs`, `apps/web/tests/server/`.

1. **The steps** of PG-01.2 and PG-01.3 as shared functions, run on the static build and on `/draw`: a table and a column, a relationship, undo, SQL in and out, the first-visit question, Save and each place of Save as, autosave, the recovery draft. What differs is fixed, not worked around.
2. **Links** (PG-04.4): signed out on a server's `/`, a link opens on `/draw` with its hash, while the playground is open; closed, it signs in first as today. `/draw#...` opens in the playground for everyone. The server never sees the hash, so the page after the redirect decides.
3. **Tools pages**: signed out, Create diagram makes the diagram in the playground while it is open; the words about signing in show only when it is closed.
4. **Imports** (PG-06): paste, upload and GitHub on `/draw` signed out.
5. **Tests** on the server build for each; the tools and link specs of the server build change with it.

## Steps

1. `git pull` on `feat/playground`; `bun install` if `bun.lock` changed.
2. Follow the Code section.
3. Run the local checks the README names, then `cargo clean` when Rust changed.
4. Tick this part, rewrite Handoff, commit, push, wait for CI on the head commit and fix what this part broke.

## Done when

- PG-01.2, PG-01.3, PG-04.4 and PG-06 have tests on the server build.
- Every check on the head commit passes.

## Review before ending

- No em-dash characters.
- No test of the static build was made weaker.
- Tick this part in README Status and rewrite README Handoff.
