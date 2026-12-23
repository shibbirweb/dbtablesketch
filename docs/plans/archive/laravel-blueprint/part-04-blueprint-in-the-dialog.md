# Part 4: Blueprint in the dialog

## Goal

File > Export > Laravel Blueprint downloads `draft.yaml` in the editor. The last part: it marks the pull request ready.

## Read first

1. This plan's README and part 3's Handoff.
2. EX-04 in `docs/plans/acceptance/03-import-export.md` (`grep -n`).
3. The files the Code section names.

## Known facts

- The dialog has the format already (`export-formats.ts`, id `laravelBlueprint`, file `draft.yaml`) with its texts, and says that it cannot be downloaded yet; the preview shares them and does not change.
- `coreWrittenFormats` in `features/import-export/editor-written-formats.ts` lists the formats the core writes (`laravelMigrations: "laravel"`).
- `archive/laravel-migrations/part-06-laravel-in-the-dialog.md` is the same work; `export-laravel.spec.ts` its test.
- The website's `product-facts.ts` lists the export formats, checked against the app's.

## Code

Files: `editor-written-formats.ts`, `editor-export-source.test.ts`; new `apps/web/tests/e2e/export-blueprint.spec.ts`; `website/lib/landing/product-facts.ts` and its test; `CHANGELOG.md`; this README.

1. `laravelBlueprint: "laravel_blueprint"` in `coreWrittenFormats`. The file's name is `draft.yaml` whatever the diagram's.
2. On a SQL Server diagram the dialog says what it says for Laravel migrations (D2).
3. **Vitest:** `EX-04.1` the source writes the format and names the file.
4. **End to end, CI only**, `export-blueprint.spec.ts` with `export-laravel.spec.ts` as the pattern: `EX-04.1` the online shop downloads `draft.yaml` with a known model; `EX-04.6` one group downloads only its models.
5. **Website:** Laravel Blueprint in the export formats with a short detail; the tests that count them follow. Nothing in `docs/wiki/`.
6. **CHANGELOG**, Added, one line for users.

## Steps

1. `git pull` on `feat/laravel-blueprint`; `bun install` if `bun.lock` changed.
2. Follow the Code section, TypeScript first, then Rust.
3. Run the local checks the README names, then `cargo clean` when Rust changed.
4. Tick this part, rewrite Handoff, commit, push, wait for CI on the head commit and fix what this part broke.
5. Write the pull request description (test plan as plain bullets, the criteria now tested) and run `gh pr ready`.

## Done when

- The end-to-end tests pass in CI and the pull request is ready.
- Every check on the head commit passes.

## Review before ending

- No em-dash characters; the design preview is as it was.
- Tick this part in README Status and rewrite README Handoff.
