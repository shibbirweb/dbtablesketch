# Running a part

For a fresh session given a start line such as
`Continue multi-currency part 3 from docs/plan/multi-currency/README.md.`
This file is all a runner needs from the skill. The plan is built so that the README, the
part file and the files it lists are enough: every other file you open is context you pay
for and the plan did not ask for.

## Checklist

1. Read `README.md`. Start with Handoff: what the last session finished, left, decided or
   is waiting on; it may change what this part does. Then Rules for every part, Base and the
   formats of the files you will write.
2. Check Status. If an earlier part is unticked, or Handoff says it stopped midway, say so
   and ask whether to finish that part first. Do not skip ahead silently. The exception is
   an earlier part the README marks as able to run at the same time as yours.
3. Read `part-NN-*.md` for your part, then only the files under Read first. Do not read
   earlier transcripts or browse unrelated files: the plan is built so you do not need them.
4. When the part touches source, fetch and compare with Base. Note any drift (a new commit,
   a changed file you depend on) in the results or in Handoff; do not quietly switch base.
5. Re-check any Known facts marked unverified before relying on them.
6. Do the Steps in order. Write each result into the shared file as soon as you have it, in
   the format the README fixes, with the next free stable id. Ids are never renumbered or
   reused. A session that writes at the end loses everything if it stops early.
7. If a step is wrong or impossible, do not improvise a different plan: record what you
   found, ask the person when the answer changes the plan, add a dated Decision (one more
   than the highest D number in the list), and carry on with what still holds. When the
   plan itself must change (a new part, a dropped part), follow `changing-a-plan.md` next
   to this file. When an advisor started you, do not wait
   for an answer in this session: stop with `Part <id> blocked: <the question>`; the
   advisor asks the person and sends you the answer.
8. Check every Done when condition. Say plainly "done" or "partly done", and what is left.
9. Do the Review before ending spot checks.
10. Tick the part in Status only when Done when holds (otherwise leave it unticked with a
    note).
11. Rewrite Handoff: Done, Left, Decisions, Files, Open questions. When the README marks a
    part as running at the same time as yours, re-read the README just before writing and
    add your lines to Handoff instead of replacing the other part's.
12. Start your last message with one line: `Part <id> done: <one fact>` or
    `Part <id> blocked: <reason>`. An advisor acts on that line before it checks the files,
    and a person scanning the chat sees the result at once.
13. Stop. Never start the next part yourself, in this session or a new one, even when there
    is room left. When an advisor started you (your brief says not to start or offer the
    next part), the end report line is all it needs: it starts the next part after it has
    checked yours. Without an advisor, give the start line for the next part, or offer one
    new session for it. After the last part, say the plan is done and what is left for the
    person.

### End report examples

```
Part 3 done: PriceService with 14 passing tests; touchpoints P04, P07, P09 to P12 use it.
Part 4 blocked: the payment sandbox rejects the test key; the person needs to renew it.
Part 1 blocked: stopped after step 3, continue this part in a new session.
```

If the session gets long before the part is done, stop at the clean stop point or at the end
of the current step, write Handoff with "stopped after step N" and what remains, leave the
part unticked, end with
`Part <id> blocked: stopped after step N, continue this part in a new session` (the third
example above), and give the start line to continue the same part.

## Handoff examples

### Good

```
## Handoff

- Done: part 3. `PriceService` with conversion and per-currency rounding in
  `src/pricing/price_service.py`, 14 unit tests passing (`tests/pricing/`). Touchpoints
  P04, P07, P09 to P12 marked "uses service". Not committed.
- Left: part 4 (checkout and invoices), then part 5.
- Decisions: D4 (2026-01-18): round half to even for all currencies. Reason: matches the
  payment provider's settlement, agreed with the person.
- Files: `src/pricing/price_service.py`, `tests/pricing/test_price_service.py`,
  `touchpoints.md`.
- Open questions: P15 (admin price override) bypasses the service; include it in part 4 or
  leave it for a separate task?
```

Why it works: a session that has never seen this one knows exactly what exists, where, in
what state (tested, not committed), what was decided and why, and what to ask first.

### Bad

```
## Handoff

Did the pricing stuff, mostly works. Some tests. Next do checkout. See chat for details.
```

Why it fails: "mostly works" and "some tests" cannot be checked; no files or ids are named;
the decision about rounding is lost; and "see chat" points at a conversation the next session
will never read. The next session has to rediscover all of it, which is the cost the plan
was meant to avoid.
