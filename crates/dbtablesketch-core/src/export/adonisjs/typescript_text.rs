//! TypeScript literals and line comments for the AdonisJS migrations (EX-05).

/// A text in single quotes, or between backticks when it has line breaks, which stay as they are.
pub(super) fn typescript_text(text: &str) -> String {
    let escaped = text
        .replace('\\', "\\\\")
        .replace('\r', "\\r")
        .replace('\0', "\\x00");
    if text.contains('\n') {
        format!("`{}`", escaped.replace('`', "\\`").replace("${", "\\${"))
    } else {
        format!("'{}'", escaped.replace('\'', "\\'"))
    }
}

/// One name as a text, several as a list.
pub(super) fn typescript_names(names: &[&str]) -> String {
    match names {
        [name] => typescript_text(name),
        _ => typescript_list(names),
    }
}

/// A list of texts, `['a', 'b']`.
pub(super) fn typescript_list(texts: &[&str]) -> String {
    let written: Vec<String> = texts.iter().map(|text| typescript_text(text)).collect();
    format!("[{}]", written.join(", "))
}

/// A text as `//` lines, one per line of it, with every line break TypeScript reads as one.
pub(super) fn typescript_comment_lines(text: &str) -> Vec<String> {
    text.replace("\r\n", "\n")
        .split(['\r', '\n', '\u{2028}', '\u{2029}'])
        .map(|line| {
            if line.is_empty() {
                "//".to_owned()
            } else {
                format!("// {line}")
            }
        })
        .collect()
}

#[cfg(test)]
mod tests {
    use super::*;

    // AC: EX-05.3
    #[test]
    fn texts_escape_what_ends_them() {
        assert_eq!(typescript_text("it's a \\ `${x}`"), r"'it\'s a \\ `${x}`'");
        assert_eq!(typescript_text("a\r\nb`${c}'"), "`a\\r\nb\\`\\${c}'`");
        assert_eq!(typescript_names(&["a"]), "'a'");
        assert_eq!(typescript_names(&["a", "b"]), "['a', 'b']");
    }

    // AC: EX-05.1
    #[test]
    fn comments_stay_comments() {
        assert_eq!(
            typescript_comment_lines("one\r\n\rtwo\u{2028}three"),
            ["// one", "//", "// two", "// three"]
        );
    }
}
