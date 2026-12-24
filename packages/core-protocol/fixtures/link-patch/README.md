# Links with changes

`blog.link.json` is what the text of a `#patch=` link holds (PG-04.3,
`docs/plans/09-core-interface.md`, `patch.apply`): tables, columns, a
relationship, a group and a sticky note, whose ids are also names, comments
and values. One table has a position; the other and the note have none.
Applied with `snap_step` 12 to a new MySQL diagram it must give exactly
`blog.diagram.json`: the diagram's `schema` and `layout`, with the new ids
replaced by `id-1`, `id-2` and on in the order the schema holds them.

- Rust: `crates/dbtablesketch-core/tests/link_patch_fixtures.rs`
- WebAssembly: `apps/web/src/lib/features/diagram-links/open-diagram-link.test.ts`

To change it, write the diagram again and read what changed before
committing:

```sh
WRITE_LINK_PATCH_FIXTURES=1 cargo test -p dbtablesketch-core --test link_patch_fixtures
```
