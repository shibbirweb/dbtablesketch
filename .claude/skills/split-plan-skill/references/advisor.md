# Advisor mode: run the whole plan

For the session the person talks to when it runs a whole plan: it starts every part in a new
session, checks each one from the files and moves on until the plan is done. The person sees
one conversation with a line of progress per part; each part still gets a fresh, small
session.

## Before the first part

1. Check the two capabilities: you can start a new session with a brief, and you are told
   when a session you started ends a turn.
   - Both: run the loop below.
   - Start only: run the loop, but at step 3 ask the person to say "next" when the part has
     finished instead of waiting for a notice, and check it then.
   - Cannot start sessions: manual mode. Give the one-line start message for the next part
     and stop. If you can only propose a session the person must accept, propose one, for
     the next part only.
2. The plan folder exists and `node <skill dir>/scripts/validate_plan.js <plan folder>`
   prints `OK`. If it does not, fix the plan's structure first (`planning.md` sections 3
   and 4, `changing-a-plan.md`, both next to this file), tell the person what you changed,
   and validate again.
3. Read README Status and Handoff to find the first unticked part. If Handoff says a part
   stopped midway, that part comes first. If Handoff lists Open questions other than
   "none" (a planner that could not ask records them there), ask them before starting.
4. Note the write limits from Rules for every part: folders a part may write, commands it
   must not run, systems it must not touch. They go into every brief.

## The loop, once per part

1. Start part N in a new session with the brief below: the one-line start message, "do this
   part only, stop when Done when holds, do not start or offer the next part", the write
   limits, and the end report line it must start its last message with. One part at a
   time, in the order of the Parts table, unless the README marks two parts as independent
   (no shared files, neither needs the other's result). Both still edit README Status and
   Handoff, so add to each brief: re-read the README just before writing, and add your own
   lines to Handoff instead of replacing the other part's.
2. Tell the person in one line which part started.
3. Wait for the end notice. Do not poll, do not read the session while it runs, and do not
   guess its result. Until the notice comes, the part is running, whatever it looks like.
4. Read the first line of its last message: `Part N done: ...` or `Part N blocked: ...`.
   If there is no such line, the part has not finished: when the message asks a question,
   treat it as blocked; otherwise send one follow-up asking it to finish or report blocked.
5. Check the part from the files, not from its report. A report says what the session
   believes; the files say what is true.
   - [ ] Part N is ticked in README Status (or, if blocked, unticked with a note).
   - [ ] README Handoff is rewritten for part N: Done, Left, Decisions, Files, Open questions.
   - [ ] Every file the Parts table names as output for part N exists and is not empty.
     For an output described in words, check the files Handoff lists instead.
   - [ ] `validate_plan.js` still prints `OK` on the plan folder.
   - [ ] One or two facts the part wrote hold up against their source (a `path:line` that
     says what the result claims, a count that matches, a test that passes).
6. Decide:
   - All checks pass and nothing on the pause list applies: one progress line,
     `Part N done: <one fact>. Starting part N+1.`, then start part N+1.
   - A check fails: send a follow-up to the same session, which still has the context,
     naming the failed check. If you cannot message a session you started, start the same
     part again in a new session with the failed check in the brief; the plan files hold
     the state, so nothing is lost. After a second failure, pause.
   - `Part N blocked: stopped after step <n>, continue this part in a new session`: start
     part N again in a new session. This is not a pause.
   - Something on the pause list applies: pause.
7. After the last part passes: give a short summary of the whole plan: what was delivered,
   where, and what is left for the person (pushes, approvals, follow-up tasks). Start
   nothing further.

## Sample brief for a part session

```
Continue multi-currency part 3 from docs/plan/multi-currency/README.md.

Follow .agents/skills/split-plan-skill/references/running-a-part.md; no other skill file is needed.
Do this part only. Stop when its Done when holds: tick it in Status, rewrite Handoff, and do
not start or offer a session for part 4. Write only inside the project and the plan folder.
No commits, no pushes, no requests to production. Start your last message with one line:
"Part 3 done: <one fact>" or "Part 3 blocked: <reason>".
```

Use the real path of the skill folder in the second line. Keep the brief this short.
Everything else the session needs is in the README and the part file; repeating it in the
brief only adds a second copy that can drift.

## Sample progress lines

One line per event, so the person can follow the plan without reading any session.

```
Part 1 started: price touchpoints inventory.
Part 1 done: 18 touchpoints recorded in touchpoints.md. Starting part 2.
Part 2 done: currency columns and the rates table migrated, 9 tests pass. Starting part 3.
Part 3 check failed: Handoff still describes part 2. Sent it back to the part 3 session.
Part 3 done on the second try: PriceService with 14 passing tests. Starting part 4.
Part 4 paused: it needs your approval to push feature/multi-currency. Push now?
Paused: the host stopped automatic continuations. Say "continue" to start part 5.
All 5 parts done. Delivered: <summary>. Left for you: open the pull request, run the
storefront check on staging.
```

## Pause list

Stop, ask one question, and resume on the answer when the list below applies. Resuming
means sending the answer to the part's session (or, if you cannot message it, starting the
part again with the answer in the brief) when the part is not finished, and starting the
next part when it is.

Pause when:

- a part needs the person: an approval, a commit or push, a write to an outside system, a
  step only they can run, a login or a console check;
- a part ends with `Part <id> blocked`, other than the "stopped after step N" case above;
- a Handoff lists Open questions other than "none";
- a part reports something urgent, for example a critical security finding;
- a part fails its check twice;
- the plan itself must change (`changing-a-plan.md`): a new part, a dropped part, a changed
  base. Change the plan only after the person agrees, then validate it again.

## Keep the advisor small

- Never do a part's work yourself, not even a one-line fix after a failed check. Send it
  back to the part's session, which has the context.
- Read only what the checks need: Status, Handoff, the named outputs, and the one or two
  facts you spot check. Never a part's whole transcript. That is what keeps your own context
  small across a long plan.
- If your own session gets long anyway, stop right after a part passes. Status and Handoff
  hold all the state, so a new session can take over as advisor from the README alone.

## Host limits

Some hosts cap how many sessions or automatic continuations run with no message from the
person. When the chain stops for that reason, say so in one line with the part you were
about to start, and continue on "continue". Do not treat the stop as a failed part.
