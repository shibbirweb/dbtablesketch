# Part 1: The text in the file

## Goal

A diagram file can hold the person's own DBML text, and every older file still opens.

## Read first

1. This plan's README.
2. CM-03.7 in `docs/plans/acceptance/04-code-mode.md` (`grep -n`), File format and the note on version 7 in `docs/plans/06-data-model.md`, D15 in `docs/plans/04-decisions.md`.
3. The files the Code section names.

## Known facts

- The format is strict and versioned: the JSON schema, the upgrade steps and the fixtures of version 6 show how the last one was added (`file_format/`, `git log -S'format_version' -- crates/dbtablesketch-core/src/file_format`).
- A file from a newer version opens read-only (CR-06.3), so an app of 0.1.0-beta.1 shows version 7 files that way; the CHANGELOG has to say so.
- The server stores the document as it is sent and reads parts of it; tagged versions keep the version they were stored with.
- Compare (VH-05), the schema checks and the exports ignore the text, as they ignore the layout. `diagram.describe` and the list read a file without the core in places: grep for `format_version` in `apps/web/src`.

## Code

Files: `crates/dbtablesketch-core/src/file_format/`, `model/`, the TypeScript twins, the JSON schema in `packages/core-protocol/`, its fixtures, the server's tests that hold a document, `docs/plans/06-data-model.md`, `CHANGELOG.md`.

1. **`dbml_text`**: string or null, between `layout` and `meta`; the upgrade step from 6 writes null. Move the note of `06-data-model.md` into its table.
2. **Kept by the core** through open, edit, serialize, undo and redo, and by `diagram.new` as null. Nothing changes it yet but opening a file that has one.
3. **Left out** of compare, the schema checks, the clipboard, Markdown for AI and every other export; Make a copy and Save as keep it.
4. **A size**: the text counts in the document's bytes, so the server's limit (`diagram_too_large`) covers it; no limit of its own.
5. **Tests**: both cores on a version 6 file, a version 7 file with a text full of comments, tabs, CRLF line ends and emoji given back byte for byte, a newer version, an invalid value; the server stores and returns one.

## Steps

1. `git pull` on `feat/code-mode`; `bun install` if `bun.lock` changed.
2. Follow the Code section.
3. Run the local checks the README names, then `cargo clean` when Rust changed.
4. Tick this part, rewrite Handoff, commit, push, wait for CI on the head commit and fix what this part broke.

## Done when

- Old files open, and a text in a file comes back byte for byte from both cores and from the server.
- Every check on the head commit passes.

## Review before ending

- No em-dash characters.
- No fixture was changed to version 7 that a test needs at 6.
- Tick this part in README Status and rewrite README Handoff.
