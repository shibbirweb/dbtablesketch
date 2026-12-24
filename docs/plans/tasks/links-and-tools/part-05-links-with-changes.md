# Part 5: Links with changes

## Goal

A link with changes opens a new diagram, and the pull request is ready (PG-04.3).

## Read first

1. This plan's README and part 4's Handoff.
2. PG-04.3, D22 in `docs/plans/04-decisions.md` and `apply` in `docs/plans/09-core-interface.md`.
3. The files the Code section names.

## Known facts

- `apply` runs a list of operations as one step (`editing/apply.rs`, `apply_as_one_step`) and rolls all of them back when one fails, with `details.op_index` counted from 0. The client gives the ids; the core refuses one that is taken.
- `paste_operations.rs` gives pasted objects new ids in a fixed order (`IdMap`) and keeps the references; the new ids come from the context, so tests have the same ones each time.
- **A link's ids are the writer's own and may look like names**: `{ "op": "table.add", "table": { "id": "users", "name": "users" } }`. Only fields that hold ids are changed (`id`, `ids`, every `*_id` and `*_ids`, and the keys of maps by id); a name, a comment or a default with the same text stays.
- `layout.auto` places tables and notes (CV-05.2), but it moves all of them: a table the link gives a position stays where it is, and only those without one are laid out. An import does this already for tables without positions (CV-06.3); look at how it leaves the others.
- `readDiagramLink` answers "wrong_link" for `patch`; `openDiagramLink` makes the draft and hands it to the editor.
- All JavaScript has about 4,700 bytes left of 580,000. The budget may be raised when it must be, after making the change small, with the numbers in Handoff.

## Code

Files: `crates/dbtablesketch-core/src/` (`editing/` or `operations/`: `link_patch.rs` new, its request), `docs/plans/09-core-interface.md`, `packages/core-protocol/` (types, a conformance check, `fixtures/link-patch/`), `features/diagram-links/` (`diagram-link.ts`, `open-diagram-link.ts`), `core-session.svelte.ts`, `CHANGELOG.md`.

1. **The request** `patch.apply`: `{ ops, label, snap_step? }` on an open diagram without objects, answered as `apply` answers. It checks the list, gives every object the operations make a new id, applies them as one step and lays out the tables and notes without a position, in that same step.
2. **Ids**: an operation that names an id no operation before it made fails, and so does one that makes an id twice; each with its `details.op_index`. An id the core makes itself (a check, an index part) is not the link's to name.
3. **Which operations**: those that add, update, move and lay out. `document.replace` and `objects.paste` carry whole documents with ids of their own and are refused with `invalid_request`; say so in `09-core-interface.md`.
4. **The link** (`#patch=`): the text must be JSON with one field `ops` that is a list with something in it; anything else says what is wrong in words. `?driver=` gives the dialect, MySQL without it, since there is no text to detect one from. A failing operation is told by its place counted from 1 and the core's reason, and opens nothing.
5. **The TypeScript core** answers `unsupported`, and the conformance suite skips the check there, as for `sql.format`.
6. **Tests**: the fixture of PG-04.3 (tables, columns, a relationship, a group, a sticky note, one table with a position and one without, ids that are also names) from the native core and the built module; each refusal; undo takes the whole step back; the same link opened twice shares no id. End to end in `diagram-links.spec.ts` and on the server build: the link opens, a wrong operation says its number, nothing is stored before Save.
7. **CHANGELOG**: read the lines parts 1 to 4 wrote and add links with changes to the line on links; all of them are under Unreleased.

## Steps

1. `git pull` on `feat/links-and-tools`; `bun install` if `bun.lock` changed.
2. Follow the Code section.
3. Run the local checks the README names, then `cargo clean` when Rust changed.
4. Tick this part, rewrite Handoff, commit, push, wait for CI on the head commit and fix what this part broke.
5. Write the pull request description (test plan as plain bullets, the criteria now tested) and run `gh pr ready`.

## Done when

- PG-04.3 has its tests.
- Every criterion of the README but PG-04.4's signed-out half is tested.
- Every check on the head commit passes.

## Review before ending

- No em-dash characters.
- `gh pr ready` ran after the checks passed.
- Tick this part in README Status and rewrite README Handoff.
