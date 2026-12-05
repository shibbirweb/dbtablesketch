# Changing a plan under way

For any role, when the plan has to change: a part finds something that needs its own part, a
part turns out to be unnecessary, or the base moves. Results, ids and Handoff notes all refer
to part numbers, so a change must keep every existing number meaning what it meant.

## Before changing it

- Record what you found in the results or in Handoff first, so the reason survives even if
  the change waits.
- Ask the person when the change alters scope or order. When you cannot ask and wait, record
  the change as a dated Decision marked "assumed" and list it under Open questions in
  Handoff. A runner started by an advisor stops with `Part <id> blocked: <the question>`
  instead, and an advisor changes the plan only after the person agrees.

## How to change it

- **Never renumber finished parts.** Results, ids and Handoff notes refer to part numbers.
- **Insert with a letter**: a new part between 3 and 4 is `3b`, file `part-03b-<slug>.md`,
  with a row in the Parts table and a checkbox in Status at that position. The next one
  after it is `3c`. Only the file name pads the number (`03b`); the Parts table, Status,
  the start message and the end report line all say `3b`. Write the new part file from
  `assets/part-template.md` with every required heading.
- **Drop a part by marking it**, not by deleting it: tick it in Status with "dropped" and the
  reason, and keep the file.
- **Record every change in Decisions** with the date and why, so the next session
  understands the plan it is reading. The new id is one more than the highest D number in
  the list, never guessed: the list may not be in order, and a reused id is an error.
- **Validate again** after any change:
  `node <skill dir>/scripts/validate_plan.js <plan folder>` must print `OK`.

Do not start the new part in the same session, unless the current part's steps cannot finish
without it and the person agrees.

## Example

Part 3 of a multi-currency plan finds that nothing fills the exchange rates table, and
checkout in part 4 needs it. The session records the finding in Handoff, asks the person, and
on a yes adds:

```
| 3b | `part-03b-rates-import.md` | Daily rates import job |      (Parts table, after part 3)
- [ ] Part 3b rates import job                                    (Status, after part 3)
- D5 (2026-01-19): part 3b added for the rates import. Reason: checkout needs filled rates.
```

Parts 4 and 5 keep their numbers and files.
