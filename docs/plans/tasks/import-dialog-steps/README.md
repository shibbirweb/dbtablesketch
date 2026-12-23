# import-dialog-steps The import dialog in three steps (#134)

The import dialog asks one thing at a time: where the schema comes from (pasted, a file or GitHub, with help on how to get it), how to read it, and what it will bring. It covers IM-14.1 to IM-14.6, IM-08.1 to IM-08.3 and IM-16.1 to IM-16.5 in `docs/plans/acceptance/03-import-export.md`.

The reading, the log, the clashes and applying are built (IM-01 to IM-04, IM-09 to IM-13); this task changes how the dialog leads through them, and adds a source.

The work is three parts. Run each one in its own new session so the context stays small.

## How to start a part

The advisor (the adviser session in the main folder) starts each part in a new session by itself, checks it from these files and moves on until the plan is done.

To start a part by hand, start a new session with one line:

```
Continue import-dialog-steps part N from docs/plans/tasks/import-dialog-steps/README.md.
```

The session then:

1. Reads this README (rules, formats, Status, Handoff).
2. Reads `part-NN-*.md` and only the files that part lists under "Read first".
3. Does the steps in order, writes results into the shared files, ticks the part in Status and rewrites Handoff.
4. Stops. It does not start the next part. Its last message starts with `Part N done: <one fact>` or `Part N blocked: <reason>`.

From split-plan-skill a part session needs only its runner checklist, `.claude/skills/split-plan-skill/references/running-a-part.md`.

This plan runs in delivery mode: every session also follows `.claude/skills/split-plan-skill/references/delivery-mode.md`, the section for its role.

## Base

| What | Value | Checked |
|---|---|---|
| Worktree | `worktrees/import-dialog-steps` | 2026-12-24 |
| Branch | `feat/import-dialog-steps` from `origin/develop` at `cbb72430`; each part pulls it first | 2026-12-24 |
| Commits | `<type>:[#134] summary` | 2026-12-24 |
| Pull request | #961 (draft; part 3 marks it ready) | 2026-12-24 |
| CI | every part | 2026-12-24 |
| Issues | #134 (IM-14), with #128 (IM-08) and #857 (IM-16); part sub-issues #958 to #960 (label `part`) | 2026-12-24 |
| Criteria | IM-14.1 to IM-14.6, IM-08.1 to IM-08.3, IM-16.1 to IM-16.5 (tests name them; the adviser ticks them at the fold) | 2026-12-24 |

## Rules for every part

- Follow `docs/plans/tasks/README.md`, Every part session (local checks, tests, commits, CI, end report line).
- Commit only to `feat/import-dialog-steps`, push only to it, after every commit. Never merge, never rewrite history. After each push wait for CI on that commit and read its own check runs (`gh api "repos/shibbirweb/dbtablesketch/commits/<sha>/check-runs?per_page=100&filter=latest"`) before writing that CI is green. When a push gets only a few checks, look at `gh pr view <n> --json mergeable`: a conflict with `develop` stops CI; say so and end the part as blocked. Known flakes, re-run once (`gh run rerun <run> --failed`, newest commit only): SE-04.1, CV-25.4, an apt 403 while installing Playwright. A queued or cancelled `rust (macos-latest)` that no runner took does not keep a part from ending: say so.
- Never close or edit the part issues; the adviser closes each once it has checked the part.
- Another session may work in another worktree, on comparing versions (`features/version-history/`, `features/canvas-ui/` cards and lines, the core): change none of its files. The laptop has 8 GB of memory: one `cargo` command at a time.
- The dialog is one component over `ImportFlow`, which the design preview and the real editor both render; every behavior test runs the same steps on both pages.
- No Rust changes but for a fault a fixture shows, with a test. `import.wasm` has about 1,700 bytes left of its budget and `core.wasm` about 2,400.
- Budgets are never raised: first load 210,000 with about 3,000 left (the dialog and `editor-messages.ts` are not in it, `en.ts` is), all JavaScript 580,000 with about 50,000 left. Write the sizes in Handoff after every part.
- Never run Playwright locally. Human-readable names, no em-dash characters, temp files in `~/prefetch/dbtablesketch/import-dialog-steps/`.

## Shared result files

None: the output is the code and its tests. Handoff carries what the next part needs.

## Parts

| Part | File | Model | Issue | Output |
|---|---|---|---|---|
| 1 | `part-01-source-options-and-review.md` | opus | #958 | The import dialog in three steps on both pages, with every existing import test (IM-14.1 but for GitHub, IM-14.2 to IM-14.6) |
| 2 | `part-02-how-to-get-your-schema.md` | opus | #959 | The help on the Source step with its commands and Copy, and a fixture for each command's output (IM-08.1 to IM-08.3) |
| 3 | `part-03-import-from-github.md` | opus | #960 | GitHub as a source on both pages and both builds, CHANGELOG, website and the pull request ready (IM-14.1, IM-16.1 to IM-16.5) |

## Status

- [x] Plan drafted 2026-12-24.
- [x] Part 1 Source, Options and Review (2026-12-24)
- [x] Part 2 How to get your schema (2026-12-24)
- [ ] Part 3 Import from GitHub

## Decisions

- D1 (2026-12-24, adviser): standing approvals apply (owner, 2026-12-03, 2026-12-05): parts commit and push to `feat/import-dialog-steps`, CI on every part, a draft pull request and part issues; the adviser merges on green. Reason: delivery mode.
- D2 (2026-12-24, adviser, the owner may change what the dialog looks like): both pages change together, since they render one component, without waiting for the owner's look. Reason: the owner's standing "never wait"; the design preview stays the place to look.
- D3 (2026-12-24, adviser): GitHub is a source only once part 3 builds it; until then Source offers paste and upload. Reason: the app shows only what works.
- D4 (2026-12-24, part 2): the Prisma command is `prisma migrate diff --from-empty --to-schema prisma/schema.prisma --script`, not IM-08.1's `--to-schema-datamodel`: Prisma 7 removed that flag (it says so when run) and its documentation has `--to-schema`. Prisma 8 (8.0.1, 2026-12-22) has no `migrate diff`. The help says it is for Prisma 7 and names the flag of Prisma 6 and older. The adviser rewords IM-08.1 at the fold.
- D5 (2026-12-24, part 3): the branch of a file address is not tried reading by reading: every reading gives the same `raw.githubusercontent.com` address, and GitHub finds a branch with slashes itself (asked once by hand: `microsoft/vscode`, `release/1.90`). Review names the branch when the address says where it ends (`main`, `master`, `HEAD`, or a file at the top of the repository) and otherwise writes the branch and path together. A repository's `/tree/<branch>` is still read shortest first, at most five parts.
- D6 (2026-12-24, part 3): an address needs its `https://` or `http://`, as IM-16.1 has it; `github.com/<owner>/<repository>` without one gets the message. Of several schema files none is picked beforehand, so Next stays off until one is.

## Handoff

- Done: part 3's code and tests are pushed; its CI is not read yet, so the part is not ticked.
- Done: part 2. CI on `d7a929fb` passed every check but two older tests (CR-04.6, IM-09.7), which expect one `role="status"` in the dialog; the commit that ticks this part makes the help's announcement a plain `aria-live` region, as the step announcement is.
- Sizes on CI, gzip: first load 206,554 of 210,000, all JavaScript 532,847 of 580,000; `core.wasm` 397,135 of 400,000, `import.wasm` 818,341 of 820,000, `dbml.wasm` 175,231 of 177,955.
- What it built: Source has "How to get your schema" below the input (`schema-help.svelte`, its list in `schema-commands.ts`): nine sources, the open diagram's database first, Copy on the eight that are commands. All six new fixtures import in both cores without a fault, so no Rust source changed, only its tests' counts.
- What the dialog has now: `ImportDialog` takes `diagramDialect` (both pages pass it); `ImportFlow.isSchemaHelpOpen` keeps the help open or closed over the steps and starts over when the dialog closes.
- The commands name what they need as `<database>`, `<table>` and `<file>`, as IM-08.1 does for `sqlite3 <file> .schema`.
- Fixtures: `ts-core/import/sql/fixtures/dump-commands/`, its README has each source, commit and license. All are real output: haxelib (`SHOW CREATE TABLE`), laravel.io and jonnybarnes.uk (Laravel), rubytoolbox (Rails, PostgreSQL), and Prisma 7.10.1 run on a schema of our own, which needs no database. The shared SQL fixtures are 25 now.
- Not run locally: three typecheck errors need the WebAssembly modules, which this worktree has not built; CI's `js` job has them.
- For part 3: a GitHub source is a new `ImportSourceKind`, its fetched file an `ImportInput` with its own name; its address field is a one-line field, so Enter goes on through the dialog's form. The help stays below whichever source is chosen.
- `develop` is merged up to `3b6e0f50` (#957, with the fix for the slow `CR-02.1` test).
- Checked by the adviser on 2026-12-24: every check on `833701a0` passed, and each fixture's license allows keeping it.
- Left: part 3.
- Decisions: D1 to D4.
- Files: `apps/web/src/lib/features/canvas-ui/import-dialog/`, `apps/web/src/lib/i18n/editor-messages.ts`, `apps/web/src/lib/core/ts-core/import/dump-commands.test.ts`, `apps/web/tests/e2e/import-schema-help.spec.ts`, `packages/core-protocol/fixtures/`.
- Open questions: none.
