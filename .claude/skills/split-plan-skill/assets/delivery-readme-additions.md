<!--
split-plan-skill delivery mode: additions to readme-template.md (references/delivery-mode.md).
Start from readme-template.md, then add or replace the blocks below under the heading each one names.
Lines marked (sync) are only for a plan kept in sync with a hosted remote and tracker; leave them out otherwise.
Replace every <placeholder>, keep the headings of readme-template.md, and delete this comment.

validate_plan.js treats a README that names references/delivery-mode.md as a delivery plan and also checks:
  Base                     a row starting "Branch"
  Parts                    a Model column, filled in every row; an Issue column, if there is one, filled in every row
  every part file          "## Code" between "## Known facts" and "## Steps"
  the next unticked part   a Code section that is not the placeholder
-->

## How to start a part

Add after the numbered list:

This plan runs in delivery mode: every session also follows `<skill dir>/references/delivery-mode.md`, the section for its role.

## Base

Add these rows to the table:

| Branch | `<branch>` from `<main line>` at `<commit>`; every part starts from it | <date> |
| Commits | `<the project's commit format>` | <date> |
| Pull request | <number> (draft; the last part marks it ready) (sync) | <date> |
| CI | last part (default) / every part / none (sync) | <date> |
| Issues | task <number>; parts <numbers> (sync, with issues) | <date> |

## Rules for every part

Add:

- Commit only to `<branch>`. Never merge, never rewrite history.
- Before committing, run `<the project's local checks>`.
- (sync) Push only to `<branch>`, and only as the CI row says; after a push that runs CI, wait for it and fix what this part broke.
- (sync, with issues) Never close or edit the part issues; the advisor closes each one once it has checked the part.

## Shared result files

None: the output is the code and its tests. Handoff carries what the next part needs.

## Parts

Replace the table with (leave out the Issue column without issues):

| Part | File | Model | Issue | Output |
|---|---|---|---|---|
| 1 | `part-01-<slug>.md` | <model> | <issue> | <what this part produces> |
| Example: 2 | `part-02-data-model.md` | <cheaper model> | #102 | Currency columns and the rates table, with migrations |

## Decisions

Add, with the next free ids:

- D<n> (<date>): the person approved commits to `<branch>` by every part<, and with sync: pushes to it, CI on <the last part / every part / no part>, the draft pull request and the part issues>; merging still asks. Reason: delivery mode.
- D<n> (<date>): parts <ids> run on <cheaper model>, the rest on <strongest model>. Reason: <why those parts are mechanical>.
