# Part 7: The whole

## Goal

The docs read as one, and the site shows them.

## Read first

1. This plan's README and part 6's Handoff.
2. Part 1's list of features in Handoff.
3. The files the Code section names.

## Known facts

- `/llms.txt` lists every page with its description; `site.spec.ts` checks the sidebar, links and search.

## Code

Files: `docs/wiki/reference/file-format.md`, every page, `docs/plans/07-site.md`, `CHANGELOG.md`.

1. **The file format** page.
2. **Read every page once** beside the list: no feature without a page, no page that says more than the app does, one name for one thing.
3. **Merge develop** and add what landed meanwhile (snapshot links, AdonisJS).
4. **`07-site.md`**: the table of pages and the rule as they are now; one line in CHANGELOG; the description of the pull request.

## Steps

1. `git pull` on `docs/user-docs`; `bun install` if `bun.lock` changed.
2. Follow the Code section.
3. Run the local checks the README names, then `cargo clean` when Rust changed.
4. Tick this part, rewrite Handoff, commit, push, wait for CI on the head commit and fix what this part broke.
5. Write the pull request description (test plan as plain bullets, the criteria now tested) and run `gh pr ready`.

## Done when

- Every check on the head commit passes, the site's link check and axe too.
- `bun test website scripts/ci` and `bun run check` pass.
- Every check on the head commit passes.

## Review before ending

- No em-dash characters.
- Every name of a menu, button and field was looked up in `i18n/`, not remembered.
- `gh pr ready` ran after the checks passed.
- Tick this part in README Status and rewrite README Handoff.
