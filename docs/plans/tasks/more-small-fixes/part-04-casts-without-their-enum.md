# Part 4: Casts without their enum

## Goal

A default's cast never names a type that is gone: it follows its enum's schema when that is renamed or deleted, and it is taken off when the enum becomes a list of values or a check. The last part: it marks the pull request ready.

## Read first

1. This plan's README and part 3's Handoff.
2. The files the Code section names.

## Known facts

- Part 1's `enum-casts.ts` and `enum_casts.rs` read the cast at the end of a default and write the enum's new name (`EnumTypeName` is a name with its schema's; none is the default schema). `enum.update` and `objects.paste` use them.
- `schema.update` can rename a schema and `schema.delete` takes it away (`schema_operations.rs`, `delete_objects.rs`, `delete_schema`, and the TypeScript twins); the enums' casts keep the old schema's name.
- A change of the dialect and an import of our own file in another dialect go through `dialect_conversion/change_dialect.rs` (`change-dialect.ts`); an enum becomes values on the column, or a check (SQLite, SQL Server), and `'pending'::core.order_status` stays as the default. The shared import case with MySQL shows it (`cases.json`).
- `develop` must have #913 (D3, D5).

## Code

Files: `operations/enum_casts.rs`, `schema_operations.rs`, `delete_objects.rs`, `dialect_conversion/change_dialect.rs` and their TypeScript twins with the tests; `packages/core-protocol/fixtures/` `import-our-files/cases.json` and `dialect-conversion/`; `CHANGELOG.md`; this README.

1. **`schema.update`** with a new name: for every enum of the schema, the defaults of the columns that use it go through part 1's function with the old and the new schema name, in the same undo step.
2. **`schema.delete`:** read first what happens to the schema's enums. If they stay without a schema, their casts lose it the same way; if they go, the columns that used them get what `delete_enum` gives them today, and a cast to the enum that is gone goes with it as in point 3. Write in Handoff which it is.
3. **Conversion:** when a column's enum becomes values or a check, a default that is a text with only this cast (`'pending'::core.order_status`) becomes the plain text `pending`, of the kind the document has for texts. An array's or any longer expression keeps its text and is listed as a default that did not convert, the way the conversion lists others today. A default whose cast names another type stays as it is.
4. **Tests**, the same cases in both cores: a renamed and a deleted schema with undo; the conversion from PostgreSQL to each other database, titles with `DB-14.1`; the import case with MySQL, title with `IM-11.4`. Check the exported SQL of one converted diagram for `::`.
5. **CHANGELOG**, Fixed: one line, joined with part 1's if that reads better.

## Steps

1. `git pull` on `fix/more-small-fixes`; `bun install` if `bun.lock` changed.
2. Follow the Code section.
3. Run the local checks the README names, then `cargo clean` when Rust changed.
4. Tick this part, rewrite Handoff, commit, push, wait for CI on the head commit and fix what this part broke.
5. Write the pull request description (test plan as plain bullets) and run `gh pr ready`.

## Done when

- No conversion from PostgreSQL leaves a cast to the diagram's own enum in a default the core could read.
- Every check on the head commit passes and the pull request is ready.

## Review before ending

- No em-dash characters; only the fixtures this part names changed.
- Tick this part in README Status and rewrite README Handoff.
