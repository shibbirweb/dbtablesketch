# Part 1: A margin for typing in large code

## Goal

The first typing in a text of 2,000 tables stays far enough from 50 ms that a slow runner does not fail it.

## Read first

1. This plan's README.
2. Issue #1079, CM-03.6 in `docs/plans/acceptance/04-code-mode.md` (`grep -n`).
3. The part 3 lines of the Handoff in `docs/plans/archive/before-the-beta/README.md`, with its D7 and D8.
4. The files the Code section names.

## Known facts

- `code-typing-speed.spec.ts` prints the tasks and long frames of both rounds. On `2669ce9b` attempt 1 of `performance` failed (68 and 56 ms, then 58 ms on the new page) and attempt 2 passed.
- In the passing run too, `Worker.onmessage` takes 35 to 38 ms without forced layout after `_long`, and the frame callback of `drawing-steps.ts`'s steps adds 7 to 48 ms.
- Not proven: the message is probably the answer to `viewport.set` for the place jumped to. `RenderCache.replace` compares every object as JSON, and the canvas's effect then runs `buildFlowElements` and `drawingOrder` for all of them in the same task.
- `gh run view --job` answers with the newest attempt's log for any attempt: read an older one with `gh api --allow-escape-sequences repos/shibbirweb/dbtablesketch/actions/jobs/<id>/logs`.

## Code

Files: `apps/web/tests/performance/code-typing-speed.spec.ts` to measure, then where the data points: `apps/web/src/lib/state/render-cache.svelte.ts`, `features/canvas/canvas-view.svelte`, `flow-elements.ts`, `drawing-steps.ts`.

1. **Name it** in CI's `performance` job: which message it is, and how long reading it, `replace`, building the elements and handing them to Svelte Flow take. Change nothing else before that.
2. **Make it smaller, or give each piece a task of its own** (`afterFrame` in `state/after-frame.ts`). A small diagram goes on being drawn at once (`mostTablesOfSmallView`).
3. **Take the extra measuring out again**; the long frames' line stays.

## Steps

1. `git pull` on `feat/identity-and-switching`; `bun install` if `bun.lock` changed.
2. Follow the Code section.
3. Run the local checks the README names, then `cargo clean` when Rust changed.
4. Tick this part, rewrite Handoff, commit, push, wait for CI on the head commit and fix what this part broke.

## Done when

- Three attempts of `performance` in a row pass CM-03.6 on their first try, with no task over 40 ms; the numbers are in Handoff.
- A pan, a zoom and opening a large diagram are no slower (PF-01, CV-16 in the same job).
- Every check on the head commit passes.

## Review before ending

- No em-dash characters.
- No limit was raised and no try was added.
- Tick this part in README Status and rewrite README Handoff.
