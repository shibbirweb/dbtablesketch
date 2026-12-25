# Part 3: Typing in large code

## Goal

A person who opens large code and types feels nothing.

## Read first

1. This plan's README and part 2's Handoff.
2. CM-03.6 in `docs/plans/acceptance/04-code-mode.md` (`grep -n`).
3. `apps/web/tests/performance/code-typing-speed.spec.ts` and `docs-speed.spec.ts` (how it keeps long frames).
4. The files the Code section names.

## Known facts

- In every run the first round has 4 or 5 tasks of 120 to 290 ms and the second none; the test judges the second.
- Two guesses at the cause of a slow step of the docs were wrong before the long frame's data named it (#1049): measure first, change after.

## Code

Files: `apps/web/tests/performance/code-typing-speed.spec.ts`, then `features/code-mode/` where the data points.

1. **Name it**: record long animation frames with their scripts, the function's name and place, and forced layout, in both rounds; print them; push; read them. Change nothing else before that.
2. **Fix what they name.** Possible causes to check against the data, not to assume: the first full parse for colors and folds, the comment folding's look at the tree, autocompletion's first reading of names, placing the errors, the undo history of a large text.
3. **The test judges the first round**, and keeps a second try only for a slow machine with both rounds printed.

## Steps

1. `git pull` on `feat/before-the-beta`; `bun install` if `bun.lock` changed.
2. Follow the Code section.
3. Run the local checks the README names, then `cargo clean` when Rust changed.
4. Tick this part, rewrite Handoff, commit, push, wait for CI on the head commit and fix what this part broke.

## Done when

- CM-03.6 passes on the first round in three runs in a row.
- Every check on the head commit passes.

## Review before ending

- No em-dash characters.
- Coloring, folding and completion still work at the end of a large text.
- Tick this part in README Status and rewrite README Handoff.
