# DBML fixtures

Texts the DBML parser's tests read (`../syntax_tests.rs` and the tests of the
later layers). Every file is kept byte for byte: `.gitattributes` turns line
end changes off here.

- One construct per file, written for the `dbml-rs` spike (#308) from the
  examples in the DBML specification. Files named `invalid-...` are broken on
  purpose.
- `names-in-other-scripts.dbml` was written for the parser (#291): bare names
  in several scripts, with accents as one character and as two.
- `dbml-core/` holds cases from `@dbml/core`'s own tests, with their sources
  and license in its README.
- The spike's `every-branch-schema.dbml` is not here: it equals
  `../every-branch-schema.dbml`, our writer's output, which the tests read
  instead.
