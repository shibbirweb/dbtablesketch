---
name: split-plan-skill
description: Plan a task too big for one session as a plan folder, a README plus one short part file per fresh session, with results in shared files so each session stays small. Use to split a big task into parts (audit, migration, multi-file feature), to continue or resume part N of a plan, to run every part until the plan is done, or to change a plan under way. Not for work one session can finish.
license: MIT
compatibility: Works with any agent that supports Agent Skills. Node 18 or newer to validate a plan folder.
---

# Split plan skill

A long session pays for its whole history on every step, and once the history gets too long
the agent has to summarize or compact it, which loses detail. This skill replaces the long
conversation with a plan folder. Each session starts from files, reads only what its part
needs, writes its results back into files, and stops. Quality holds because every session
gets a short, verified brief instead of a long and lossy history.

Skip it for work one session can finish comfortably (a bug fix, one file, a short answer).
A plan with one or two parts costs more to write than it saves.

## Roles

- **The planner** gathers facts, cuts the work into parts and writes the plan folder. It
  does not do the parts.
- **The runner** is a fresh session that picks up one part, does it, records the result and
  stops.
- **The advisor** is the session the person talks to. When it can start sessions, it starts
  each part in a new session, checks the result from the files and moves on until the plan
  is done, so to the person it feels like one session. Usually the planner becomes the
  advisor once the plan is written.

## Open only the file for your role

Each file below is complete for its role. Open the one that matches what you were asked; it
names the few other files it may need. The rest are written for other roles and would only
cost you context.

| You were asked to | Read |
|---|---|
| Plan a big task, split work into parts, or move a long session's work into a plan | `references/planning.md` |
| Continue or resume part N (`Continue <task> part N from <folder>/README.md.`) | `references/running-a-part.md` |
| Run every part, or keep going until the plan is done | `references/advisor.md` |
| Add, drop or change a part of a plan that is under way | `references/changing-a-plan.md` |
| Any of the above for code committed to one branch per plan, or a README naming delivery mode | your row's file, then `references/delivery-mode.md` |
| Check a plan folder | the validator below |

A planner that goes on to run the plan opens `references/advisor.md` once the plan prints
`OK`. Templates are in `assets/`; `examples/sample-plan/` is a finished-looking plan.

## Fit this skill to your environment

This skill names capabilities, never one agent's tools. Check once what you have; each role
file says what to do either way. Mention a missing capability only when it changes what the
person gets.

| Capability | When you have it | When you do not |
|---|---|---|
| Write files in the project | Write the plan folder directly. | Print each file in full with its path for the person to save. |
| Run a command (Node 18 or newer) | Run the validator after writing or changing a plan. | Check by hand and say it was not validated. |
| Start a new session with a brief | Advisor mode: start each part yourself. | Manual mode: give the one-line start message to paste. |
| Be told when a session you started ends a turn | Wait for that notice, then check the part. | Ask the person to say "next" when it finishes. Never poll or guess. |
| Send a follow-up to a session you started | Send it the failed check or the answer. | Start the same part again with it in the brief. |
| Ask a question and wait | Ask before cutting parts when scope is unclear. | Record a dated Decision marked "assumed" and an Open question. |
| Read the live source (version control, tracker, database) | Verify each fact there; record where and when. | Ask the person to paste it, or mark the fact "unverified". |

## Skill folder and validator

`<skill dir>` is the folder holding this `SKILL.md` (for example `.agents/skills/split-plan-skill`
or `.claude/skills/split-plan-skill`). Resolve it once and use the full path.

```
node <skill dir>/scripts/validate_plan.js <plan folder>
```

It prints `OK`, or one line per problem: missing or out-of-order headings, a Parts table,
part files and Status that disagree, empty Steps or Done when, missing Handoff fields, no
start line, a Decision id used twice, or an em-dash. Run it after writing or changing a
plan, and fix the plan until it prints `OK`.

## Rules every role shares

- **Results go into files**, never only into the chat. The chat disappears with the session;
  the files are what the next session starts from.
- **Ids and part numbers never change.** Results, ids and Handoff notes refer to them. A new
  part between 3 and 4 is `3b`; a dropped part or entry is marked, not deleted.
- **A runner does one part and stops.** It never starts the next part, in its own session or
  a new one. Its last message starts with `Part <id> done: <one fact>` or
  `Part <id> blocked: <reason>`, so whoever reads it can act on one line.
- **Check from the files, not from a report.** Status, Handoff and the outputs say what is
  true; a session's summary says what it believes.
