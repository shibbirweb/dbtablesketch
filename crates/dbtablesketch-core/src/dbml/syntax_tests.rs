use std::path::{Path, PathBuf};

use super::lexer::lex;
use super::parser::parse;
use super::syntax_kind::SyntaxKind::{self, *};

/// The `.dbml` files directly in `folder`, sorted by name.
fn dbml_files(folder: &Path) -> Vec<PathBuf> {
    let mut paths: Vec<PathBuf> = std::fs::read_dir(folder)
        .expect("a fixtures folder")
        .map(|entry| entry.expect("a folder entry").path())
        .filter(|path| {
            path.extension()
                .is_some_and(|extension| extension == "dbml")
        })
        .collect();
    paths.sort();
    paths
}

/// Every DBML fixture as its path and text: the constructs, `@dbml/core`'s cases and the text our
/// writer gives for a schema with every branch.
pub(super) fn fixture_texts() -> Vec<(String, String)> {
    let dbml_folder = Path::new(env!("CARGO_MANIFEST_DIR")).join("src/dbml");
    let mut paths = dbml_files(&dbml_folder.join("fixtures"));
    paths.extend(dbml_files(&dbml_folder.join("fixtures/dbml-core")));
    paths.push(dbml_folder.join("every-branch-schema.dbml"));
    paths
        .into_iter()
        .map(|path| {
            let text = std::fs::read_to_string(&path).expect("a UTF-8 fixture");
            (path.display().to_string(), text)
        })
        .collect()
}

/// The tokens of `source` as `(kind, text)`, without the spaces between them.
fn tokens_without_spaces(source: &str) -> Vec<(SyntaxKind, &str)> {
    lex(source)
        .into_iter()
        .filter(|token| token.kind != Whitespace)
        .map(|token| (token.kind, token.text))
        .collect()
}

// AC: CM-03.1
#[test]
fn every_fixture_and_every_prefix_of_it_gives_its_text_back() {
    let fixtures = fixture_texts();
    assert_eq!(fixtures.len(), 76, "the fixtures of all three places");
    for (path, text) in fixtures {
        let prefix_ends = text
            .char_indices()
            .map(|(offset, _)| offset)
            .chain([text.len()]);
        for prefix_end in prefix_ends {
            let prefix = &text[..prefix_end];
            assert!(
                parse(prefix).tree.text() == prefix,
                "{path} cut at byte {prefix_end}"
            );
        }
    }
}

#[test]
fn spaces_and_line_ends_are_separate_tokens() {
    let tokens: Vec<_> = lex(" \t\r\n\n  id")
        .into_iter()
        .map(|token| (token.kind, token.text))
        .collect();
    assert_eq!(
        tokens,
        [
            (Whitespace, " \t\r"),
            (Newline, "\n"),
            (Newline, "\n"),
            (Whitespace, "  "),
            (Identifier, "id"),
        ]
    );
}

#[test]
fn names_take_letters_of_any_script_and_may_start_with_digits() {
    for name in [
        "users",
        "_private",
        "TABLE",
        "2fa",
        "12_abc",
        "1e",
        "1e2abc",
        "caf\u{e9}",
        "cafe\u{301}",
        "নাম",
        "注文",
        "حالة",
    ] {
        assert_eq!(tokens_without_spaces(name), [(Identifier, name)]);
    }
    assert_eq!(
        tokens_without_spaces("3a.4a"),
        [(Identifier, "3a"), (Dot, "."), (Identifier, "4a")]
    );
}

#[test]
fn numbers_take_a_fraction_and_an_exponent_but_no_sign() {
    for number in ["0", "42", "3.14", "1e5", "1E+5", "1.5e-10"] {
        assert_eq!(tokens_without_spaces(number), [(Number, number)]);
    }
    assert_eq!(
        tokens_without_spaces("-2 +3"),
        [(Minus, "-"), (Number, "2"), (Plus, "+"), (Number, "3")]
    );
    assert_eq!(
        tokens_without_spaces("1.5a 1.2.3 7."),
        [
            (Number, "1.5"),
            (Identifier, "a"),
            (Number, "1.2"),
            (Dot, "."),
            (Number, "3"),
            (Number, "7"),
            (Dot, "."),
        ]
    );
}

#[test]
fn quoted_forms_end_at_the_first_quote_no_backslash_escapes() {
    assert_eq!(
        tokens_without_spaces(r#"'it\'s' "a \"b\"" `f(\`x\`)` '\\' '' "" "#),
        [
            (SingleQuotedString, r"'it\'s'"),
            (QuotedIdentifier, r#""a \"b\"""#),
            (Expression, r"`f(\`x\`)`"),
            (SingleQuotedString, r"'\\'"),
            (SingleQuotedString, "''"),
            (QuotedIdentifier, "\"\""),
        ]
    );
    assert_eq!(
        tokens_without_spaces("'''one\nit's \\''' two''' '''''' `a\nb`"),
        [
            (MultiLineString, "'''one\nit's \\''' two'''"),
            (MultiLineString, "''''''"),
            (Expression, "`a\nb`"),
        ]
    );
}

#[test]
fn a_backslash_continues_a_one_line_string_on_the_next_line() {
    for text in ["'one \\\ntwo'", "'one \\\r\ntwo'"] {
        assert_eq!(tokens_without_spaces(text), [(SingleQuotedString, text)]);
    }
}

#[test]
fn one_line_forms_without_an_end_give_up_the_rest_of_the_line() {
    for unclosed in [
        "'open [pk]",
        "\"open [pk]",
        "'",
        "'ends in \\",
        "'escaped \\'",
    ] {
        for line_end in ["\n", "\r\n"] {
            let source = format!("{unclosed}{line_end}id");
            assert_eq!(
                tokens_without_spaces(&source),
                [
                    (Unterminated, unclosed),
                    (Newline, "\n"),
                    (Identifier, "id")
                ]
            );
        }
        assert_eq!(tokens_without_spaces(unclosed), [(Unterminated, unclosed)]);
    }
}

#[test]
fn forms_over_several_lines_without_an_end_give_up_the_rest_of_the_text() {
    for unclosed in ["'''open\n}\n", "`now()\n}\n", "/* open\n}\n", "'''", "`\\`"] {
        let source = format!("id {unclosed}");
        assert_eq!(
            tokens_without_spaces(&source),
            [(Identifier, "id"), (Unterminated, unclosed)]
        );
    }
}

#[test]
fn comments_end_at_the_line_or_at_their_closing_mark() {
    assert_eq!(
        tokens_without_spaces("// it's \"one\"\r\n/* a // b\n /* c */ id // last"),
        [
            (LineComment, "// it's \"one\""),
            (Newline, "\n"),
            (BlockComment, "/* a // b\n /* c */"),
            (Identifier, "id"),
            (LineComment, "// last"),
        ]
    );
}

#[test]
fn hex_colors_take_any_number_of_digits() {
    assert_eq!(
        tokens_without_spaces("#fff #3498DB #1 #12g #"),
        [
            (HexColor, "#fff"),
            (HexColor, "#3498DB"),
            (HexColor, "#1"),
            (HexColor, "#12"),
            (Identifier, "g"),
            (Unknown, "#"),
        ]
    );
}

#[test]
fn punctuation_and_relationship_signs_are_tokens() {
    assert_eq!(
        tokens_without_spaces("{}[](),:.<><>-+?~@ ?<>?"),
        [
            (LeftBrace, "{"),
            (RightBrace, "}"),
            (LeftBracket, "["),
            (RightBracket, "]"),
            (LeftParenthesis, "("),
            (RightParenthesis, ")"),
            (Comma, ","),
            (Colon, ":"),
            (Dot, "."),
            (ManyToMany, "<>"),
            (ManyToMany, "<>"),
            (Minus, "-"),
            (Plus, "+"),
            (QuestionMark, "?"),
            (Tilde, "~"),
            (At, "@"),
            (QuestionMark, "?"),
            (ManyToMany, "<>"),
            (QuestionMark, "?"),
        ]
    );
    assert_eq!(
        tokens_without_spaces("< >"),
        [(LessThan, "<"), (GreaterThan, ">")]
    );
}

#[test]
fn an_unknown_token_is_one_whole_character() {
    assert_eq!(
        tokens_without_spaces("🙂🙂/;$\u{0}"),
        [
            (Unknown, "🙂"),
            (Unknown, "🙂"),
            (Unknown, "/"),
            (Unknown, ";"),
            (Unknown, "$"),
            (Unknown, "\u{0}"),
        ]
    );
}

/// Texts of random pieces of DBML, the same in every run.
pub(super) fn random_texts() -> Vec<String> {
    let pieces = [
        "Table", "Ref", "Note", "Enum", "Records", "indexes", "checks", "use", "as", "---", "id",
        "1", "2.5", "e", "+", "-", "'", "'''", "\"", "`", "\\", "\n", "\r", "\r\n", " ", "\t", "/",
        "//", "/*", "*/", "*", "#", "#f", "{", "}", "[", "]", "(", ")", ",", ":", ".", "<", ">",
        "<>", "?", "~", "@", ";", "é", "e\u{301}", "注", "🙂", "\u{feff}", "\u{0}",
    ];
    // A linear congruential generator with a fixed seed, so a failure repeats.
    let mut random_state: u64 = 20_261_223;
    let mut next_random = |limit: usize| {
        random_state = random_state
            .wrapping_mul(6_364_136_223_846_793_005)
            .wrapping_add(1_442_695_040_888_963_407);
        (random_state >> 33) as usize % limit
    };
    (0..4_000)
        .map(|_| {
            let piece_count = next_random(40);
            (0..piece_count)
                .map(|_| pieces[next_random(pieces.len())])
                .collect()
        })
        .collect()
}

#[test]
fn random_bytes_never_panic() {
    for text in random_texts() {
        assert!(parse(&text).tree.text() == text.as_str(), "{text:?}");
        assert!(lex(&text).iter().all(|token| !token.text.is_empty()));
    }
}
