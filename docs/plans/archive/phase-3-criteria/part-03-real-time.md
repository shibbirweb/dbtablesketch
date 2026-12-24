# Part 3: Real-time

## Goal

Editing together is specified down to what happens when two people change one thing, and how the core, history and saves live with it.

## Read first

1. This plan's README and part 2's Handoff.
2. RT in `docs/plans/02-feature-inventory.md` (`grep -n`), SPIKE-05 and D3 in `docs/plans/04-decisions.md`, the Yjs note in `docs/plans/06-data-model.md`.
3. DM-03, DM-07 and VH in `docs/plans/acceptance/02-diagrams-and-storage.md`, CM-03 and CM-04 in `04-code-mode.md`.
4. The files the Code section names.

## Known facts

- The Rust core holds the document and applies operations with undo steps; the server runs the same core; saves carry a revision and a conflict is refused (SV-06).
- Two ways are open: a Yjs document (`yrs`) that the core is built from, or operations sent to the server, ordered there and applied by the same core everywhere. Code mode's text, undo of only one's own steps, validation and offline work weigh differently in each.
- Code mode is about to be merged (#1005, branch `feat/code-mode`, contract in its `docs/plans/09-core-interface.md`, Code mode): the document keeps a DBML text beside the schema; an edit of the text is one operation on the schema, a change of the schema becomes edits of the text, and undo moves both. Two people, one typing and one drawing, is the case to work through.
- The core's operations have undo steps with their inverse, ids made by the client, and the same result in both cores for the same input; the server holds the Rust core already (`dbtablesketch-core`), and `document_diff` compares two documents by id.
- The laptop and CI measure 2,000 tables at 1 to 4 MB a document: say what goes over the wire for one change and for joining.
- Who may do what follows D24: a level can end while a person is connected, and a viewer receives and never sends.
- Begin with the check runs of the branch's newest commit (the handover after `851cce9c`; its push cancels the run of the one before).

## Code

Files: `docs/plans/acceptance/05-sharing-teams.md`, `docs/plans/04-decisions.md`, `09-core-interface.md`, `10-architecture.md`, `06-data-model.md`.

1. **The comparison** of both ways against what the app has, with a recommendation; what a short spike has to measure is a criterion of the building task, not of this one.
2. **RT-01**: what a second person sees and how fast, conflicts by kind of change, undo of one's own steps, leaving and coming back, a server that restarts, two servers, the limits.
3. **Autosave and versions** while several people edit (DM-03, VH).
4. **RT-02**: cursors, selections, who is here, on the canvas and in the code.

## Steps

1. `git pull` on `docs/phase-3-criteria`; `bun install` if `bun.lock` changed.
2. Follow the Code section.
3. Run the local checks the README names, then `cargo clean` when Rust changed.
4. Tick this part, rewrite Handoff, commit, push, wait for CI on the head commit and fix what this part broke.

## Done when

- RT-01 and RT-02 have criteria, and D-numbered decisions say how changes meet.
- Every check on the head commit passes.

## Review before ending

- No em-dash characters.
- Every conflict has one named outcome in which nobody's work vanishes without a word.
- Tick this part in README Status and rewrite README Handoff.
