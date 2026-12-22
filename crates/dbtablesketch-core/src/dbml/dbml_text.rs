//! Names, strings and expressions as DBML writes them (`dbml-text.ts`), so that `literals.rs`
//! gives back the same text.

/// Whether DBML reads the name without quotes.
pub(super) fn is_plain_name(name: &str) -> bool {
    let mut characters = name.chars();
    characters
        .next()
        .is_some_and(|first| first.is_ascii_alphabetic() || first == '_')
        && characters.all(|character| character.is_ascii_alphanumeric() || character == '_')
}

/// The text with backslashes and control characters escaped, all but tabs and line ends.
fn escaped_text(text: &str) -> String {
    let mut escaped = String::with_capacity(text.len());
    for character in text.chars() {
        match character {
            '\\' => escaped.push_str("\\\\"),
            '\0' => escaped.push_str("\\0"),
            '\u{8}' => escaped.push_str("\\b"),
            '\u{b}' => escaped.push_str("\\v"),
            '\u{c}' => escaped.push_str("\\f"),
            '\r' => escaped.push_str("\\r"),
            '\t' | '\n' => escaped.push(character),
            _ if character.is_control() => {
                escaped.push_str(&format!("\\u{:04x}", u32::from(character)));
            }
            _ => escaped.push(character),
        }
    }
    escaped
}

/// The text in double quotes, on one line.
pub(super) fn in_double_quotes(text: &str) -> String {
    let escaped = escaped_text(text).replace('"', "\\\"").replace('\n', "\\n");
    format!("\"{escaped}\"")
}

/// A name, bare when it is plain (`dbmlName`).
pub fn dbml_name(name: &str) -> String {
    if is_plain_name(name) {
        return name.to_owned();
    }
    in_double_quotes(name)
}

fn is_blank(line: &str) -> bool {
    line.chars()
        .all(|character| matches!(character, ' ' | '\t'))
}

/// The inside of a `'''` string with what its reader would take off written as escapes: a blank
/// first and last line, and the indentation that all lines with text share.
fn with_kept_indentation(text: &str) -> String {
    let mut kept = text.to_owned();
    if let Some((first_line, rest)) = kept.split_once('\n')
        && is_blank(first_line)
    {
        kept = format!("{first_line}\\n{rest}");
    }
    if let Some((before, last_line)) = kept.rsplit_once('\n')
        && is_blank(last_line)
    {
        kept = format!("{before}\\n{last_line}");
    }
    for (indentation, escape) in [(' ', "\\u0020"), ('\t', "\\t")] {
        let mut lines_with_text = kept.split('\n').filter(|line| !is_blank(line)).peekable();
        let is_shared = lines_with_text.peek().is_some()
            && lines_with_text.all(|line| line.starts_with(indentation));
        // A line that begins with an escape shares no indentation with the others. The first line
        // is never blank here, unless there is no line with text.
        if is_shared && let Some(rest) = kept.strip_prefix(indentation) {
            return format!("{escape}{rest}");
        }
    }
    kept
}

/// The text with a backslash before each quote that another one or the end follows, which could
/// close a `'''` string too early.
fn with_escaped_quote_runs(text: &str) -> String {
    let mut escaped = String::with_capacity(text.len());
    let mut characters = text.chars().peekable();
    while let Some(character) = characters.next() {
        if character == '\'' && characters.peek().is_none_or(|next| *next == '\'') {
            escaped.push('\\');
        }
        escaped.push(character);
    }
    escaped
}

/// A string: in `'''` when it has a line end, otherwise in `'` (`dbmlString`).
pub fn dbml_string(text: &str) -> String {
    let escaped = escaped_text(text);
    if text.contains('\n') {
        let inside = with_kept_indentation(&with_escaped_quote_runs(&escaped));
        return format!("'''{inside}'''");
    }
    format!("'{}'", escaped.replace('\'', "\\'"))
}

/// SQL in backticks (`dbmlExpression`). Only an escaped backtick is an escape there, so an odd
/// number of backslashes before a backtick or at the end gets a space, or the last one would
/// escape what follows.
pub(super) fn dbml_expression(expression: &str) -> String {
    let mut written = String::with_capacity(expression.len() + 2);
    written.push('`');
    let mut backslash_count = 0_usize;
    for character in expression.chars() {
        if character == '`' {
            if !backslash_count.is_multiple_of(2) {
                written.push(' ');
            }
            written.push('\\');
        }
        backslash_count = if character == '\\' {
            backslash_count + 1
        } else {
            0
        };
        written.push(character);
    }
    if !backslash_count.is_multiple_of(2) {
        written.push(' ');
    }
    written.push('`');
    written
}
