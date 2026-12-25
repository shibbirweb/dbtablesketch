# Part 1: The start and the frame

## Goal

A new person makes a first diagram from the page and finds everything else from it.

## Read first

1. This plan's README.
2. `docs/wiki/index.md`, `getting-started.md` and Docs content in `docs/plans/07-site.md`.
3. The files the Code section names.

## Known facts

- `getting-started.md` holds the Install with AI prompt, which a test compares with the Download page (WS-05.2, WS-07.7): keep its source and its commands.

## Code

Files: `docs/wiki/index.md`, `getting-started.md`, every `meta.json`.

1. **Introduction**: what it is, this site or one's own server and what differs, free with no limits, where data stays.
2. **Getting started** written again: a first diagram in the browser by hand and from SQL, saving it, then a server in five minutes.
3. **The sidebar's sections**: Getting started, Using the editor, Sharing, Self-hosting, Reference; a folder comes with its first page.
4. **A list in Handoff** of every feature in the changelog and the page it goes to, so that nothing is missed.

## Steps

1. `git pull` on `docs/user-docs`; `bun install` if `bun.lock` changed.
2. Follow the Code section.
3. Run the local checks the README names, then `cargo clean` when Rust changed.
4. Tick this part, rewrite Handoff, commit, push, wait for CI on the head commit and fix what this part broke.

## Done when

- Nothing on the two pages is untrue on `develop`.
- `bun test website scripts/ci` and `bun run check` pass.
- Every check on the head commit passes.

## Review before ending

- No em-dash characters.
- Every name of a menu, button and field was looked up in `i18n/`, not remembered.
- Tick this part in README Status and rewrite README Handoff.
