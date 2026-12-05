<!--
split-plan-skill README template. Copy to <plan folder>/README.md and replace every <placeholder>.
Delete the example lines once real ones are in, and delete this comment.

Required headings, in this order (validate_plan.js matches the text, case-insensitive):
  # <title>                 (one H1, then the goal line)
  ## How to start a part    (must contain the start line, with a literal N: Continue <task> part N from <folder>/README.md.)
  ## Base
  ## Rules for every part
  ## Shared result files
  ## Parts                  (table with at least the columns Part, File, Output)
  ## Status                 (one "- [ ] Part <n> <name>" line per part, same order as Parts; a finished part is "- [x] Part <n> <name> (<date>)")
  ## Decisions              (one "- D<n> (<date>): ..." line each; a new one takes one more than the highest n, never reused)
  ## Handoff                (lines "- Done:", "- Left:", "- Decisions:", "- Files:", "- Open questions:")
-->

# <task-id> <short title>

<One or two sentences: what the whole plan delivers, and what it does not.>
Example: Add multi-currency pricing to the bookstore app. Prices, checkout and invoices only; tax rules are a separate task.

The work is split into <n> short parts. Run each part in its own new session so the context stays small.

## How to start a part

The advisor (the session that wrote this plan, or any session asked to run it) starts each part in a new session by itself, checks it from these files and moves on until the plan is done.
<Delete the line above when no session can start other sessions.>

To start a part by hand, start a new session with one line:

```
Continue <task-id> part N from <plan folder>/README.md.
```

The session then:

1. Reads this README (rules, formats, Status, Handoff).
2. Reads `part-NN-*.md` and only the files that part lists under "Read first".
3. Does the steps in order, writes results into the shared files, ticks the part in Status and rewrites Handoff.
4. Stops. It does not start the next part. Its last message starts with `Part N done: <one fact>` or `Part N blocked: <reason>`.

From split-plan-skill a part session needs only its runner checklist, `<skill dir>/references/running-a-part.md`. <Replace `<skill dir>` with the real path, for example `.agents/skills/split-plan-skill`.>

## Base

| What | Value | Checked |
|---|---|---|
| <repository or source> | <branch, commit id, version> | <date> |
| Example: `bookstore` | `origin/main` at `a1b2c3d` | 2026-01-15 |

<Anything a session must never read, and why.>
Example: local `main` is stale; read `origin/main` only.

## Rules for every part

- <A rule every session follows.>
- Example: No requests to the production environment.
- Example: Quote real code with `path:line` from the base branch, never from memory.
- No em-dash characters in any file.

## Shared result files

| File | Written by | What it holds |
|---|---|---|
| `<results>.md` | <parts> | <one row per ...> |
| Example: `touchpoints.md` | parts 1, 4 | One row per place a price is read, stored or shown |

### `<results>.md` row

| Column | Meaning |
|---|---|
| ID | <prefix>01, <prefix>02, ... (stable once given, never reused) |
| <column> | <meaning, and which part fills it> |
| Example: Where | `path:line` on the base branch |

<If the output is the code itself, write "None" and why instead of the tables above.>

## Parts

| Part | File | Output |
|---|---|---|
| 1 | `part-01-<slug>.md` | <what this part produces> |
| Example: 2 | `part-02-data-model.md` | Currency columns and the rates table, with migrations |

## Status

- [x] Plan drafted <date>.
- [ ] Part 1 <name>
- [ ] Part 2 <name>

## Decisions

- D1 (<date>): <decision>. Reason: <why>.
- Example: D1 (2026-01-15): store amounts in minor units (cents). Reason: avoids rounding drift between currencies.

## Handoff

Each part replaces this section when it ends.

- Done: <what is finished, with commit ids or result ids>.
- Left: <remaining parts or steps, in order>.
- Decisions: <new decisions this session, or "none">.
- Files: <files written or still to write>.
- Open questions: <anything waiting on the person, or "none">.
