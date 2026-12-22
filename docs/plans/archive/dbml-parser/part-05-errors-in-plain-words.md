# Part 5: Errors in plain words

## Goal

Every error has a text range and a message people understand, only what the model cannot hold is an error, and Phase 5 constructs give a notice (CM-05.1, CM-05.3, the core half of CM-05.6).

## Read first

1. This plan's README and part 4's Handoff.
2. `docs/plans/acceptance/04-code-mode.md`, CM-05.1 to CM-05.3, CM-05.6 and CM-03.8 (`grep -n`).
3. The files the Code section names.

## Known facts

- `dbml.diagnostics` sends `{ errors: [{ from, to, message }] }` (`docs/plans/09-core-interface.md`; `DbmlDiagnostic` in `protocol/event_types.rs`); the editor counts in UTF-16 units, the tree in bytes. The protocol does not change in this plan (D3), so notices wait there for the task that sends them.
- The grammar gives `SyntaxProblem { range, kind }` with 16 kinds (`parser/mod.rs`), at most one per line. The mapping leaves things out without a word; the README's Handoff, For part 5, lists all of them with the functions.
- `later-blocks.dbml` holds each Phase 5 form: `Table orders [owner: 'data-team', sla_hours: 24]` are custom properties, so a setting with an unknown name and a value is one of them, while `[pk, shiny]` is a mistake.
- What `dbml-rs`'s checker refused though it is valid (the spike's Coverage): an alias in a `Ref`, `default` text on a `varchar` without a length, `default: null` on a column without `null`, several column checks, two expression indexes, a `[pk]` index on a `pk` column, `unique` with `type`, an enum type without its schema, a default that is none of the enum's values, referenced columns of different types.

## Code

Files, in `crates/dbtablesketch-core/src/dbml/`: new folder `diagnostics/` with `mod.rs` (what is reported, positions, order), `messages.rs` (every sentence) and `settings_check.rs`; `mapping/` (problems beside what is made); new `diagnostics_tests.rs`; new fixtures `invalid-*.dbml`; `mod.rs`; this README.

1. **What it gives.** `pub fn diagnose(source: &str, parsed: &ParsedText, mapped: &MappedText, dialect: Dialect) -> Vec<Diagnostic>`, in the order of the text. `Diagnostic { from, to, severity, message }`, `severity` being `Error` or `Notice`, `from` and `to` in UTF-16 units. `line_and_column(source, from)` counts from 1, columns in UTF-16 units too. Turn all byte positions into units in one walk over the text. A `\r\n` is one line end.
2. **Problems of the mapping.** `MappedText` gets `problems: Vec<MappingProblem>`, each a `TextRange` and a `MappingProblemKind` that carries the names its sentence needs. Change the functions that give only an `Option` where a link, member, record or index part is left out, so the reason and the node reach `problems`. The range is the smallest text that is wrong: the one name in an endpoint, the one value in a row. `map_to_schema` maps exactly as before: no expected document changes.
3. **Settings** (`settings_check.rs`): a table, in one place, of which settings each node takes and what value each wants (none, a text, an expression, a color, a default, an action, an index type, a relationship). For every `Setting` of the tree: a name the table does not have, without a value, is an error; with a value it is a custom property (a notice). A known one with a missing or wrong value is an error. `dep`, `inactive` and `example` are Phase 5: notices.
4. **Errors**, one sentence each, in `messages.rs`. They say what is wrong and, where it helps, what to write; a name stands in quotes as written; never a word of the grammar ("token", "identifier", "endpoint", "node"), never a kind's name:
   - Syntax, one per `ProblemKind`. `Table users has no closing }.`; `This text has no closing quote.` (with the quote that opened it); `Column "email" needs a type, for example "email text".`; `This line cannot be read.`; `"Tabel" is no block DBML knows. Did you mean "Table"?` (the suggestion when one edit or swap away from a keyword, else the list of blocks).
   - `There is no table "posts".`, `Table "users" has no column "emial".`, for relationships, indexes, records and groups. With one name one edit away, it is suggested.
   - `Table "users" is already defined on line 3.`, for tables, enums, columns of a table, values of an enum, groups and aliases (an alias that is a table's name too).
   - `The two sides of this relationship have 2 and 1 columns; they need the same number.`; `"cascde" is no action. Use cascade, restrict, set null, set default or no action.`; `"#12345" is no color. Use 3 or 6 hex digits, for example #3498DB.`; `This number is too large.`; `A name cannot be empty.`; a default that is a bare word (the sentence says to put a text in quotes or SQL in backticks, and shows the word in both); more values in a row than columns; a second `Project`; records without a table or without columns at the top.
5. **Notices:**
   - Phase 5 (CM-05.6): `Not shown on the diagram yet` on each `LaterBlock` (its first line), `PartialInjection`, custom property and Phase 5 setting. A `Property` line other than the project's `database_type` too.
   - `This diagram is MySQL. Change the dialect in Diagram settings.` on a `database_type` that is not the diagram's dialect (CM-03.8). Compare without case, spaces and signs, and take the usual names (`postgres`, `mssql`, `SQL Server`).
   - A table that an earlier group has (D19), a link written before, with its line (D18), and a sticky note's color (`Sticky note colors are not read from the code yet.`, D20).
6. **No error** for what the model holds: the list in Known facts, one table named by its alias, a short row in records, a setting named twice, a table without columns.
7. **One mistake, one message** (D23): `no table` and `no column` are held back while the text has a syntax problem, since the missing thing may stand in the broken line; every other problem is dropped only when it is on a line that has a syntax problem.
   Fix what the README's Handoff notes on the grammar: an item right after a `[` that never closes, on a line of its own, gives two problems for one mistake.
8. **Tests** in `diagnostics_tests.rs`:
   - `// AC: CM-05.1`: a table of fixtures, each with its whole list of `(line, column, severity, message)`: the criterion's eight, one more per error of point 4. The criterion's eight are files (`invalid-missing-brace` and the like; write those that are missing, with the README's lines), the others may be small texts.
   - `// AC: CM-05.2`: the three broken blocks give three errors.
   - `// AC: CM-05.3`: one text per entry of Known facts' last bullet has no diagnostic.
   - `// AC: CM-05.6`: `later-blocks.dbml` gives only notices, each on its line, and its table and enum map. `// AC: CM-03.8` for the dialect.
   - Every valid fixture gives no error; `every-branch-schema.dbml` gives exactly the two about `"c-gone"`.
   - No message of any test above holds a forbidden word of point 4 or the name of a `SyntaxKind` or a problem kind (the test lists them from `ALL_KINDS`).
   - Positions after letters of two, three and four bytes and after `\r\n`.
   - Every prefix of the fixtures, and the random texts of `syntax_tests.rs`, give diagnostics whose ranges lie in the text, `from` before or at `to`, without a panic.
   - 2,000 tables that all name a missing table end in a time that shows no quadratic search (the suggestion looks at names of like length only, and gives up past a fixed number of names).
9. `mod.rs`: the dead code allowance for `problems` and `SyntaxProblem` goes; `diagnose` gets one. No CHANGELOG line.

## Steps

1. `git pull` on `feat/dbml-parser`; `bun install` if `bun.lock` changed.
2. Follow the Code section, tests beside the code they prove.
3. Run the local checks the README names, then `cargo clean`.
4. Tick this part, rewrite Handoff, commit, push, wait for CI on the head commit and fix what this part broke.

## Done when

- Every invalid fixture gives its expected message, line and column, and none names a token or grammar kind.
- The valid DBML the spike's checker refused reads with no error.
- Every check on the head commit passes (see the rule on macOS).

## Review before ending

- No em-dash characters, no `unwrap` or index a text could make fail.
- Tick this part in README Status and rewrite README Handoff.
