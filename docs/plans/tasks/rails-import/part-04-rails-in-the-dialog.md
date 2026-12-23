# Part 4: Rails in the dialog

## Goal

The import dialog reads a `schema.rb` on the real page and the preview. The last part: it marks the pull request ready.

## Read first

1. This plan's README and part 3's Handoff.
2. The files the Code section names.

## Known facts

- `import-dialog.svelte` has the list of formats and shows the dialect only for SQL.
- The website's facts name the formats that can be imported, checked against the registry.

## Code

To be written just before this part starts.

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
