# File format and upgrades (CR-06, #255)

**Last updated:** 2026-11-30

| | |
| --- | --- |
| **Worktree** | `worktrees/file-format` |
| **Branch** | `feat/file-format` |
| **Owned folders** | `packages/file-format/` (package, `schema/`, `fixtures/`); the File format sections of `docs/plans/06-data-model.md` and `docs/plans/10-architecture.md` |
| **Pull request** | #333 |
| **Status** | ready to merge |

Decided in the plan docs first: the JSON Schema and fixtures are
language-neutral files in `packages/file-format/schema/` and
`packages/file-format/fixtures/`; the TypeScript package reads, upgrades,
validates and writes files in Phase 1 (temporary core and app), and the
Rust core's `format/` module follows in Phase 1b against the same files.
Additive protocol changes: `open` returns `read_only` (09-core-interface.md,
`requests.ts`), and the `Layout` type gains `relationships` (line bend points,
already in 06-data-model.md).

## Next up

1. The adviser merges #333 once every check (CodeQL included) is green on
   the head.
2. Later (CR-02 and PG-09.4): the temporary TypeScript core uses
   `readDiagramFile` for `open` and `writeDiagramFile` for `serialize`, and
   refuses `apply`, `undo`, `redo`, `import.apply` and `serialize` while
   `read_only`. That enforcement test lands with PG-09.4 (adviser
   2026-11-30); CR-06.3 covers the format layer. CR-06 becomes Accepted
   once it works in static mode (Definition of Done 2).

## Update log

- 2026-11-30: File format decided in 06-data-model.md, 09-core-interface.md
  (`open` returns `read_only`) and 10-architecture.md.
- 2026-11-30: `packages/file-format` added with the JSON Schema, fixtures,
  reader, upgrade steps registry, writer and file names; tests for CR-06.1
  to CR-06.3.
- 2026-11-30: Merged develop; relationship layout entries follow its new
  `bend: { dx, dy }` (schema, `Layout` type, every-field fixture).
- 2026-11-30: File names are trimmed with plain loops instead of a regular
  expression (CodeQL polynomial ReDoS alert on #333); whitespace runs become
  one space.
- 2026-11-30: CI green on 3f10359 (CodeQL included); CR-06.1 to CR-06.3
  ticked with (#333), CR-06 In progress, roadmap synced (#255 body).
