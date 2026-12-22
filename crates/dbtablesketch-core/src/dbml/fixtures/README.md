# DBML fixtures

Texts the DBML parser's tests read (`../syntax_tests.rs` and the tests of the
later layers). Every file is kept byte for byte: `.gitattributes` turns line
end changes off here.

- One construct per file, written for the `dbml-rs` spike (#308) from the
  examples in the DBML specification. Files named `invalid-...` are broken on
  purpose.
- `names-in-other-scripts.dbml` was written for the parser (#291): bare names
  in several scripts, with accents as one character and as two.
- Three more were written for the grammar (#875): `header-forms.dbml` (a brace
  on the next line, keywords in any case, settings over several lines, columns
  named like a keyword), `later-blocks.dbml` (the constructs the app keeps but
  does not read yet) and `invalid-three-broken-blocks.dbml` (three mistakes
  with a sound block after each).
- Five more were written for the errors in plain words (#878):
  `invalid-ref-missing-table.dbml`, `invalid-duplicate-table.dbml`,
  `invalid-duplicate-column.dbml`, `invalid-unclosed-string.dbml` and
  `invalid-stray-character.dbml`. `../diagnostics_tests.rs` has what each
  `invalid-...` file reports.
- `documents/` holds what every fixture that is not `invalid-...`, and three of
  `dbml-core/`, maps to (`../mapping_tests.rs`, #876 and #877), named after it,
  with types read for PostgreSQL: the schema, or `{ project, schema }` when the
  text has a `Project` block. `WRITE_DBML_DOCUMENTS=1
  cargo test -p dbtablesketch-core dbml::mapping_tests` writes them again: read
  each changed file against its DBML before committing it.
- `dbml-core/` holds cases from `@dbml/core`'s own tests, with their sources
  and license in its README.
- The spike's `every-branch-schema.dbml` is not here: it equals
  `../every-branch-schema.dbml`, our writer's output, which the tests read
  instead.
