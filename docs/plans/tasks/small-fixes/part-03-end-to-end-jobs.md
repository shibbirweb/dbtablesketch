# Part 3: The end-to-end jobs

## Goal

SE-10.1 and PG-11.2 pass on slow runners too, and the slowest end-to-end job takes about 4 minutes. The last part: it marks the pull request ready.

## Read first

1. This plan's README and part 2's Handoff.
2. AGENTS.md, Small e2e files and Keep the laptop responsive (`grep -n "shard" AGENTS.md`).
3. The files the Code section names.

## Known facts

- `develop` at `f9f53804`: `SE-10.1 Arrange aligns and spreads the selected tables ... (real)` (`tests/e2e/canvas-behavior.spec.ts`, near line 469) ran into the 30 s limit twice, with no line named in the error. The first run on the next commit passed.
- The likely cause, to check first: `boxOf` in `canvas-behavior-pages.ts` waits for `boundingBox()` of a card without a limit of its own. The real canvas draws only tables near the view, so a table that Align tops or Equal gaps across moves out of it is never there, and the poll around it never gets to look again.
- PG-11.2 (`tests/e2e/saving-save-as.spec.ts:77`) failed twice in a row on `90a62d50`: after the second Save it presses Ctrl/Cmd+Shift+S without waiting for the dialog to close, as it does after the first, so the key can come while the dialog still closes and nothing opens.
- Jobs on `052ff683`: app 7.8, 7.4 and 6.7 minutes, parity 5.9 and 7; about 1.5 of each is setting up.
- The `passed` gate and `scripts/ci/workflow-gates.ts` read the jobs' names; the acceptance job downloads one report per shard; the ruleset requires each shard by name, which the adviser changes with `sync-required-checks.ts`.

## Code

Files: `apps/web/tests/e2e/canvas-behavior-pages.ts`, `canvas-behavior.spec.ts`, `saving-save-as.spec.ts`; `.github/workflows/ci.yml` (the `e2e` matrix and the comments above it, the acceptance job when it names shards); tests of `scripts/ci/` that list the jobs; `AGENTS.md`; this README.

1. Prove the cause from the code: the positions of `users`, `products` and `reviews` in the sample, where each goes after Align tops and Equal gaps across, and the view and the margin the canvas draws around it (`features/canvas/`). Write in Handoff what you found. If it is another cause, fix that one instead.
2. The fix: the test reads the tables where they are always drawn (zoom out to fit first, on both canvases, if that changes nothing the test is about), and `boxOf` gives up after 5 seconds with the table's name in its error, so that the next such fault names itself. Look for the same pattern in the tests beside it (`tops()`, `lefts()`): fix those that move tables on the real canvas.
3. PG-11.2: `await expect(dialog).toBeHidden()` after the second Save, before the shortcut. Look for the same step in the other tests of the file.
4. Shards: `app` 5, `parity` 3. Read the times of the new jobs from CI. When one is far over the others, say which test files fill it; do not move tests between files.
5. `AGENTS.md`: the number of shards where it says five, and three and two.
6. No CHANGELOG line.

## Steps

1. `git pull` on `fix/small-fixes`; `bun install` if `bun.lock` changed.
2. Follow the Code section.
3. Run the local checks the README names, then `cargo clean` when Rust changed.
4. Tick this part, rewrite Handoff, commit, push, wait for CI on the head commit and fix what this part broke.
5. Write the pull request description (test plan as plain bullets, and that the required checks change with the new shard names) and run `gh pr ready`.

## Done when

- SE-10.1 and PG-11.2 pass in three runs of their shards on the head commit (`gh run rerun --job <id>`).
- No end-to-end job takes longer than about 5 minutes, or Handoff says why.
- Every check on the head commit passes (performance and CodeQL too) and the pull request is ready.

## Review before ending

- No em-dash characters; only the fixtures this part names changed.
- Tick this part in README Status and rewrite README Handoff.
