# Part 3: Import from GitHub

## Goal

A schema is imported from a GitHub address, and the pull request is ready (IM-16).

## Read first

1. This plan's README and part 2's Handoff.
2. IM-16 in `docs/plans/acceptance/03-import-export.md` (`grep -n`).
3. The files the Code section names.

## Known facts

- `raw.githubusercontent.com/<owner>/<repository>/<branch or HEAD>/<path>` answers without signing in, and lets a browser of any site read it (check the header once with `curl -I`, and whether it sends a length the page may read).
- The server sends no content security policy that would stop the request (searched 2026-12-24).
- A branch name may hold slashes, so `/blob/<branch>/<path>` does not say where the path starts.
- The import limit is 10 MB (IM-06.2). The offline tests list the hosts the page asks.
- Parts 1 and 2 left the places to plug in: a new `ImportSourceKind`, the fetched file as an `ImportInput` with its own name, a one-line address field whose Enter goes on through the dialog's form, and the help below whichever source is chosen. The dialog has one `role="status"` region (older tests count on it).
- The fetch runs while Next is pressed, so it takes part in what `ImportFlow` already does with late answers: a newer address, another source or closing drops it.
- Three facts of GitHub are only known by asking it once by hand, from this laptop with `curl` and never from a test: the CORS header, the length header, and what a missing file and a private repository answer. Ask for a public file of a well-known project and send nothing about this project or its owner.

## Code

Files: `apps/web/src/lib/features/import-export/github-address.ts` and `github-schema-files.ts` (new), `import-source-step.svelte`, `import-review-step.svelte`, `import-flow.svelte.ts`, `editor-messages.ts`, the website's facts and landing texts, `CHANGELOG.md`.

1. **The address** (IM-16.1): a repository with or without `/tree/<branch>`, a file by `/blob/`, a raw address; `www.`, `http`, a trailing slash, `.git`, a query and a hash are forgiven. Anything else: "Enter a GitHub repository or file address", and nothing is fetched. Only `raw.githubusercontent.com` is ever asked, whatever the text holds; owner, repository and path are encoded into the address. A branch with slashes: try the readings of the address one after another, the shortest branch first.
2. **Finding the schema** (IM-16.2): the four paths on the branch or `HEAD`, asked at once; one found is read, several are listed to pick from, none gives the message naming all four.
3. **Fetching** (IM-16.3, IM-16.4): without cookies, stopped when the dialog closes or the address changes, refused by the length the response says and otherwise once more than the limit has come, with a time limit. The bytes go the way of an uploaded file, with the file's name for detection.
4. **What can go wrong** (IM-16.5), each in its own words and staying on Source: not there (a private repository answers the same, say so), refused or too many requests, no network, too large, too slow.
5. **Review** names the repository, the branch and the path (IM-16.4). Back keeps the address and the picked file (IM-14.5).
6. **Tests**: Vitest for addresses and for finding and fetching with a made fetch; `import-github.spec.ts` on both pages and on the server build with GitHub's addresses answered by the test, and the list of hosts the page asked; no request to GitHub from CI. IM-14.1 with all three sources; the step in `axe-every-screen.spec.ts`.
7. **Website**: importing from GitHub among the import facts, its texts and tests; nothing in `docs/wiki/`. **CHANGELOG**: the steps, the help and GitHub, in words for users.

## Steps

1. `git pull` on `feat/import-dialog-steps`; `bun install` if `bun.lock` changed.
2. Follow the Code section.
3. Run the local checks the README names, then `cargo clean` when Rust changed.
4. Tick this part, rewrite Handoff, commit, push, wait for CI on the head commit and fix what this part broke.
5. Write the pull request description (test plan as plain bullets, the criteria now tested) and run `gh pr ready`.

## Done when

- The criteria of IM-16 and IM-14.1 have tests on both pages, and IM-16.3 on the server build.
- The page asks no host but its own and `raw.githubusercontent.com`.
- Every check on the head commit passes.

## Review before ending

- No em-dash characters; `gh pr ready` ran after the checks passed.
- Tick this part in README Status and rewrite README Handoff.
