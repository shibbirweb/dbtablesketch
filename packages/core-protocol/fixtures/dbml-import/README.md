# DBML import fixtures

What the import of a DBML text gives (IM-09). Only the Rust core reads DBML.

- `crates/dbtablesketch-core/tests/dbml_import.rs` checks the native core
- `crates/dbtablesketch-wasm/tests/wasm-core.test.ts` checks that `dbml.wasm`
  gives the same

`cases.json` is written by hand: the name of each text, the dialect it is read
in (`null` for what the text names) and how many objects it has, counted in
the text. `<name>.json` is the parsed import: the objects, their layout, the
warnings, the blocks left out and the foreign keys to tables outside the text.

To add a case, write `<name>.dbml` and its line in `cases.json`, then run

```
WRITE_DBML_IMPORT_FIXTURES=1 cargo test -p dbtablesketch-core --test dbml_import
```

format the files and read what was written against the text. Foreign keys to
tables on the canvas are in `../import-links/cases.json`.
