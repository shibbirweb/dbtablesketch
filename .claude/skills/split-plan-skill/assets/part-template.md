<!--
split-plan-skill part template. Copy to <plan folder>/part-NN-<slug>.md and replace every <placeholder>.
Delete the example lines once real ones are in, and delete this comment.

Required headings, in this order (validate_plan.js matches the text, case-insensitive):
  # Part <n>: <title>
  ## Goal
  ## Read first
  ## Known facts           ("None yet." is allowed)
  ## Steps                 (a numbered list, at least one step)
  ## Done when             (a list, at least one condition)
  ## Review before ending
-->

# Part <n>: <title>

## Goal

<One or two sentences: the output of this part, and what is left to later parts.>
Example: Every place in the app that reads, stores or shows a price, one row each in `touchpoints.md`. Fixes come in parts 3 to 5.

## Read first

- `README.md` (rules, base, the formats this part writes).
- <Only the result files or source files this part needs.>
- Example: `touchpoints.md` rows from part 1.

## Known facts

- <Fact, with `path:line` or commit id, and the date it was checked.>
- Example: prices are stored as floats in `products.price` (`db/schema.sql:42`, checked 2026-01-15).

## Steps

1. <A concrete action, with the command or search to run.>
2. Example: Search the base branch for price fields: `git grep -n "price" origin/main -- src`.
3. <Mark a clean stop point if the part may need two sessions.>
   Example: Clean stop point: after the rows for the catalog module are written.

## Done when

- <A checkable condition.>
- Example: every search hit from step 2 is a row or a listed "not a touchpoint", and the counts at the top of `touchpoints.md` add up.

## Review before ending

- <Spot check: re-read a few results against the source.>
- Example: pick 5 random rows and confirm the quoted line at `path:line`.
- Tick this part in README Status and rewrite README Handoff.
