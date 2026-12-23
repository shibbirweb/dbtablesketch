# Part 4: Rails in the dialog

## Goal

The import dialog reads a `schema.rb` on the real page and the preview. The last part: it marks the pull request ready.

## Read first

1. This plan's README and part 3's Handoff.
2. The files the Code section names.

## Known facts

- `import-dialog.svelte` (`canvas-ui/import-dialog/`) is on the design preview and the real page. It has a list `formats` of two, a `chooseFormat` that names them again, `accept=".sql,.json"`, and shows the dialect only for SQL.
- `ImportFlow.chooseFormat` keeps the dialect only for `sql`; `chooseDialect` reads the same input again in the format it has.
- The words are in `importDialog` of `i18n/editor-messages.ts`; the first load has about 3,000 bytes left, and that file is not in it.
- A file dropped on the open editor goes to the dialog (IM-01.2). File > Open and the start page take `.sql` and `.json` only.
- The website's facts have "Rails schema.rb" since part 3; the sentences in `features-section.tsx` and `how-it-works-section.tsx` still name only SQL and JSON.
- A detected `schema.rb` shows an empty format in the dialog today, since its list has no `rails`.
- Mastodon's file is `packages/core-protocol/fixtures/rails-import/mastodon/schema.rb`; the dialog's count for it is 123 tables, 1,079 columns, 166 relationships and 233 indexes (230 and the three composite keys).
- `import-dialog.spec.ts` runs the same steps on both pages; `readPastedSql` and `readUploadedFile` are in `import-dialog-pages.ts`.

## Code

Files: `import-dialog.svelte`, `import-flow.svelte.ts` with its test, `editor-messages.ts`; new `apps/web/tests/e2e/import-rails.spec.ts` with its steps in `import-dialog-pages.ts`; the website's landing texts and tests that name the formats; `CHANGELOG.md`; this README.

1. **The format:** Rails in the list as `Rails schema.rb`, `chooseFormat` checked against the list instead of naming each format, `.rb` in `accept`.
2. **The dialect:** the choice shows for Rails as well, labelled `Database`; for SQL its label stays `SQL dialect`. The formats that have a dialect are one list that the dialog and `ImportFlow` share. Choosing another reads the file again with that database's types. SQL Server is not offered for Rails (IM-10 leaves it out).
3. **The words:** the description, the paste label and the two details name the third source in plain words, short enough for the same lines on a phone. Tests that find the field by its label change with it. The placeholder stays.
4. **Dropping** `schema.rb` on the open editor opens the dialog with it read. File > Open and the start page stay as they are (D22).
5. **End to end**, `import-rails.spec.ts`, both pages, titles by criterion: IM-10.7 a pasted `schema.rb` shows Rails and PostgreSQL, and another database changes the log or the types; IM-10.6 the skipped lines show with their line numbers; IM-10.7 a `do` without its `end` shows the line and column, and Import stays disabled; IM-10.1 the uploaded Mastodon file shows its counts and imports, one Undo removes it (real page only, since the preview is small); a dropped file is read. No pixel comparison: the dialog is one component on both pages.
6. **Website:** the landing page's import texts and lists name Rails; its tests and the page description where they list formats. `docs/wiki/` stays as it is.
7. **CHANGELOG**, under Added, for users: a Rails application's `schema.rb` imports, with what it reads.

## Steps

1. `git pull` on `feat/rails-import`; `bun install` if `bun.lock` changed.
2. Follow the Code section, TypeScript first, then Rust.
3. Run the local checks the README names, then `cargo clean` when Rust changed.
4. Tick this part, rewrite Handoff, commit, push, wait for CI on the head commit and fix what this part broke.
5. Write the pull request description (test plan as plain bullets, the criteria now tested) and run `gh pr ready`.

## Done when

- The end-to-end tests pass in CI and the pull request is ready.
- Every check on the head commit passes.

## Review before ending

- No em-dash characters; SQL and our own files import as before.
- Tick this part in README Status and rewrite README Handoff.
