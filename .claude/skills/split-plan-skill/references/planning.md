# Planning: write the plan folder

For the planner: the session that gathers facts, cuts the work into parts and writes the plan
folder. It does not do the parts. Sections 1 to 7 below, in order.

## Where the plan goes

Use the project's own plan folder when it has one (the project instructions file may name
it, or look for an existing `docs/plan/`, `plans/` or similar). Otherwise use
`docs/plan/<task-id>/`, where `<task-id>` is the ticket key or a short slug such as
`multi-currency`. One folder per task:

```
docs/plan/<task-id>/
  README.md                 rules, base, formats, parts, status, decisions, handoff
  part-01-<slug>.md         one file per session
  part-02-<slug>.md
  <results>.md              shared result files the parts fill in
```

Part files are numbered with two digits so they sort in run order.

Without file writing, print each file in full with its path and ask the person to save them.
Keep the formats exact so a later session can still read them.

## 1. Gather and verify facts

Every later session trusts the plan without re-checking it, so a wrong fact in the plan is
copied into every part. Spend the effort here.

- **Read the whole request.** The ticket, every comment oldest to newest, linked documents.
  Later comments often overrule the description; note what was superseded.
- **Verify against the live source** (version control, the ticket or issue tracker, the
  database or service a fact comes from), not a local copy. Fetch first, then read the branch
  that is actually deployed or being worked on. Example: a security audit plan read a local
  branch that was weeks behind and concluded a sanitizing library was missing. Every part
  would have chased a finding that did not exist. Reading the freshly fetched remote branch
  showed the library had been merged two days earlier. When you cannot read the live source,
  ask the person to paste it, or write the fact under Known facts as "unverified".
- **Record where and when** for each fact: `path:line`, the commit id, the date you read it.
  A later session can then tell whether the fact may have drifted.
- **Fill the base**: repositories, branches, commit ids, environments, the date. This is what
  every part reads from, so it must be one unambiguous place.
- **Mark what you could not verify** as unverified and hand it to the first part that needs
  it, instead of guessing.
- **Ask now**, before cutting parts, when scope or base is unclear: which branch, which
  repository, what is out of scope. Questions are cheap before the parts exist and expensive
  after. Record each answer as a dated Decision. When you cannot ask and wait, take the most
  likely reading, record it as a dated Decision marked "assumed", and list it under Open
  questions in Handoff.

## 2. Cut the parts

A part is one coherent output that one session can finish and review: a filled column in a
results table, a set of files, one section of a document, one migration with its tests.

- **Order by dependency.** Each part may use only the results of earlier parts. Number them
  in run order (1, 2, 3); the runner never jumps ahead.
- **Split rather than overload.** When a part has more than about eight steps, reads more
  than a handful of large files, or produces two unrelated outputs, cut it in two. Two short
  sessions cost less than one that runs out of room halfway.
- **Mark a clean stop point** in any part that may need two sessions: a named place (for
  example "after the rows for modules A to M are written") where the work can stop and the
  next session can resume without redoing anything.
- **Put checks last.** A part that confirms, reviews or tests the earlier results goes at the
  end, so it sees everything.
- **Aim for 3 to 12 parts.** More than that usually means the parts are too small to be
  worth a session each; merge neighbours with the same inputs.

`sizing.md` (next to this file) has the signs of a part that is too big and a worked example.

## 3. Write the README

Start from `assets/readme-template.md` in the skill folder. The README is the one file every
session reads, so it holds everything that is true for all parts and nothing that only one
part needs. Keep these headings, in this order:

1. **Title and goal line**: `# <task-id> <short title>`, then one or two sentences on what
   the whole plan delivers and what it does not (for example "findings only, fixes are
   separate tickets").
2. **How to start a part**: the one-line start message in a code block, with a literal `N`
   where the part goes (`Continue <task-id> part N from <plan folder>/README.md.`), then
   what the session does with it (read README, read its part file and only the files it
   lists, do the steps, write results, tick Status, rewrite Handoff, stop and start its last
   message with `Part <id> done: <one fact>` or `Part <id> blocked: <reason>`). Name the
   runner checklist with its real path (`<skill dir>/references/running-a-part.md`), so a
   part session reads that one file of the skill and nothing else. When an advisor will run
   the plan, say so above the line.
3. **Base**: a table of repositories, branches, commit ids and dates from section 1, plus
   anything a session must never read (a stale local branch, an old export).
4. **Rules for every part**: the constraints every session obeys: read-only or not, which
   environments it may touch, data it must not print, commands it must not run, how to quote
   code. Short bullets. This is how a fresh session learns the house rules without the
   original conversation.
5. **Shared result files**: a table of each file, the parts that write it and what it holds,
   then the exact row or entry format for each (section 5). Write "None" with the reason
   when the output is the code itself.
6. **Parts**: a table with Part, File and Output columns (add a Source column when parts map
   to ticket steps). When two parts can run at the same time (no shared files, neither
   needs the other's result), say so in one line under the table; otherwise an advisor runs
   them one at a time.
7. **Status**: one checkbox per part (`- [ ] Part 2 data model`), in the same order as the
   Parts table, plus a first ticked line for the plan itself. A finished part is ticked with
   its date: `- [x] Part 2 data model (2026-01-17)`.
8. **Decisions**: `D1 (<date>): <decision>. Reason: <why>.` One line each, never renumbered.
   A new one goes at the end with one more than the highest D number in the list. Never
   guess the next id from memory or from the last line: a reused id breaks every reference.
9. **Handoff**: Done, Left, Decisions, Files, Open questions. Each runner replaces this
   section when it ends.

## 4. Write the part files

Start from `assets/part-template.md`. A part file is the whole brief for one fresh session,
so it must make sense to a reader that has seen only the README. Keep these headings, in this
order:

1. **Goal**: one or two sentences on the output and what is deliberately left to later parts.
2. **Read first**: the README plus only the files this part needs (earlier result files,
   specific source files). A short list is the point: every extra file is context the
   session pays for.
3. **Known facts**: what the planner or an earlier part already verified, each with
   `path:line` or a commit id and a date. "None yet." is a valid entry. This saves the
   session from rediscovering facts and tells it what to re-check if the base moved.
4. **Steps**: a numbered list, in order, each step a concrete action with the command or
   search to run when there is one. Mark the clean stop point if the part has one.
5. **Done when**: checkable conditions (counts match, every row has a value, tests pass),
   not "looks complete".
6. **Review before ending**: a short spot check (re-read a few results against the source),
   then tick the part in README Status and rewrite README Handoff.

## 5. Shared result files

Results go into files, never only into the chat. The chat disappears with the session; the
files are what the next session starts from.

- **Fix the format in the README** before any part writes to the file: the columns of a
  table row, or the fields of an entry, with a one-line meaning for each. Parts written by
  different sessions then match, and a later part can fill in a column an earlier part left
  empty.
- **Give stable ids** (R01, R02 or F01, F02). Once given, an id never changes and is never
  reused, even when an entry turns out to be wrong; mark it dropped with the reason instead.
  Other files and later parts refer to those ids.
- **One entry per root cause** where it applies: when several rows share one cause, they
  share one entry and point to it.
- **Write as you go.** A session that writes its results at the end loses all of them if it
  stops early; one that writes each row as it finds it loses nothing.

## 6. Validate

Run `node <skill dir>/scripts/validate_plan.js <plan folder>`. It checks that the README and
every part file have the required headings, that the Parts table, the part files and the
Status checklist agree, that Steps and Done when are not empty, that Handoff has its fields,
that the start message is present, that no Decision id is used twice, and that no file uses
an em-dash. Fix the plan until it prints `OK`.

Without a shell, check the same list by hand and say in the reply that the plan was not
validated by the script.

## 7. Hand over

- Give the person the one-line start message for part 1, for example:

  ```
  Continue multi-currency part 1 from docs/plan/multi-currency/README.md.
  ```

- When you can start sessions yourself, become the advisor (`advisor.md`, next to this file)
  and start part 1 in a new session, unless the person asked to run the parts themselves. If
  you are not told when that session ends, ask the person to say "next" when it has
  finished.
- When you can only propose a session that the person must accept, propose exactly one, for
  part 1, with that line as its brief. Do not start or propose several parts at once: a
  later part may need an earlier result.
- Never do part 1 in this session. That would carry the whole planning conversation into
  the first part and defeat the purpose. Without advisor mode, stop here.
