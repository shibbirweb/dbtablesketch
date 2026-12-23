# compare-versions Compare two versions (#157)

A user sees what changed between a tagged version and the open diagram, or between two versions: colored on the canvas and as a list, with the counts. It covers VH-05.1 to VH-05.4 and VH-08.1 to VH-08.3 in `docs/plans/acceptance/02-diagrams-and-storage.md`, and the Compare with current that VH-02.3 and VH-03.1 wait for.

Tagging, listing, opening and restoring versions are built (`archive/version-history/`, or `tasks/version-history/` until it is folded).

The work is five parts. Run each one in its own new session so the context stays small.

## How to start a part

The advisor (the adviser session in the main folder) starts each part in a new session by itself, checks it from these files and moves on until the plan is done.

To start a part by hand, start a new session with one line:

```
Continue compare-versions part N from docs/plans/tasks/compare-versions/README.md.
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
| Worktree | `worktrees/compare-versions` | 2026-12-24 |
| Branch | `feat/compare-versions` from `origin/develop` at `3c898633`; each part pulls it first | 2026-12-24 |
| Commits | `<type>:[#157] summary` | 2026-12-24 |
| Pull request | PULL_REQUEST (draft; part 5 marks it ready) | 2026-12-24 |
| CI | every part | 2026-12-24 |
| Issues | #157 (VH-05), with #160 (VH-08); part sub-issues #951 to #955 (label `part`) | 2026-12-24 |
| Criteria | VH-05.1 to VH-05.4, VH-08.1 to VH-08.3, VH-02.3, VH-03.1 (tests name them; the adviser ticks them at the fold) | 2026-12-24 |

## Rules for every part

- Follow `docs/plans/tasks/README.md`, Every part session (local checks, tests, commits, CI, end report line).
- Commit only to `feat/compare-versions`, push only to it, after every commit. Never merge, never rewrite history. After each push wait for CI on that commit and read its own check runs (`gh api "repos/shibbirweb/dbtablesketch/commits/<sha>/check-runs?per_page=100&filter=latest"`) before writing that CI is green. When a push gets only a few checks, look at `gh pr view <n> --json mergeable`: a conflict with `develop` stops CI; say so and end the part as blocked. Known flakes, re-run once (`gh run rerun <run> --failed`, newest commit only): SE-04.1, CV-25.4, an apt 403 while installing Playwright. A queued or cancelled `rust (macos-latest)` that no runner took does not keep a part from ending: say so.
- Never close or edit the part issues; the adviser closes each once it has checked the part.
- Another session may work in another worktree, on the import dialog (`features/canvas-ui/import-dialog/`): change none of its files. The laptop has 8 GB of memory: one `cargo` command at a time.
- A screen is one component that both pages render; it is drawn first in the design preview (part 2), and the real editor then matches it.
- `core.wasm` has about 2,900 bytes left of its budget and `import.wasm` about 1,700: only part 1 changes Rust, and it says what the difference costs.
- Budgets are never raised: first load 210,000 with about 3,000 left (compare mode, its bar and its list are loaded with `import()` when first opened, and are part of the idle prefetch), all JavaScript 580,000 with about 50,000 left. Write the sizes in Handoff after every part.
- Never run Playwright locally. Human-readable names, no em-dash characters, temp files in `~/prefetch/dbtablesketch/compare-versions/`.

## Shared result files

None: the output is the code and its tests. Handoff carries what the next part needs.

## Parts

| Part | File | Model | Issue | Output |
|---|---|---|---|---|
| 1 | `part-01-the-difference-of-two-documents.md` | opus | #951 | `diff` in both cores, on fixture pairs with their expected answer (VH-05.1) |
| 2 | `part-02-compare-mode-in-the-design-preview.md` | opus | #952 | The colors, the legend and the bar, drawn on the online shop pair from shared components (VH-05.2) |
| 3 | `part-03-compare-mode-in-the-editor.md` | opus | #953 | Compare with current from the version's menu and page, stepping, leaving (VH-05.2 to VH-05.4, VH-02.3, VH-03.1) |
| 4 | `part-04-the-changes-as-a-list.md` | opus | #954 | Canvas and List, two columns, Show unchanged (VH-08.1, VH-08.3) |
| 5 | `part-05-choosing-both-sides.md` | opus | #955 | Two selectors and Swap; CHANGELOG and the pull request ready (VH-08.2) |

## Status

- [x] Plan drafted 2026-12-24.
- [ ] Part 1 The difference of two documents
- [ ] Part 2 Compare mode in the design preview
- [ ] Part 3 Compare mode in the editor
- [ ] Part 4 The changes as a list
- [ ] Part 5 Choosing both sides

## Decisions

- D1 (2026-12-24, adviser): standing approvals apply (owner, 2026-12-03, 2026-12-05): parts commit and push to `feat/compare-versions`, CI on every part, a draft pull request and part issues; the adviser merges on green. Reason: delivery mode.
- D2 (2026-12-24, adviser, the owner may change what the screens look like): the design preview gets compare mode first, and the real editor follows in the same task without waiting for the owner's look. Reason: the owner's standing "never wait"; the design preview stays the place to look.
- D3 (2026-12-24, adviser): compare mode draws one document made of both sides, the newer one with what was removed put back at its old place, opened read-only in a core session of its own. Reason: table heights, lines and hit areas then come from the core as everywhere, a removed column has a row, and the open document is not touched (VH-05.4).
- D4 (2026-12-24, adviser): that document is made from the two files and the `diff` answer in TypeScript, in `packages/file-format`, not in the core. Reason: it is a file made of two files, not the open model, and `core.wasm` has no room for it.

## Handoff

- Done: nothing yet; the plan is written.
- Left: parts 1 to 5.
- For part 1: start from this README and the part's Code section.
- Decisions: D1 to D4.
- Files: none yet.
- Open questions: none.
