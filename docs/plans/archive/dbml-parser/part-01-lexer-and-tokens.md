# Part 1: The lexer and the lossless tree's tokens

## Goal

Every byte of a DBML text is a token, and a tree built of them gives the text back, for the spike's fixtures and for every prefix of them (the token half of CM-03.1). The grammar comes in part 2.

## Read first

1. This plan's README.
2. `docs/plans/acceptance/04-code-mode.md`, CM-03.1 only.
3. `docs/plans/archive/dbml-rs-spike/findings.md`, The parser's shape, points 1 and 2 only.
4. The spike's lexer: `git show origin/spike/dbml-rs-spike:spikes/dbml-rs/wasm-size/src/lossless_tokens.rs`.
5. `crates/dbtablesketch-core/Cargo.toml`, `src/dbml/mod.rs`, `src/dbml/tests.rs`, `scripts/ci/exact-crate-pins.ts` and its test.

## Known facts

- The spike branch is never merged; its 56 fixtures are in `spikes/dbml-rs/fixtures/` there, 53 valid and 3 named `invalid-...`.
- The spike's `kind_from_raw` uses `transmute`; the workspace forbids unsafe code.
- The spike's lexer leaves an unclosed string or block comment to `Unknown` tokens byte by byte, and its number has no sign.
- DBML keywords are case-insensitive and also valid names, so they stay identifiers in the lexer.
- `logos` 0.16.2 and `rowan` 0.17.0 are MIT OR Apache-2.0; `scripts/ci/crate-licenses.ts` checks the whole graph.

## Code

Files: `crates/dbtablesketch-core/Cargo.toml`, `Cargo.lock`; new `crates/dbtablesketch-core/src/dbml/syntax_kind.rs`, `lexer.rs`, `syntax_tree.rs`, `syntax_tests.rs` and the folder `fixtures/`; `dbml/mod.rs`; `scripts/ci/exact-crate-pins.ts` and `exact-crate-pins.test.ts`; this README.

1. Dependencies: `logos = "=0.16.2"` and `rowan = "=0.17.0"`, always built (the parser lives in `core.wasm`, D11), each with a comment saying why it is pinned, and two entries in `exactlyPinnedCrates` ("code mode's lexer (D15); its upgrades can change what a text reads as", the tree likewise). Check that the unsafe-code lint accepts what the `logos` derive generates; if it does not, look for its forbid-unsafe feature before anything else.
2. `syntax_kind.rs`: `#[repr(u16)] pub enum SyntaxKind`, tokens first, then nodes. Tokens: `Whitespace` (spaces, tabs, carriage returns), `Newline` (each `\n` its own token, since recovery and comments go by line), `LineComment`, `BlockComment`, `Identifier`, `QuotedIdentifier`, `SingleQuotedString`, `MultiLineString`, `Expression`, `Number`, `HexColor`, the brackets and punctuation, `LessThan`, `GreaterThan`, `ManyToMany`, `Minus`, `Plus`, `QuestionMark`, `Tilde` and `At` (Phase 5 syntax that must stay readable), `Unterminated` and `Unknown`. Nodes: `Root` for now; part 2 adds the rest. `const ALL_KINDS: &[SyntaxKind]` in order, with a test that each entry's number is its position, and a safe `from_raw(raw: u16) -> SyntaxKind` through it that gives `Unknown` for a number it does not have.
3. `lexer.rs`: `pub struct Token<'source> { pub kind: SyntaxKind, pub text: &'source str }` and `pub fn lex(source: &str) -> Vec<Token<'_>>`. Keep `logos` behind a private enum or derive it on `SyntaxKind`, whichever stays readable.
   - Identifiers take letters of any script, digits and `_`; check `@dbml/core`'s lexer (Apache-2.0, `packages/dbml-parse/src` in the DBML repository, core/lexer) for what a bare name may start with, and note the file and date in the module comment.
   - Escapes: a backslash takes the next character with it in all four quoted forms.
   - A single-quoted string, quoted identifier or expression ends at its closing quote; with none on the line (for `Expression` and `MultiLineString`: in the text) the rest of the line (of the text) is one `Unterminated` token, never `Unknown` bytes.
   - `Number` has no sign (part 2 reads `-` before it); it takes a fraction and an exponent with a sign. `1a` is one identifier if `@dbml/core` reads it so.
   - `#` and hex digits are a `HexColor`, of any length; part 5 judges the length.
   - `Unknown` is one whole character, never part of one.
4. `syntax_tree.rs`: `pub enum DbmlLanguage {}` with `rowan::Language`, the aliases `SyntaxNode`, `SyntaxToken` and `SyntaxElement`, and `pub(super) fn tree_of_tokens(source: &str) -> SyntaxNode`: a `Root` holding every token flat. Part 2 replaces it.
5. Fixtures: copy the 56 files byte for byte to `src/dbml/fixtures/` (`git show origin/spike/dbml-rs-spike:<path>`), and a `README.md` there: written for the spike (#308) from the specification's examples, one construct each, `invalid-` ones on purpose broken. The spike's `every-branch-schema.dbml` is left out when it equals `src/dbml/every-branch-schema.dbml`, which the tests read instead. Leave Prettier and other formatters off the folder if they touch `.dbml` files.
   Then 8 to 12 cases from `@dbml/core`'s test inputs that the spike's fixtures do not cover (long files with several constructs, comments in odd places, Windows line ends, names in other scripts), each in `fixtures/dbml-core/` with its source path, commit and the Apache-2.0 notice in a `README.md` there (AGENTS.md: credit goes in license notices; look at how `apps/web/src/lib/core/ts-core/import/sql/fixtures/` credits its files and do the same).
6. Tests in `syntax_tests.rs`: a helper `fixture_texts()` that lists the folder with `std::fs` (tests may read files), then
   - `// AC: CM-03.1` `every_fixture_and_every_prefix_of_it_gives_its_text_back`: for each text and each prefix cut at a character boundary, `tree_of_tokens(prefix).text() == prefix`. If the prefixes of the long files make it slow in a debug build (over about 5 seconds), cut those at every 7th boundary and say so in the comment; the short ones at every one.
   - one test per rule of point 3, on small texts, comparing `(kind, text)` lists.
   - `random_bytes_never_panic`: a few thousand texts built from a fixed seed out of DBML's own characters (a small generator in the test, no new crate).
7. `mod.rs`: the modules, private to the crate; nothing is exported from the crate yet. Where that makes the compiler call code unused, allow it on the module with the reason ("part 2 uses it") rather than exporting it.
8. No CHANGELOG line: no user sees the parser.

## Steps

1. `git pull` on `feat/dbml-parser`; `bun install` if `bun.lock` changed.
2. Follow the Code section, tests beside the code they prove.
3. Run the local checks the README names, then `cargo clean`.
4. Tick this part, rewrite Handoff, commit, push, wait for CI on the head commit and fix what this part broke.

## Done when

- `cargo test -p dbtablesketch-core dbml` passes with the CM-03.1 test over every fixture and prefix.
- `bun scripts/ci/exact-crate-pins.ts` and `bun scripts/ci/crate-licenses.ts` pass with the two new crates.
- Every check on the head commit passes (see the rule on macOS), and `core.wasm`'s size in the `js` job is that of `develop`, within a few hundred bytes.

## Review before ending

- No em-dash characters, no `unwrap` or index a text could make fail.
- Tick this part in README Status and rewrite README Handoff.
