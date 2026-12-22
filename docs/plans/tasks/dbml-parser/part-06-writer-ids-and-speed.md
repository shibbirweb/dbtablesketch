# Part 6: The writer, ids and speed

## Goal

The writer writes everything the model holds that DBML can say, a document written and read again is the same (CM-03.3), a re-parse keeps ids (CM-03.4), and the time for 2,000 tables is known. The last part: it marks the pull request ready.

## Read first

1. This plan's README and part 5's Handoff.
2. `docs/plans/acceptance/04-code-mode.md`, CM-03.3, CM-03.4 and CM-03.6 (`grep -n`).
3. The files the Code section names.

## Known facts

- The writer has a TypeScript twin (`ts-core/dbml/write-dbml.ts`), and the shared export fixtures hold DBML, so both change together.
- The spike read 2,000 tables into tokens and a tree in 19.62 ms in WebAssembly.

## Code

To be written just before this part starts.

## Steps

1. `git pull` on `feat/dbml-parser`; `bun install` if `bun.lock` changed.
2. Follow the Code section, tests beside the code they prove.
3. Run the local checks the README names, then `cargo clean`.
4. Tick this part, rewrite Handoff, commit, push, wait for CI on the head commit and fix what this part broke.
5. Write the pull request description (test plan as plain bullets, the criteria now tested) and run `gh pr ready`.

## Done when

- For every fixture, writing its document and reading the text gives the same document.
- Handoff names the measured time and size of the parser in WebAssembly.
- Every check on the head commit passes (see the rule on macOS) and the pull request is ready.

## Review before ending

- No em-dash characters, no `unwrap` or index a text could make fail.
- Tick this part in README Status and rewrite README Handoff.
