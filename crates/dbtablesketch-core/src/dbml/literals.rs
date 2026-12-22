//! What a token's text means: strings and quoted names without their quotes and escapes,
//! expressions and numbers.
//!
//! The escapes are `@dbml/core`'s (`escapedString` in `packages/dbml-parse/src/core/lexer/lexer.ts`
//! of `https://github.com/holistics/dbml` at `15bd5700`, read on 2026-12-23).

use super::syntax_kind::SyntaxKind;
use super::syntax_tree::SyntaxToken;

/// The text of a string in any of its three forms, or of a quoted name; `None` for any other
/// token.
pub fn string_value(token: &SyntaxToken) -> Option<String> {
    let text = token.text();
    match token.kind() {
        SyntaxKind::SingleQuotedString => Some(unescaped_text(text_between(text, "'")?)),
        SyntaxKind::QuotedIdentifier => Some(unescaped_text(text_between(text, "\"")?)),
        SyntaxKind::MultiLineString => Some(unescaped_text(&text_without_indentation(
            text_between(text, "'''")?,
        ))),
        _ => None,
    }
}

/// The name a bare or quoted name token gives; `None` for any other token.
pub fn name_value(token: &SyntaxToken) -> Option<String> {
    match token.kind() {
        SyntaxKind::Identifier => Some(token.text().to_owned()),
        SyntaxKind::QuotedIdentifier => string_value(token),
        _ => None,
    }
}

/// The SQL of an expression token: only an escaped backtick changes, since every other backslash
/// belongs to the SQL.
pub fn expression_value(token: &SyntaxToken) -> Option<String> {
    if token.kind() != SyntaxKind::Expression {
        return None;
    }
    Some(text_between(token.text(), "`")?.replace("\\`", "`"))
}

/// The number a text such as `-1.25e-7` writes, with any number of signs; `None` when it is no
/// number or too large for one.
pub fn number_value(text: &str) -> Option<f64> {
    let mut is_negative = false;
    let mut rest = text.trim();
    loop {
        if let Some(after_sign) = rest.strip_prefix('-') {
            is_negative = !is_negative;
            rest = after_sign.trim_start();
        } else if let Some(after_sign) = rest.strip_prefix('+') {
            rest = after_sign.trim_start();
        } else {
            break;
        }
    }
    // `parse` also reads words such as `inf` and `nan`.
    if !rest.starts_with(|character: char| character.is_ascii_digit()) {
        return None;
    }
    let number: f64 = rest
        .parse()
        .ok()
        .filter(|number: &f64| number.is_finite())?;
    Some(if is_negative { -number } else { number })
}

/// The text with its escapes read.
pub fn unescaped_text(text: &str) -> String {
    let mut unescaped = String::with_capacity(text.len());
    let mut rest = text;
    while let Some((before, after_backslash)) = rest.split_once('\\') {
        unescaped.push_str(before);
        let mut characters = after_backslash.chars();
        let Some(escaped) = characters.next() else {
            unescaped.push('\\');
            return unescaped;
        };
        rest = characters.as_str();
        match escaped {
            't' => unescaped.push('\t'),
            'n' => unescaped.push('\n'),
            'r' => unescaped.push('\r'),
            '0' => unescaped.push('\0'),
            'b' => unescaped.push('\u{8}'),
            'v' => unescaped.push('\u{b}'),
            'f' => unescaped.push('\u{c}'),
            ' ' => unescaped.push_str("\\ "),
            // A backslash at a line's end joins the lines.
            '\n' => {}
            '\r' if rest.starts_with('\n') => rest = rest.strip_prefix('\n').unwrap_or(rest),
            'u' => match unicode_escape(rest) {
                Some((character, after_escape)) => {
                    unescaped.push(character);
                    rest = after_escape;
                }
                None => unescaped.push_str("\\u"),
            },
            other => unescaped.push(other),
        }
    }
    unescaped.push_str(rest);
    unescaped
}

/// The character after a `\u`, and the text after its digits. Characters beyond four digits are
/// written as two escapes (`\ud83d\ude42`), as in JavaScript.
fn unicode_escape(text: &str) -> Option<(char, &str)> {
    let (first_unit, after_first) = four_hex_digits(text)?;
    if let Some(character) = char::from_u32(u32::from(first_unit)) {
        return Some((character, after_first));
    }
    let (second_unit, after_second) = four_hex_digits(after_first.strip_prefix("\\u")?)?;
    let character = char::decode_utf16([first_unit, second_unit]).next()?.ok()?;
    Some((character, after_second))
}

fn four_hex_digits(text: &str) -> Option<(u16, &str)> {
    let (digits, rest) = text.split_at_checked(4)?;
    if !digits.bytes().all(|digit| digit.is_ascii_hexdigit()) {
        return None;
    }
    Some((u16::from_str_radix(digits, 16).ok()?, rest))
}

fn text_between<'text>(text: &'text str, quote: &str) -> Option<&'text str> {
    text.strip_prefix(quote)?.strip_suffix(quote)
}

fn is_indentation(character: char) -> bool {
    character == ' ' || character == '\t'
}

fn is_blank(line: &str) -> bool {
    line.chars().all(is_indentation)
}

/// The text of a `'''` string, as written, without a blank first and last line and without the
/// spaces that every line with text begins with (D14 of the dbml-parser plan). Windows line ends
/// become plain ones.
fn text_without_indentation(text: &str) -> String {
    let text = text.replace("\r\n", "\n");
    let mut lines: Vec<&str> = text.split('\n').collect();
    if lines.first().is_some_and(|line| is_blank(line)) {
        lines.remove(0);
    }
    if lines.last().is_some_and(|line| is_blank(line)) {
        lines.pop();
    }
    let indentation = lines
        .iter()
        .filter(|line| !is_blank(line))
        .map(|line| indentation_of(line))
        .reduce(common_start)
        .unwrap_or_default();
    lines
        .iter()
        .map(|line| {
            line.strip_prefix(indentation)
                .unwrap_or_else(|| line.trim_start_matches(is_indentation))
        })
        .collect::<Vec<_>>()
        .join("\n")
}

fn indentation_of(line: &str) -> &str {
    let text_length = line.trim_start_matches(is_indentation).len();
    line.get(..line.len() - text_length).unwrap_or_default()
}

/// What both indentations begin with; they hold only spaces and tabs, so bytes are characters.
fn common_start<'text>(first: &'text str, second: &'text str) -> &'text str {
    let length = first
        .bytes()
        .zip(second.bytes())
        .take_while(|(first_byte, second_byte)| first_byte == second_byte)
        .count();
    first.get(..length).unwrap_or_default()
}
