//! PHP literals and line comments for the Laravel migrations (EX-03; `php-text.ts`).

/// A single-quoted PHP string: only `\` and `'` mean something in it, line breaks stay as they
/// are.
pub fn php_text(text: &str) -> String {
    format!("'{}'", text.replace('\\', "\\\\").replace('\'', "\\'"))
}

/// A PHP list of texts, `['a', 'b']`.
pub fn php_text_list(texts: &[&str]) -> String {
    let written: Vec<String> = texts.iter().map(|text| php_text(text)).collect();
    format!("[{}]", written.join(", "))
}

/// A text as `//` lines, one per line of it. A closing tag is split, since it ends PHP even there.
pub fn php_comment_lines(text: &str) -> Vec<String> {
    text.replace("?>", "? >")
        .replace("\r\n", "\n")
        .split(['\r', '\n'])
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

    // AC: EX-03.2
    #[test]
    fn texts_escape_quotes_and_backslashes_only() {
        assert_eq!(
            php_text("it's a \\ and $value\n\""),
            "'it\\'s a \\\\ and $value\n\"'"
        );
        assert_eq!(php_text_list(&["a", "b'"]), "['a', 'b\\'']");
    }

    // AC: EX-03.2
    #[test]
    fn comments_stay_comments() {
        assert_eq!(
            php_comment_lines("one\r\n\rtwo ?> three"),
            ["// one", "//", "// two ? > three"]
        );
    }
}
