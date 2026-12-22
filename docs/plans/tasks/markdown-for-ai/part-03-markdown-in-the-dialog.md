# Part 3: Markdown in the dialog

## Goal

Choosing Markdown for AI in the export dialog downloads the file. The last part: it marks the pull request ready.

## Read first

1. This plan's README and part 2's Handoff.
2. `docs/plans/acceptance/03-import-export.md`, EX-10.1 and EX-10.5.
3. The files the Code section names.

## Known facts

- `coreTextFormats` in `features/import-export/editor-written-formats.ts` maps a registry format to the core's; the editor's export source and the website's facts test read it. The registry entry `markdownForAi` (`-for-ai.md`) and its texts are there.
- `website/lib/landing/product-facts.ts` lists `exportFormats`; its test fails until it names every format the editor writes, with the dialog's name for it.
- The design preview keeps saying that the format comes with the editor: nothing changes in it.

## Code

Files: `apps/web/src/lib/features/import-export/editor-written-formats.ts` and `editor-export-source.test.ts`; new `apps/web/tests/e2e/export-markdown.spec.ts`; `website/lib/landing/product-facts.ts` and its test; `CHANGELOG.md`; this README.

1. `markdownForAi: "markdown_ai"` in `coreTextFormats`.
2. `editor-export-source.test.ts`: `EX-10.1 a diagram writes Markdown for AI`: the source can write it, the file is `<diagram>-for-ai.md`, `text/markdown`, and starts with the diagram's name. Tests that use this format as one that is not written yet take `laravelMigrations`.
3. End to end, CI only, with the steps of the DBML or JSON download in the existing export specs (`grep -rln "exportDialog\|Export" apps/web/tests/e2e`): `EX-10.1` the sample on the real editor downloads the file with that name, whose text has `## Tables`; `EX-10.5` with two tables selected and the scope Selection, the file has these two headings and no other. Specs that expect "not available yet" for this format change.
4. The website: `{ id: "markdownForAi", name: "Markdown for AI", detail: ... }` in `exportFormats`, one short line in plain words. `cd website && bun test lib/landing`; look for a count of formats in `website/tests/e2e/landing-page.spec.ts`.
5. CHANGELOG, `[Unreleased]`, Added: one line for users. Name no AI product.

## Steps

1. `git pull` on `feat/markdown-for-ai`; `bun install` if `bun.lock` changed.
2. Follow the Code section.
3. Run the local checks the README names, then `cargo clean` when Rust changed.
4. Tick this part, rewrite Handoff, commit, push, wait for CI on the head commit and fix what this part broke.
5. Write the pull request description (test plan as plain bullets, the criteria now tested) and run `gh pr ready`.

## Done when

- The end-to-end tests of EX-10.1 and EX-10.5 pass in CI.
- Every check on the head commit passes (performance and CodeQL too) and the pull request is ready.

## Review before ending

- No em-dash characters; no existing fixture changed.
- Tick this part in README Status and rewrite README Handoff.
