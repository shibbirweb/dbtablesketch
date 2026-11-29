# File format and upgrades (CR-06, #255)

**Last updated:** 2026-11-30

| | |
| --- | --- |
| **Worktree** | `worktrees/file-format` |
| **Branch** | `feat/file-format` |
| **Owned folders** | `packages/file-format/` (package, `schema/`, `fixtures/`); the File format sections of `docs/plans/06-data-model.md` and `docs/plans/10-architecture.md` |
| **Pull request** | none yet |
| **Status** | in review |

Decided in the plan docs first: the JSON Schema and fixtures are
language-neutral files in `packages/file-format/schema/` and
`packages/file-format/fixtures/`; the TypeScript package reads, upgrades,
validates and writes files in Phase 1 (temporary core and app), and the
Rust core's `format/` module follows in Phase 1b against the same files.
Additive protocol changes: `open` returns `read_only` (09-core-interface.md,
`requests.ts`), and the `Layout` type gains `relationships` (line bend points,
already in 06-data-model.md).

## Next up

1. Open the pull request into `develop`; the adviser merges it once every
   check is green.
2. Once CI is green, tick CR-06.1 to CR-06.3 with the pull request number,
   run `bun scripts/roadmap/sync.ts` and commit the updated
   `roadmap-issue-numbers.json`.
3. Later (CR-02): the temporary TypeScript core uses `readDiagramFile` for
   `open` and `writeDiagramFile` for `serialize`, and refuses editing while
   `read_only`.

## Update log

- 2026-11-30: File format decided in 06-data-model.md, 09-core-interface.md
  (`open` returns `read_only`) and 10-architecture.md.
- 2026-11-30: `packages/file-format` added with the JSON Schema, fixtures,
  reader, upgrade steps registry, writer and file names; tests for CR-06.1
  to CR-06.3.
- 2026-11-30: Merged develop; relationship layout entries follow its new
  `bend: { dx, dy }` (schema, `Layout` type, every-field fixture).
