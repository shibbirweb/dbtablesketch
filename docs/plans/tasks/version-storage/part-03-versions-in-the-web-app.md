# Part 3: Versions in the web app

## Goal

The storage port tags, lists, loads and deletes versions, in the browser's storage and against the server (the storage half of VH-01.4, VH-01.5 in the browser). The last part: it marks the pull request ready.

## Read first

1. This plan's README and part 2's Handoff.
2. `docs/plans/09-core-interface.md`, Persistence.
3. The files the Code section names.

## Known facts

- `storage/browser-database.ts` opens the IndexedDB database and its stores by version; `browser-storage.ts` deletes a diagram's draft and file link with it.
- The first load is 206,828 of its 210,000 bytes: nothing may push it over.

## Code

To be written just before this part starts.

## Steps

1. `git pull` on `feat/version-storage`; `bun install` if `bun.lock` changed.
2. Follow the Code section.
3. Run the local checks the README names, then `cargo clean` when Rust changed.
4. Tick this part, rewrite Handoff, commit, push, wait for CI on the head commit and fix what this part broke.
5. Write the pull request description (test plan as plain bullets, the criteria now tested) and run `gh pr ready`.

## Done when

- Both adapters pass the same version tests.
- The pull request is ready.
- Every check on the head commit passes.

## Review before ending

- No em-dash characters; diagrams save, list and delete as before.
- Tick this part in README Status and rewrite README Handoff.
