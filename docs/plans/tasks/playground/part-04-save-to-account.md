# Part 4: Save to account

## Goal

A playground diagram is moved into an account from the top bar or the File menu, also through signing in or up (PG-03).

## Read first

1. This plan's README and part 3's Handoff.
2. PG-03 in `docs/plans/acceptance/02-diagrams-and-storage.md`, SV-04.1, SV-05.6 and SV-06.1 in `07-platform.md` (`grep -n`).
3. The files the Code section names.

## Known facts

- `ServerStorage.create` posts a diagram, and `createServerDiagramFromFile` tries a new id after `diagram_exists`.
- `/login?next=` takes a path on this server only, and `/sign-up` is linked from it while sign-up is open.
- The document sent is the editor's own (`controller.readOpenDocument`), with its unsaved changes.

## Code

Files: `features/diagrams/save-to-account.ts` (new), `diagram-editor.svelte`, `create-diagram-commands.ts`, the shell's top bar, `routes/login/`, `routes/sign-up/`, the design preview, `i18n/editor-messages.ts`.

1. **The button and the menu entry** on `/draw/d/<id>` only; signed out they go to `/login?next=/draw/d/<id>?move=1`, and `/sign-up` keeps `next`.
2. **Unsaved changes survive** the way to `/login`: they are in the recovery draft before the page is left, and the diagram opened again with `move=1` is moved from them.
3. **The move**: post under its own id, then under a new one when it exists; only after the server has answered is the browser's copy removed, with its draft and file link; then `/d/<id>` with "Saved to your account". `move=1` leaves the address once read, so a reload moves nothing twice.
4. **A failure** (PG-03.3) keeps everything and says why; a diagram over the server's limit says its size.
5. **The design preview** shows the button and the sign-in step (D3).
6. **Tests**: Vitest for the order of the steps and each failure; `playground-save-to-account.spec.ts` signing in and signing up, the bytes compared (PG-03.2), a failing request, unsaved changes, a linked file.

## Steps

1. `git pull` on `feat/playground`; `bun install` if `bun.lock` changed.
2. Follow the Code section.
3. Run the local checks the README names, then `cargo clean` when Rust changed.
4. Tick this part, rewrite Handoff, commit, push, wait for CI on the head commit and fix what this part broke.

## Done when

- PG-03.1 to PG-03.4 have tests on the server build.
- Every check on the head commit passes.

## Review before ending

- No em-dash characters.
- Nothing is removed from the browser before the server has the diagram.
- Tick this part in README Status and rewrite README Handoff.
