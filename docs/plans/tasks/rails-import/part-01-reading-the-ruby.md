# Part 1: Reading the Ruby

## Goal

The text of a `schema.rb` becomes a list of calls with their arguments, blocks and lines, and text that cannot be read is refused with its line and column.

## Read first

1. This plan's README.
2. IM-10 in `docs/plans/acceptance/03-import-export.md` (`grep -n`).
3. Mastodon's file, the first 80 lines and every line that is not a `t.` column (`grep`).
4. The files the Code section names.

## Known facts

- Mastodon's file has 123 `create_table`, 166 `add_foreign_key`, 230 `t.index`, 2 `add_index`, 2 `create_view` with a `sql_definition: <<-SQL` text of several lines, and 1 `enable_extension`.
- The forms Rails writes: `create_table "name", id: :uuid, default: -> { "gen_random_uuid()" }, force: :cascade do |t|`, `t.string "acct", default: "", null: false`, `default: [], array: true`, `order: { created_at: :desc }`, `t.index ["a", "b"], name: "..."`, `t.index "lower((name)::text)"`, `primary_key: ["a", "b"]`, `create_enum "status", ["a", "b"]`.
- `Importer` has `detects` and `start`; a parse works in slices (`WorkSlice`) and reports progress. `CoreFailure` `parse_error` refuses an input.
- `dbml/` has a lexer with positions; its lines and columns are counted as the editor does. Look at how, before writing another way.

## Code

Files: new `ts-core/import/rails/` with `ruby-tokens.ts`, `ruby-calls.ts` and tests; new `crates/dbtablesketch-core/src/import/rails/` with `mod.rs`, `ruby_tokens.rs`, `ruby_calls.rs`, behind the `import` feature; `import/mod.rs` for the module line only; new shared fixture `packages/core-protocol/fixtures/rails-calls/`; this README. The registry stays as it is until part 3.

1. **Tokens**, each with its offset: names (`create_table`, `t.string` as name, dot, name, `ActiveRecord::Schema`, a trailing `?` or `!`), hash keys (`null:`, `"my key":`), symbols (`:uuid`, `:"a b"`), numbers (`2026_12_10`, negative, decimal), texts, `true`, `false`, `nil`, `do`, `end`, the brackets, `|`, `,`, `=>`, `->`, and the line's end. Comments go. A line goes on after a comma, an open bracket, a backslash, or before a line that starts with a dot.
   Texts: single quotes with `\\'` and `\\\\` only; double quotes with Ruby's escapes (`\\n`, `\\t`, `\\"`, `\\u00e9`, `\\u{1f600}`, `\\x41`); `%q()` and `%w[]`; the heredocs `<<SQL`, `<<-SQL`, `<<~SQL`, with quotes around the word too. `#{...}` in a text is a value nobody can know: it makes that argument `unknown`.
2. **Calls:** `{ receiver, name, arguments, options, block, line, column }`. `receiver` is the word before the dot or nothing; `arguments` the values without a key, `options` the pairs in order, both `key: value` and `:key => value`; parentheses around them or not; `block` the calls between `do |t|` and `end`, or braces, with its parameter's name.
   Values: text, symbol, number (its text kept, so `1.50` stays), boolean, nil, list, pairs, lambda with a text inside (`-> { "now()" }`), and `unknown` with its source text for anything else, up to the next comma or line's end on the same level.
3. **The shape around it:** `ActiveRecord::Schema[8.1].define(version: ...) do` with its `end`; also `ActiveRecord::Schema.define`. Other Ruby on that level (`require`, a constant, an `if` with its `end`) becomes one call named by its first word, with the lines it covers, so `do`, `if`, `unless`, `case`, `begin`, `def`, `class` and `module` each take their `end`, and an `if` after a call takes none.
4. **Refusals** (IM-10.7), `parse_error` with `line` and `column` in the details and in the message, one sentence for people: a `do` without its `end` (the place of the `do`), an `end` too many, a text or heredoc that never ends, a bracket that never closes.
5. **Limits:** nesting deeper than 100 is refused, not a stack overflow; time grows with the text (a 10 MB file of columns, and one of open brackets, in a test with a wide limit).
6. **Tests**, titles `IM-10.7 ...` for the refusals and plain ones for the rest, on the shared cases both cores read: every form above, `\\r\\n` lines, a byte order mark, letters outside ASCII before an error on the same line, an empty file. Mastodon's file from the prefetch folder is not in the repository yet: run both cores over it by hand and write the counts of its calls in Handoff.

## Steps

1. `git pull` on `feat/rails-import`; `bun install` if `bun.lock` changed.
2. Follow the Code section, TypeScript first, then Rust.
3. Run the local checks the README names, then `cargo clean` when Rust changed.
4. Tick this part, rewrite Handoff, commit, push, wait for CI on the head commit and fix what this part broke.

## Done when

- Both cores give the same calls for every shared case.
- Mastodon's file is read whole, with the counts of Known facts.
- Every check on the head commit passes.

## Review before ending

- No em-dash characters; SQL and our own files import as before.
- Tick this part in README Status and rewrite README Handoff.
