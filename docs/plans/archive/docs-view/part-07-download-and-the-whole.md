# Part 7: Download and the whole

## Goal

The PDF is downloaded from both places, loads only then, and the task is ready to merge.

## Read first

1. This plan's README and part 6's Handoff.
2. EX-09, EX-01 and EX-11 and DC-05.4, DC-05.5 in `docs/plans/acceptance/03-import-export.md` (`grep -n`).
3. The files the Code section names.

## Known facts

- The export dialog lists the core's formats (`canvas-ui/export-dialog/`), with a scope and options; this one is written by the page.
- This is the last part, so it waits: every check on the head commit has passed before `gh pr ready`, flakes re-run once.
- The OFL asks for its text and the fonts' copyright lines beside the font files: look at how the app's other notices are shipped and see that the static build and the server image have them.
- The server image had about 1,500,000 bytes of room before the docs; 456 kB of fonts fit without a raise, so say the measured size.
- The PDF's chunk and worker count in all JavaScript: raise that budget by its rule, and give the PDF's own chunk no word in the first load.
- Code mode (#1005) is about to be merged first: it changes `diagram-editor.svelte`, `editor-top-bar.svelte`, `en.ts`, the canvas's table menu, `copy-text.ts` (the same file on both branches) and `performance-budgets.json`. When it is on `develop` before this task is ready, merge `develop` in, keep both sides and let the docs read the open diagram with its text in step.
- Begin with the check runs of the branch's newest commit (the handover after `a384b60a`; its push cancels the run of the one before).

## Code

Files: `canvas-ui/export-dialog/`, `features/docs/`, `features/import-export/`, `features/design-preview/`, `performance-budgets.json`, `CHANGELOG.md`.

1. **The export dialog** (EX-09.1 to EX-09.3): under the docs formats, no options, the scope, the file's name.
2. **Download PDF** in the docs' header (DC-05.1), not in the shared ones unless it costs nothing more.
3. **The chunk** (DC-05.4) and the `pdf` budget with 500 tables (DC-05.5).
4. **The whole**: one test on both builds from the editor to the docs, a link, the search, the PDF and back.
5. **CHANGELOG**, the description of the pull request.

## Steps

1. `git pull` on `feat/docs-view`; `bun install` if `bun.lock` changed.
2. Follow the Code section.
3. Run the local checks the README names, then `cargo clean` when Rust changed.
4. Tick this part, rewrite Handoff, commit, push, wait for CI on the head commit and fix what this part broke.
5. Write the pull request description (test plan as plain bullets, the criteria now tested) and run `gh pr ready`.

## Done when

- EX-09.1, EX-09.3, DC-05.4 and DC-05.5 have their tests, and every criterion of the README is tested.
- Every check on the head commit passes.

## Review before ending

- No em-dash characters.
- No request for the PDF's chunk before a PDF is asked for.
- `gh pr ready` ran after the checks passed.
- Tick this part in README Status and rewrite README Handoff.
