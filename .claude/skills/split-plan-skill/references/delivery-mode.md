# Delivery mode: one branch, a model per part, Code written just in time

For plans whose output is code committed to version control. A plan is in delivery mode
when its README's "How to start a part" names this file. Every role in such a plan reads
this file next to its own: the planner after `planning.md`, the advisor after `advisor.md`,
a runner after `running-a-part.md` (all next to this file). Plans that do not name it never
open it, so the mode costs them nothing.

## What the mode adds, and why

1. **One branch per plan.** Every part commits to it, so the main line never gets a
   half-done task.
2. **A Model column.** A cheaper model runs the mechanical parts, the strongest model the
   subtle ones, so the plan costs less without lowering quality where it matters.
3. **A `## Code` section in every part file**, written by the advisor just before the part
   starts. The runner types and tests; it decides nothing about naming, structure or style.
4. **The plan is archived when done, not deleted.** Decisions and Handoff record why the code
   is the way it is, which a later reader cannot get from the diff.

### Sync with a hosted remote (optional)

Only when the person wants the plan kept in sync with their code host and tracker (for
example GitHub, GitLab or a similar service). Ask at plan time; without a yes, the plan
stays local and every "with sync" step below is skipped.

5. **One draft pull request per plan**, opened at plan time; the last part marks it ready.
6. **CI, as often as the person chooses** (Base row CI). CI minutes can cost money, on private
   repositories especially, so the default is **last part**: every part runs the local
   checks and commits locally, and only the last part pushes and waits for CI, one run per
   plan. With **every part**, each part pushes, waits for CI and fixes what it broke in its
   own session, which still has the context; failures surface early, at one CI run per
   part. With **none**, nothing waits for CI.
7. **An Issue column.** Each part is an issue in the tracker (a sub-issue of the task's issue
   where the tracker has them), closed by the advisor once it has checked the part, so
   progress shows in the tracker as well as in Status. Leave the column out when the
   person wants the pull request but not the issues.

| Capability | When you have it | When you do not |
|---|---|---|
| Pick the model for a new session | Start each part on its Model. | Start on the default model; Model stays a recommendation for the person. |
| Push and open a pull request (sync) | Draft pull request at plan time. | Keep the plan local; the person pushes at the end. |
| Read CI results for a commit (sync) | Wait for CI when the CI row says so. | Run the project's checks locally and write "CI not checked" in Handoff. |
| Create issues in the tracker (sync) | One issue per part, under the task's issue. | Leave out the Issue column; Status is the tracker. |

## Approvals, once, at plan time

The base skill pauses before every commit; in this mode every part commits. So the planner
asks once, before writing the plan: the branch name, that parts may commit to it, and
whether to sync. With sync, also that parts may push to that branch only, how often CI runs
(last part, every part or none; say that every part costs one CI run each), and that the
advisor may open the draft pull request and create the part issues. Record the answers as
a dated Decision. Merging, pushing anywhere else and writing to any other system still
pause, unless the person grants them too (record that as well).

## For the planner

On top of `planning.md`. Copy the blocks from `assets/delivery-readme-additions.md` and
`assets/delivery-part-additions.md` in the skill folder.

1. **Base** gets a Branch row (name, and the commit it starts from) and a Commits row (the
   project's commit format). With sync, also Pull request, CI (last part, every part or
   none) and Issues rows. Every part starts from the plan branch.
2. **Rules for every part** add: commit only to the plan branch, never merge, never rewrite
   history; the local checks to run before committing. With sync: push only to the plan
   branch, which parts push and wait for CI (the CI row), never close or edit part issues.
3. **Shared result files** is usually "None: the output is the code and its tests."
4. **Parts** has the columns Part, File, Model, Output; with issues, an Issue column after
   Model. Create the issues once the table is final, titled `<task-id> part N: <title>`.
5. **Every part file has `## Code`** between Known facts and Steps. Write part 1's Code now,
   from the code as it stands. Later parts get the placeholder line
   `To be written just before this part starts.` and their usual Goal, Steps and Done when.
6. **The last part** runs every check. With sync, it pushes, waits for CI unless the CI row
   says none, writes the pull request description and marks the pull request ready.
7. Validate, then commit the plan folder as the branch's first commit. With sync, push it,
   open the draft pull request and put its number in Base.
   That push may start a CI run of its own; when CI is costly, the person may prefer the
   last part to open the pull request instead (Pull request row: "opened by the last part").

### Choosing the Model

- The cheaper model only for mechanical parts: exact steps, a Code section that leaves no
  name or structure open, and a checkable Done when. For example tests written from listed
  steps, a rename or a move, a list of types, wiring a finished component.
- The strongest model for behavior that must match a reference, performance, concurrency,
  anything that needs judgment, and for the advisor itself (planning, Code sections,
  checks).
- Record the split as a Decision. A cheaper part that fails its check twice runs again on
  the strongest model instead of a third try.

### Writing a Code section

- The exact files to create or change.
- Every new name: files, functions, parameters, fields, styles, test titles.
- Pseudocode, or the code itself, for the logic.
- The existing pattern to copy, with `path:line`.

Write it from the code as the earlier parts left it, with targeted searches and line ranges
rather than whole files. A Code section written at plan time goes stale as soon as an
earlier part renames something, which is why only part 1's is written then.

## For the advisor

On top of `advisor.md`.

Before each part:

1. With CI on every part, pull the plan branch. Write the part's Code section and refresh
   its Known facts.
2. Validate. The validator fails while the next unticked part's Code is still the
   placeholder.
3. Commit the part file (with CI on every part, push it). Never commit while a part session
   runs: two writers on one branch conflict.
4. Start the part on its Model. Add to the brief: also follow `delivery-mode.md`, For a
   runner; commit only to `<branch>`; never merge. With CI on every part: push only to
   `<branch>`, wait for CI and fix what you broke.

Checks, added to `advisor.md` step 5:

- [ ] The part's commits are on the plan branch (on the remote when the part pushed), with
  Status and Handoff in them.
- [ ] The local checks the Rules name pass on the branch. When the part waited for CI: CI on
  the head commit passed, or Handoff names each failure the part did not cause.

Then:

- A failure the part caused goes back to the same session. A lost CI runner or a known flaky
  test is re-run without starting any session.
- With issues, when the part passes, close its issue with a comment: the end report line,
  the head commit and the check results.
- After the last part, check every check it ran, CI's slow and security ones too. Merge only
  with the person's standing permission, otherwise pause and ask. With sync, merge only the
  commit you checked (most hosts can refuse a merge when the head has moved), with the
  merge method the project uses.
- Archive the plan: move the folder to `archive/<task-id>/` next to the plan folders (or
  the project's own archive folder), add a line to its index if there is one, and commit
  it the way the project takes changes. Then remove the plan branch.

Add to the pause list: a merge without standing permission; with sync, a CI failure no part
caused that a re-run does not clear, or the branch conflicting with the main line.

## For a runner

On top of `running-a-part.md`:

1. Before its step 1, check out the plan branch and stay on it (with CI on every part, pull
   it first). Reinstall dependencies if the lock file changed.
2. Follow the Code section as written: its files, names and structure. Fix only what fails
   (a moved line, a typo), keep the names, and say so in Handoff. When the Code cannot work
   as written, stop with `Part <id> blocked: <what does not work>` rather than redesign.
3. Run the local checks the Rules name for what you changed.
4. After ticking Status and rewriting Handoff, commit with them in the same commit. Push to
   the plan branch only when the CI row is every part, or this is the last part with sync.
5. When you pushed and the CI row is not none, wait for CI on that commit. Read the log of
   each failing job, fix what this part broke and push again, in this session. A failure this part did not cause goes into
   Handoff with the job's name and why, and does not block the part.
6. The last part runs every check. With sync, it also writes the pull request description
   and marks the pull request ready.
7. Never merge, never commit to another branch, never rewrite history, never close or edit
   part issues.

Manual mode (no advisor): before step 1, write your own Code section (For the advisor,
Before each part, steps 1 to 3), then do the part. With issues, close your own part's issue
once its checks pass, with the end report line and the commit, since nobody else checks it.
