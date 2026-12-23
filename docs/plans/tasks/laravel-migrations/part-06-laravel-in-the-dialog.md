# Part 6: Laravel in the dialog

## Goal

Choosing Laravel migrations in the export dialog downloads the zip. The last part: it marks the pull request ready.

## Read first

1. This plan's README and part 5's Handoff.
2. `docs/plans/acceptance/03-import-export.md`, EX-03.1 and EX-03.6 (`grep -n`).
3. The files the Code section names.

## Known facts

- `docs/plans/archive/markdown-for-ai/part-03-markdown-in-the-dialog.md` did the same for another format; its Handoff names the files.
- `coreTextFormats` in `features/import-export/editor-written-formats.ts` maps a registry format to the core's; the editor's export source and the website's facts test read it. The registry entry `laravelMigrations` (`-laravel-migrations.zip`), its texts and its note on foreign key checks are there; it has no options.
- The export needs `import.wasm`: it loads when the app is idle, or when the export asks for it.
- The landing page's features section names the export formats in a sentence; its end-to-end test (`website/tests/e2e/landing-page.spec.ts`) has a list of words that may not stand there yet: check that none is in this format's name.

## Code

Files: `apps/web/src/lib/features/import-export/editor-written-formats.ts`, `editor-export-source.test.ts`; new `apps/web/tests/e2e/export-laravel.spec.ts`; `website/lib/landing/product-facts.ts` and its test; `CHANGELOG.md`; this README.

1. `laravelMigrations: "laravel"` in `coreTextFormats`. When the name `coreTextFormats` or its comment no longer fits a zip, rename it, with every user.
2. `editor-export-source.test.ts`: `EX-03.1 a diagram writes Laravel migrations`: the source can write them, the file is `<diagram>-laravel-migrations.zip`, `application/zip`, and starts with a zip's first four bytes. Tests that use this format as one that is not written yet take `adonisMigrations`.
3. End to end, CI only, on the real editor, the steps of `export-markdown.spec.ts`:
   - `EX-03.1` the sample downloads as `online-shop-laravel-migrations.zip`; read it with `unzip -Z1` and `unzip -p` (in GitHub's image) and expect one `create_<table>_table.php` per table, in an order where `users` comes before `orders`, and `Schema::create('orders'` in its file;
   - `EX-03.6` with two tables selected that are both in view at the default size (`users` and `orders` were, in the other spec), the zip has their two files and no other table's.
4. The website: `{ id: "laravelMigrations", name: "Laravel migrations", detail: ... }` in `exportFormats`, one short line. `cd website && bun test lib/landing`.
5. CHANGELOG, `[Unreleased]`, Added: one line for users: File > Export has Laravel migrations, a zip with one migration per table for Laravel 13, with keys, indexes, foreign keys and checks, for MySQL, MariaDB, PostgreSQL and SQLite.
6. Look at the export dialog's texts for this format once (`editor-messages.ts`): they have to be true for what the core writes now.

## Steps

1. `git pull` on `feat/laravel-migrations`; `bun install` if `bun.lock` changed.
2. Follow the Code section, TypeScript first, then Rust to the same bytes.
3. Run the local checks the README names, then `cargo clean` when Rust changed.
4. Tick this part, rewrite Handoff, commit, push, wait for CI on the head commit and fix what this part broke.
5. Write the pull request description (test plan as plain bullets, the criteria now tested) and run `gh pr ready`.

## Done when

- The end-to-end tests of EX-03.1 and EX-03.6 pass in CI.
- Every check on the head commit passes (performance and CodeQL too) and the pull request is ready.

## Review before ending

- No em-dash characters; no existing fixture changed.
- Tick this part in README Status and rewrite README Handoff.
