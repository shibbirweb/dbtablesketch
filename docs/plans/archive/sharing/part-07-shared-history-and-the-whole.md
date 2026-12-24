# Part 7: Shared history and the whole

## Goal

Visitors see the versions' names and dates, the static build shows nothing of sharing, and the task is ready to merge.

## Read first

1. This plan's README and part 6's Handoff.
2. VH-06 in `docs/plans/acceptance/02-diagrams-and-storage.md` (`grep -n`), SH-01.9 in `docs/plans/acceptance/05-sharing-teams.md` (`grep -n`), DM-09.4 in `docs/plans/acceptance/02-diagrams-and-storage.md` (`grep -n`).
3. The files the Code section names.

## Known facts

- The History panel and compare mode exist (`features/version-history/`, `compare/`), with the owner's actions in them.
- The first load is 164,598 bytes in CI since part 6, and its budget is still 210,000, which would not notice the schema validator coming back.
- A tab that had the diagram open before it was made public in another one learns it only at a reload, so its saves send no image: the image of a README then stays old.
- Code mode (#1005) changes `performance-budgets.json`, `app-prefetch.ts`, `diagram-editor.svelte` and the CHANGELOG too; it merges after this task.

## Code

Files: `apps/web/src/routes/s/[shareId]/versions/[versionId]/` (new), `features/sharing/`, `features/version-history/`, `CHANGELOG.md`.

1. **History** in the shared view and a version's page with Compare with current, without Restore, notes or authors; none in the embed.
2. **The static build**: no Share, no badge, not found pages at `/s/` and `/embed/`.
3. **The whole**: one test that makes a diagram public, opens it signed out and embedded, saves, compares the image, makes a new link and goes private, and looks at every old address.
4. **CHANGELOG**, and the description of the pull request.
5. **The first load's budget** goes down by its own rule, the size on CI plus about 10%, rounded up to the next 10 kB (190,000 for 164,598), with the numbers in the comment of `performance-budgets.json`.
6. **A tab that does not know** (SH-04.2): the answer of a save (`PUT /api/diagrams/{diagram_id}`) says the diagram's `visibility` and `share_id`, and the editor takes them in, so the badge, the menu and the image follow at the next save; a Rust test and a test with two tabs. The interface doc says it.

## Steps

1. `git pull` on `feat/sharing`; `bun install` if `bun.lock` changed.
2. Follow the Code section.
3. Run the local checks the README names, then `cargo clean` when Rust changed.
4. Tick this part, rewrite Handoff, commit, push, wait for CI on the head commit and fix what this part broke.
5. Write the pull request description (test plan as plain bullets, the criteria now tested) and run `gh pr ready`.

## Done when

- VH-06.1, VH-06.3, DM-09.4 and SH-01.9 but for the snapshot link have their tests, and every criterion of the README is tested.
- Every check on the head commit passes.

## Review before ending

- No em-dash characters.
- The bytes of the static build's first load did not grow.
- `gh pr ready` ran after the checks passed.
- Tick this part in README Status and rewrite README Handoff.
