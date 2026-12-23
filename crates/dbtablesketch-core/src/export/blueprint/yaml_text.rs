//! The YAML of a `draft.yaml` (EX-04; `yaml-text.ts`): keys and texts of one line, quoted whenever
//! YAML could read them as something else, by the rules of `symfony/yaml`, which Blueprint reads
//! its draft with.

/// Words YAML reads as a value and not as a text, in one of its versions.
const VALUE_WORDS: [&str; 9] = ["null", "true", "false", "yes", "no", "on", "off", "y", "n"];

fn begins_as_name(text: &str) -> bool {
    text.starts_with(|first: char| first.is_ascii_alphabetic() || first == '_')
}

fn is_plain(text: &str) -> bool {
    begins_as_name(text)
        && !VALUE_WORDS
            .iter()
            .any(|word| text.eq_ignore_ascii_case(word))
        && text.bytes().all(|byte| matches!(byte, b' '..=b'~'))
        && !text.contains(": ")
        && !text.contains(" #")
        && !text.ends_with([':', ' '])
}

fn quoted(text: &str) -> String {
    format!("'{}'", text.replace('\'', "''"))
}

/// A text without line breaks as YAML: plain, or in single quotes, where only `'` is doubled.
fn yaml_text(text: &str) -> String {
    if is_plain(text) {
        text.to_owned()
    } else {
        quoted(text)
    }
}

/// What stands after a key.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum YamlValue<'text> {
    /// Nothing: more keys stand below it.
    Below,
    /// `false`.
    False,
    /// A text.
    Text(&'text str),
}

/// `key: value` this many levels deep.
pub fn yaml_line(level: usize, key: &str, value: YamlValue<'_>) -> String {
    let is_plain_key = begins_as_name(key)
        && key
            .bytes()
            .all(|byte| byte.is_ascii_alphanumeric() || byte == b'_');
    let written_key = if is_plain_key {
        yaml_text(key)
    } else {
        quoted(key)
    };
    let written_value = match value {
        YamlValue::Below => String::new(),
        YamlValue::False => " false".to_owned(),
        YamlValue::Text(text) => format!(" {}", yaml_text(text)),
    };
    format!("{}{written_key}:{written_value}", "  ".repeat(level))
}

#[cfg(test)]
mod tests {
    use super::*;

    // AC: EX-04.2
    #[test]
    fn a_text_yaml_would_read_as_something_else_is_quoted() {
        for plain in [
            "string:40 nullable",
            "string default:\"it's\"",
            "shop.orders",
            "id",
        ] {
            assert_eq!(yaml_text(plain), plain);
        }
        for read in [
            "yes", "Null", "1.0", "*a", "a: b", "a #b", "a:", "", "~", "- a", "é",
        ] {
            assert_eq!(yaml_text(read), format!("'{read}'"));
        }
        assert_eq!(
            yaml_text("text default:\"it's #1\""),
            "'text default:\"it''s #1\"'"
        );
        assert_eq!(yaml_line(2, "no", YamlValue::False), "    'no': false");
        assert_eq!(yaml_line(1, "Order", YamlValue::Below), "  Order:");
    }
}
