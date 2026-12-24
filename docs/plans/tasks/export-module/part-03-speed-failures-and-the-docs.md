# Part 3: Speed, failures and the docs

## Goal

Exporting feels as before in every case, and the change is written down.

## Read first

1. This plan's README and part 2's Handoff.
2. D10 and D11 in `docs/plans/04-decisions.md`, `docs/plans/10-architecture.md` (`grep -n 'wasm'`), PG-10.2 and CR-04 in the acceptance files (`grep -rn 'CR-04\.'`).
3. The files the Code section names.

## Known facts

- The export dialog has no text preview: Download asks for one file, and its button is disabled until it is written (`isWriting` in `export-dialog.svelte`). The first download after the app opens now waits for the module when the idle prefetch has not finished, and always under Save-Data.
- `import-worker-restarts.ts` restarts a crashed import worker; an import on its way is lost with it, and an export could now be the cause.
- `export.wasm` is instantiated at the first export (D5), which that export waits for.
- The registry is `EXPORT_FORMATS`, `CORE_EXPORTERS` (our own file, DBML) and `FILE_EXPORTERS` (SQL, Markdown for AI, Laravel, Blueprint). SQL and Markdown cross to the import worker with the whole diagram as JSON: that is what can be slow at 2,000 tables.
- Speed tests are in `apps/web/tests/performance/`, one spec per subject (`import-dbml-speed.spec.ts` is the pattern), run by CI's `performance` job.

## Code

Files: `apps/web/src/lib/features/canvas-ui/export-dialog/`, `apps/web/src/lib/features/import-export/editor-export-source.ts`, `apps/web/src/lib/core/`, `apps/web/tests/performance/export-speed.spec.ts` (new), the plan documents, `performance-budgets.json`'s comment.

1. **Speed**: measure in CI the time from Download to the file, for SQL and Markdown on the 100 and the 2,000 table diagrams, before (the branch's base) and after; within 100 ms of before with the module loaded. When the first export misses that by what making the instance takes, make the instance when the export dialog opens. Opening the dialog asks for the module at once, also under Save-Data.
2. **While it loads** Download says that it is preparing the file, for a screen reader too; a fetch that fails says what to do, in the words `dbml.wasm`'s failure has, and pressing Download again works. Offline after the app has loaded every format still exports.
3. **A crash** while writing an export is told as today, the next export works, and an import on its way in the same worker is not lost without a word.
4. **Written down**: D11 with four modules and what each holds, CR-04.1's text where it names two builds, EX-11.4's where it names the registry `EXPORTERS`, `10-architecture.md`, `09-core-interface.md`, the README of the wasm crate. No CHANGELOG line: users see no change.
5. **End to end**: `core-wasm-export-loading.spec.ts` for the points above on the static build, one export of each format on the server build.

## Steps

1. `git pull` on `feat/export-module`; `bun install` if `bun.lock` changed.
2. Follow the Code section.
3. Run the local checks the README names, then `cargo clean` when Rust changed.
4. Tick this part, rewrite Handoff, commit, push, wait for CI on the head commit and fix what this part broke.
5. Write the pull request description (test plan as plain bullets, the criteria now tested) and run `gh pr ready`.

## Done when

- The measured times are in Handoff, before and after.
- The decision names four modules, and every budget is met.
- Every check on the head commit passes.

## Review before ending

- No em-dash characters; `gh pr ready` ran after the checks passed.
- Tick this part in README Status and rewrite README Handoff.
