# sqlparser-coverage Spike: sqlparser-rs on real MySQL and PostgreSQL dumps (#306)

The first step of milestone 0.2.0 (Phase 1b, server mode). D3 in `docs/plans/04-decisions.md` names sqlparser-rs as the candidate SQL DDL parser for the Rust core (CR-03), "to confirm with a spike". This spike reads every SQL fixture the TypeScript importer is tested on (13 dumps: the online shop in both dialects, five hosted database dumps, six real `mysqldump` and `pg_dump` outputs) with sqlparser-rs, counts what it parses, what it fails on and what it extracts, compares that with the counts taken from each source database's catalog, and ends with a recommendation for D3.

The spike code lives on the spike branch only and is never merged, as SPIKE-01 did (`spike/svelte-flow-scale`). The adviser takes the findings into `develop` with a `docs/*` pull request (D3 in `04-decisions.md`, PROGRESS) and archives this plan folder there.

The work is three parts. Run each one in its own new session so the context stays small.

## How to start a part

The advisor (the adviser session in the main folder) starts each part in a new session by itself, checks it from these files and moves on until the plan is done.

To start a part by hand, start a new session with one line:

```
Continue sqlparser-coverage part N from docs/plans/tasks/sqlparser-coverage/README.md.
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
| Worktree | `worktrees/sqlparser-coverage` (the only feature worktree) | 2026-12-12 |
| Branch | `spike/sqlparser-coverage` from `origin/develop` at `3544671`; never merged (D1); each part pulls it first | 2026-12-12 |
| Commits | `chore:[#306] summary` for spike code, `docs:[#306] summary` for the plan and findings | 2026-12-12 |
| Pull request | none: the branch is never merged (D1); the adviser's `docs/*` pull request carries the findings | 2026-12-12 |
| CI | none: no pull request, and the spike crate is outside the Cargo workspace. Each part runs the spike locally (`cargo run --release`, then `cargo clean`) and writes "CI not checked" in Handoff | 2026-12-12 |
| Issues | #306 (the spike, milestone 0.2.0); part sub-issues #642, #643, #644 (label `part`) | 2026-12-12 |
| Criteria | none (a spike); it confirms or changes the SQL DDL parsing row of D3 in `docs/plans/04-decisions.md` | 2026-12-12 |

## Rules for every part

- Follow `docs/plans/tasks/README.md`, Every part session, except what the CI row changes: there is no pull request and no CI, so no CHANGELOG line, and nothing in `apps/` or `website/` changes.
- Commit only to `spike/sqlparser-coverage`, push only to it, after every commit. Never merge, never rewrite history, never open a pull request.
- Never close or edit the part issues; the adviser closes each once it has checked the part.
- Spike code goes only in `spikes/sqlparser-coverage/`, a standalone Cargo package with its own empty `[workspace]` table, so the repository's workspace, `cargo test` and CI never build it. After the last cargo command of the part run `cargo clean` in that folder.
- Never change the fixtures in `apps/web/src/lib/core/ts-core/import/sql/fixtures/`; read them where they are.
- The expected counts come from the TypeScript tests (`real-dumps.test.ts`, `hosted-dumps.test.ts`), which took them from each database's catalog or counted them by hand. Never change them to match sqlparser-rs.
- Human-readable names (AGENTS.md, Naming), no em-dash characters in any file, temp files in `~/prefetch/dbtablesketch/sqlparser-coverage/`.

## Shared result files

- `findings.md` in this folder: each part adds its own section (part 1 Parse coverage, part 2 Extraction, part 3 Recommendation). Numbers are copied from the spike's output files, never typed from memory.
- `spikes/sqlparser-coverage/results/`: the spike's own output (markdown), rewritten by each run.

## Parts

| Part | File | Model | Issue | Output |
|---|---|---|---|---|
| 1 | `part-01-parse-every-dump.md` | opus | #642 | The spike crate parses all 13 dumps statement by statement; `results/parse-coverage.md` and the Parse coverage section of `findings.md` |
| 2 | `part-02-extraction-against-catalog.md` | opus | #643 | Tables, columns, relationships, indexes, comments and enums read from the parsed statements, compared with the catalog counts; `results/extraction.md` and the Extraction section |
| 3 | `part-03-recommendation.md` | opus | #644 | Parse time on the largest dump and on a 1 MB dump, the gaps and their workarounds, the crate's license and upkeep, and a recommendation for D3 in `findings.md` |

## Status

- [x] Plan drafted 2026-12-12.
- [ ] Part 1 Parse every dump
- [ ] Part 2 Extraction against the catalog counts
- [ ] Part 3 Recommendation for D3

## Decisions

- D1 (2026-12-12, adviser): the spike branch is never merged, no pull request, no CI; the findings reach `develop` through the adviser's `docs/*` pull request. Reason: SPIKE-01 did the same (#305, #363), and spike code is not product code; the Rust core (CR-03) is written fresh once D3 is settled.
- D2 (2026-12-12, adviser): the spike reads the 13 fixtures the TypeScript importer is already tested on instead of new dumps. Reason: they are real `mysqldump`, `pg_dump` and hosted database output with licenses and catalog counts on record, so the two parsers are measured on the same input.
- D3 (2026-12-12, adviser): sqlparser `=0.64.0`, the newest on crates.io on 2026-12-12. Reason: the spike measures what the core would start with.
- D4 (2026-12-12, adviser): every part on Opus. Reason: parsing edge cases and their judgment are subtle work, not mechanical steps.

## Handoff

- Done: the plan, three part issues under #306, the worktree on `spike/sqlparser-coverage`.
- Left: parts 1 to 3.
- Decisions: D1 to D4.
- Files: this folder.
- Open questions: none.
