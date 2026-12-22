use super::literals::{expression_value, name_value, number_value, string_value, unescaped_text};
use super::parser::parse;
use super::syntax_tree::{NodeView, TokenView};

/// What `read` gives for the token that `text` is in a DBML text, as the value of a setting.
fn read_token<Read>(text: &str, read: impl Fn(&TokenView) -> Read) -> Read {
    let source = format!("Table t {{\n  id int [default: {text}]\n}}");
    let tree = parse(&source).tree;
    let token = NodeView::new(&tree)
        .all_tokens()
        .find(|token| token.text == text)
        .unwrap_or_else(|| panic!("{text:?} is no single token"));
    read(&token)
}

fn string_of(text: &str) -> String {
    read_token(text, string_value).expect("a string")
}

/// Every escape with what it means, in a text that has a letter on both sides.
const ESCAPES: &[(&str, &str)] = &[
    (r"a\tb", "a\tb"),
    (r"a\nb", "a\nb"),
    (r"a\rb", "a\rb"),
    (r"a\0b", "a\0b"),
    (r"a\bb", "a\u{8}b"),
    (r"a\vb", "a\u{b}b"),
    (r"a\fb", "a\u{c}b"),
    (r"a\\b", r"a\b"),
    (r"a\'b", "a'b"),
    (r#"a\"b"#, "a\"b"),
    (r"a\`b", "a`b"),
    (r"a\u00e9b", "aéb"),
    (r"a\ud83d\ude42b", "a🙂b"),
    // Not a whole escape: it stays as written.
    (r"a\u00eg", r"a\u00eg"),
    (r"a\u12", r"a\u12"),
    (r"a\ud83db", r"a\ud83db"),
    (r"a\ b", r"a\ b"),
    // A character that needs no escape loses its backslash.
    (r"a\qb", "aqb"),
    (r"a\éb", "aéb"),
    ("a\\\nb", "ab"),
    ("a\\\r\nb", "ab"),
];

#[test]
fn every_escape_is_read_in_every_string_form() {
    for (written, meaning) in ESCAPES {
        for quote in ["'", "\"", "'''"] {
            assert_eq!(
                string_of(&format!("{quote}{written}{quote}")),
                *meaning,
                "{written:?} in {quote}"
            );
        }
    }
}

#[test]
fn a_lone_backslash_at_the_end_stays() {
    assert_eq!(unescaped_text("a\\"), "a\\");
    assert_eq!(unescaped_text(""), "");
}

#[test]
fn a_multi_line_string_loses_its_indentation_and_blank_ends() {
    let cases = [
        (
            "'''\n  # Title\n    more\n\n  end\n  '''",
            "# Title\n  more\n\nend",
        ),
        // One line begins with less than the others.
        ("'''\n    a\n  b\n    c\n'''", "  a\nb\n  c"),
        ("'''\r\n  a\r\n  b\r\n  '''", "a\nb"),
        ("'''\n\ta\n\t\tb\n'''", "a\n\tb"),
        ("'''one line'''", "one line"),
        ("'''   one line '''", "one line "),
        ("'''first\n  second'''", "first\n  second"),
        // Only the first and the last blank line go.
        ("'''\n\n  a\n\n'''", "\na\n"),
        ("'''\n  a\n \n     \n  b'''", "a\n\n   \nb"),
        ("''''''", ""),
        ("'''  '''", ""),
        ("'''\n'''", ""),
        // Escapes are read after the indentation is off, so an escaped space or line end stays.
        ("'''\\u0020 a'''", "  a"),
        ("'''\n  \\u0020a\n  b\\n\n  '''", " a\nb\n"),
        ("'''\n  a \\\n  b\n'''", "a b"),
    ];
    for (written, meaning) in cases {
        assert_eq!(string_of(written), meaning, "{written:?}");
    }
}

#[test]
fn an_expression_keeps_every_backslash_but_that_of_a_backtick() {
    let expression = |text: &str| read_token(text, expression_value);
    assert_eq!(expression("`now()`").as_deref(), Some("now()"));
    assert_eq!(expression(r"`now() \`x\``").as_deref(), Some("now() `x`"));
    assert_eq!(expression(r"`a ~ '\d\\'`").as_deref(), Some(r"a ~ '\d\\'"));
    assert_eq!(expression("'text'"), None);
}

#[test]
fn a_name_is_bare_or_quoted() {
    assert_eq!(read_token("users", name_value).as_deref(), Some("users"));
    assert_eq!(
        read_token(r#""say \"hi\"""#, name_value).as_deref(),
        Some("say \"hi\"")
    );
    assert_eq!(read_token("'users'", name_value), None);
    assert_eq!(read_token("users", string_value), None);
}

#[test]
fn a_number_has_any_number_of_signs() {
    let cases = [
        ("0", Some(0.0)),
        ("-10", Some(-10.0)),
        ("--1", Some(1.0)),
        ("+-2", Some(-2.0)),
        ("- 3", Some(-3.0)),
        ("1.25e-7", Some(1.25e-7)),
        ("1e999", None),
        ("-1e999", None),
        ("inf", None),
        ("nan", None),
        ("-", None),
        ("", None),
        ("1a", None),
    ];
    for (text, number) in cases {
        assert_eq!(number_value(text), number, "{text:?}");
    }
}
