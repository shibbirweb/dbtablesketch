# Cases from `@dbml/core`'s tests

- Source: the test inputs of https://github.com/holistics/dbml at commit
  `15bd570036fc17ca22219fe25434831f03c62c94` (2026-12-15).
- License: Apache-2.0, Copyright 2019 Holistics Software Pte Ltd., in
  `LICENSE.txt`.
- Changes: the files are renamed after what they cover; their contents are
  the originals byte for byte, Windows line ends included.

`parse` below is `packages/dbml-parse/__tests__/snapshots`.

| File | Source | Covers |
| --- | --- | --- |
| `comments-in-odd-places.dbml` | `parse/interpreter/input/comment.in.dbml` | Comments between, inside and after every kind of block |
| `dependency-pipeline.dbml` | `packages/dbml-core/__tests__/examples/normalized_model/dep_pipeline.in.dbml` | A long file with groups, tables and `Dep` blocks |
| `escape-sequences.dbml` | `parse/lexer/input/valid_escape_sequence.in.dbml` | Escapes in every string form |
| `general-schema.dbml` | `parse/interpreter/input/general_schema.in.dbml` | A whole schema |
| `names-starting-with-digits.dbml` | `parse/lexer/input/identifiers_starting_with_digits.in.dbml` | `3a`, `3a.4a` and numbers run into letters |
| `numbers-windows.dbml` | `parse/lexer/input/number.in.dbml` | Whole, fraction and malformed numbers, Windows line ends |
| `project-with-every-block.dbml` | `parse/interpreter/input/project.in.dbml` | A project with a long note, and quoted names |
| `signed-numbers.dbml` | `parse/interpreter/input/negative_number.in.dbml` | Runs of signs before numbers |
| `strings-closed-and-unclosed-windows.dbml` | `parse/lexer/input/strings.in.dbml` | Strings with and without their end, Windows line ends |
| `trailing-comments-windows.dbml` | `parse/parser/input/trailing_comments.in.dbml` | Comments after index lines, no last line end, Windows line ends |
| `undocumented-syntax.dbml` | `parse/interpreter/input/old_undocumented_syntax.in.dbml` | Older forms that are still read |
