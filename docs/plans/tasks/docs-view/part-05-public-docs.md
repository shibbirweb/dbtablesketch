# Part 5: Public docs

## Goal

A diagram's docs follow who may see the diagram, and its saves.

## Read first

1. This plan's README and part 4's Handoff.
2. DC-06 in `docs/plans/acceptance/03-import-export.md` (`grep -n`), SH-01.5, SH-03.1 and SH-03.6 in `docs/plans/acceptance/05-sharing-teams.md`, the Handoff of `docs/plans/archive/sharing/README.md`.
3. The files the Code section names.

## Known facts

- `/s/` and `/embed/` open signed out for every address below them, with their headers (`crates/dbtablesketch-server/src/routes.rs`); `/d/` leads to `/login` with `next`.
- `SharedDiagramSession` reads a shared diagram, follows its saves and ends when it is not shared; the embed's local storage is in memory.
- The shared view, the embed and their session are as sharing left them (`docs/plans/archive/sharing/README.md`, Handoff); an embed keeps its storage in memory and asks for no session.
- The docs of an embed are framed by any site: nothing else of the app may be reached from them in the frame, so Back to diagram there leads to the canvas embed or is left out.
- Begin with the check runs of the branch's newest commit (the handover after `82fcd826`; its push cancels the run of the one before): part 4's 14 end-to-end tests run there for the first time, and nobody has seen the feature in a browser yet.

## Code

Files: `routes/s/[shareId]/docs/`, `routes/embed/[shareId]/docs/`, `features/docs/`, `features/sharing/` (`shared-view.svelte`, `embed-dialog.svelte`, `embed-snippet.ts`), `crates/dbtablesketch-server/tests/`.

1. **The owner's docs on a server** (DC-01.4, DC-06.2): the saved document, a save shown without a reload, `/login` and back to the same page with its hash.
2. **Shared docs** (DC-06.1): Docs in the shared view, Back to it, links in the shared form.
3. **The embed** (DC-06.3, DC-06.4, SH-03.1): Canvas or Docs in the dialog, with the preview and the snippet following.
4. **Tests**: `docs-public.spec.ts` on the server build signed out, with two users and from another origin; Rust for the headers of the new addresses.

## Steps

1. `git pull` on `feat/docs-view`; `bun install` if `bun.lock` changed.
2. Follow the Code section.
3. Run the local checks the README names, then `cargo clean` when Rust changed.
4. Tick this part, rewrite Handoff, commit, push, wait for CI on the head commit and fix what this part broke.

## Done when

- DC-06.1 to DC-06.4, DC-01.4 and SH-03.1 have their tests.
- Every check on the head commit passes.

## Review before ending

- No em-dash characters.
- Nothing in the shared docs names the diagram's own address or its owner.
- Tick this part in README Status and rewrite README Handoff.
