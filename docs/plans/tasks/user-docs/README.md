# user-docs User docs of what works today (#281)

The owner asked on 2026-12-25 for the documentation of what is done so far; this replaces the rule that `docs/wiki/` waits for 1.0.0. Today's pages are from November and wrong in places (`getting-started.md` says that nothing is saved). It covers most of WS-03.4 in `docs/plans/acceptance/08-distribution-website.md`, which is ticked at 1.0.0 only.

The work is seven parts. Run each one in its own new session so the context stays small.

## How to start a part

The advisor (the adviser session in the main folder) starts each part in a new session by itself, checks it from these files and moves on until the plan is done.

To start a part by hand, start a new session with one line:

```
Continue user-docs part N from docs/plans/tasks/user-docs/README.md.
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
| Worktree | `worktrees/user-docs` | 2026-12-25 |
| Branch | `docs/user-docs` from `origin/develop` at `eec94cc6`; each part pulls it first | 2026-12-25 |
| Commits | `<type>:[#281] summary` | 2026-12-25 |
| Pull request | #1048 (draft; part 7 marks it ready) | 2026-12-25 |
| CI | every part | 2026-12-25 |
| Issues | #281 (WS-03); part sub-issues #1041 to #1047 (label `part`) | 2026-12-25 |
| Criteria | WS-03.4, in part (tests name them; the adviser ticks them at the fold) | 2026-12-25 |

## Rules for every part

- Follow `docs/plans/tasks/README.md`, Every part session (local checks, tests, commits, CI, end report line).
- Commit only to `docs/user-docs`, push only to it, after every commit. Never merge into another branch, never rewrite history. After each push wait for CI on that commit and read its own check runs (`gh api "repos/shibbirweb/dbtablesketch/commits/<sha>/check-runs?per_page=100&filter=latest"`) before writing that CI is green. When a push gets only a few checks, look at `gh pr view <n> --json mergeable`: on a conflict merge develop in yourself (`git merge origin/develop -m "chore:[#281] merge develop into docs/user-docs"`), keeping both sides. Known flakes, re-run once (`gh run rerun <run> --failed`, newest commit only): SE-04.1, CV-25.4, PF-01.5 on a slow runner, an apt 403 while installing Playwright.
- Never close or edit the part issues; the adviser closes each once it has checked the part.
- The laptop has 8 GB of memory: one `cargo` command at a time, and never Playwright. Human-readable names, no em-dash characters, temp files in `~/prefetch/dbtablesketch/user-docs/`.
- A size budget may be raised only when the feature needs it, after making it small, with the numbers in Handoff (owner, 2026-12-24). Speed budgets stay.
- Only what works on `develop` today: no planned features and no "planned" or "soon" (owner, 2026-11-30). Not on `develop` yet, so left out: snapshot links, AdonisJS, identity's seed, switching diagrams, relationships written in the column by a setting, teams.
- The app is the source, not the plan: read the texts in `apps/web/src/lib/i18n/`, the ticked criteria (`[x]`) in `docs/plans/acceptance/` and `CHANGELOG.md`, and look into the code when they disagree. A feature only the design preview has is left out.
- Plain English for people who design databases, short sentences, no internal names or criterion IDs. Say where something works when it is not everywhere (this site, a self-hosted server, Chrome and Edge).
- One subject has one page; other pages link to it. Links are relative (`./editor/saving.md`), every page is in its folder's `meta.json`, and a page keeps its address: the app's Help and the landing page link to some.
- Every command, SQL and DBML example was run or read through the real parser once, and Handoff says how.
- Never name other diagram products. The GitHub Pages copy is not mentioned as a way to self-host (owner, 2026-12-12); today's `index.md` still does.
- This work changes `docs/wiki/` and tests of the site only. Something wrong in the app goes into Handoff as a finding, not into the code. No CHANGELOG line but one in the last part.
- Two feature sessions run beside this one on 8 GB: run only the tests of the site and `bun run check`, no Rust build and no site build unless a part needs it.
- Do not wait for CI at the end of a part (owner, 2026-12-25). This goes before what the rules above and the part files say about waiting: run the local checks, push, tick the part, write in Handoff that CI on the commit is still open, and end. A part begins with the check runs of the commit it starts from: it fixes what failed there first, in a commit of its own, and says so in Handoff. The last part waits until every check on the head commit has passed before `gh pr ready`.

## Shared result files

None: the output is the code and its tests. Handoff carries what the next part needs.

## Parts

| Part | File | Model | Issue | Output |
|---|---|---|---|---|
| 1 | `part-01-start-and-frame.md` | opus | #1041 | Introduction, Getting started and the sidebar |
| 2 | `part-02-the-canvas.md` | opus | #1042 | Canvas, tables, columns, indexes, relationships, selecting, groups and notes |
| 3 | `part-03-saving-and-versions.md` | opus | #1043 | Saving, versions and large diagrams |
| 4 | `part-04-import-and-export.md` | opus | #1044 | Both, for each format |
| 5 | `part-05-code-and-docs.md` | opus | #1045 | The DBML page and the docs view |
| 6 | `part-06-self-hosting.md` | opus | #1046 | Docker, binaries, configuration, accounts and sharing |
| 7 | `part-07-the-whole.md` | opus | #1047 | Reference, one reading of everything, the pull request ready |

## Status

- [x] Plan drafted 2026-12-25.
- [ ] Part 1 The start and the frame
- [ ] Part 2 Drawing
- [ ] Part 3 Saving and versions
- [ ] Part 4 Import and export
- [ ] Part 5 Code mode and a diagram's docs
- [ ] Part 6 Self-hosting
- [ ] Part 7 The whole

## Decisions

- D1 (2026-12-25, adviser): standing approvals apply (owner, 2026-12-03, 2026-12-05): parts commit and push to `docs/user-docs`, CI on every part, a draft pull request and part issues; the adviser merges on green. Reason: delivery mode.
- D2 (2026-12-25, adviser): screenshots are left out for now. Reason: 07-site.md wants them made by Playwright from the real app, and screens still change.
- D3 (2026-12-25, adviser): feature tasks still leave `docs/wiki/` alone; the docs are brought up to date after a milestone. Reason: one place at a time changes, and the branches do not conflict (the owner may change it).

## Handoff

- Done: nothing yet; the plan is written.
- Left: parts 1 to 7.
- For part 1: start from this README and the part's Code section.
- Decisions: D1 to D3.
- Files: none yet.
- Open questions: none.
