//! The order `search` gives matches with the same score: names, then ids, as JavaScript's
//! `localeCompare` orders them (the Unicode collation of the root locale), so both cores list ties
//! alike. Strings are compared in three levels, as the collation does: first by base characters
//! (punctuation and symbols, then digits, then letters, ignoring case and accents), then by
//! accents (none first), then by case (lower case first); strings equal on all three fall back to
//! UTF-16 code units. This covers the characters names use: ASCII, Latin-1 letters with accents
//! and other letters by code point, which the collation also keeps apart (D6 in the plan).

use std::cmp::Ordering;

/// The ASCII punctuation and symbols in the collation's order, before digits and letters.
const SYMBOL_ORDER: &str = "\t\n\u{b}\u{c}\r _-,;:!?.'\"()[]{}@*/\\&#%`^+<=>|~$";

/// Latin-1 letters with accents and their base letters, lower case.
const ACCENTED_LETTERS: [(char, char); 56] = [
    ('À', 'a'),
    ('Á', 'a'),
    ('Â', 'a'),
    ('Ã', 'a'),
    ('Ä', 'a'),
    ('Å', 'a'),
    ('Ç', 'c'),
    ('È', 'e'),
    ('É', 'e'),
    ('Ê', 'e'),
    ('Ë', 'e'),
    ('Ì', 'i'),
    ('Í', 'i'),
    ('Î', 'i'),
    ('Ï', 'i'),
    ('Ñ', 'n'),
    ('Ò', 'o'),
    ('Ó', 'o'),
    ('Ô', 'o'),
    ('Õ', 'o'),
    ('Ö', 'o'),
    ('Ù', 'u'),
    ('Ú', 'u'),
    ('Û', 'u'),
    ('Ü', 'u'),
    ('Ý', 'y'),
    ('à', 'a'),
    ('á', 'a'),
    ('â', 'a'),
    ('ã', 'a'),
    ('ä', 'a'),
    ('å', 'a'),
    ('ç', 'c'),
    ('è', 'e'),
    ('é', 'e'),
    ('ê', 'e'),
    ('ë', 'e'),
    ('ì', 'i'),
    ('í', 'i'),
    ('î', 'i'),
    ('ï', 'i'),
    ('ñ', 'n'),
    ('ò', 'o'),
    ('ó', 'o'),
    ('ô', 'o'),
    ('õ', 'o'),
    ('ö', 'o'),
    ('ù', 'u'),
    ('ú', 'u'),
    ('û', 'u'),
    ('ü', 'u'),
    ('ý', 'y'),
    ('ÿ', 'y'),
    ('Ÿ', 'y'),
    ('Š', 's'),
    ('š', 's'),
];

/// What a character weighs at each level of the comparison.
#[derive(Debug, Clone, Copy, PartialEq, Eq, PartialOrd, Ord)]
struct CharacterWeight {
    /// The base character: its group (0 punctuation and symbols, 1 digits, 2 letters) and its
    /// place in the group.
    base: (u8, u32),
    /// The accent: 0 without, else the accented character.
    accent: u32,
    /// The case: 0 for lower case and caseless, 1 for upper case.
    case: u8,
}

fn character_weight(character: char) -> CharacterWeight {
    let case = u8::from(character.is_uppercase());
    if let Some(position) = SYMBOL_ORDER.chars().position(|symbol| symbol == character) {
        let place = u32::try_from(position).unwrap_or(u32::MAX);
        return CharacterWeight {
            base: (0, place),
            accent: 0,
            case,
        };
    }
    if character.is_numeric() {
        return CharacterWeight {
            base: (1, u32::from(character)),
            accent: 0,
            case,
        };
    }
    if let Some((_, base_letter)) = ACCENTED_LETTERS
        .iter()
        .find(|(accented, _)| *accented == character)
    {
        return CharacterWeight {
            base: (2, u32::from(*base_letter)),
            accent: u32::from(character),
            case,
        };
    }
    if character.is_alphabetic() {
        let lower_case = character.to_lowercase().next().unwrap_or(character);
        return CharacterWeight {
            base: (2, u32::from(lower_case)),
            accent: 0,
            case,
        };
    }
    // Other symbols come after the ASCII ones, by code point.
    CharacterWeight {
        base: (0, 0x100 + u32::from(character)),
        accent: 0,
        case,
    }
}

/// Orders two strings as `first.localeCompare(second)` does for names and ids.
pub fn locale_compare(first: &str, second: &str) -> Ordering {
    let first_weights: Vec<CharacterWeight> = first.chars().map(character_weight).collect();
    let second_weights: Vec<CharacterWeight> = second.chars().map(character_weight).collect();
    let level = |weight_of: fn(&CharacterWeight) -> (u8, u32)| {
        first_weights
            .iter()
            .map(weight_of)
            .cmp(second_weights.iter().map(weight_of))
    };
    level(|weight| weight.base)
        .then_with(|| level(|weight| (0, weight.accent)))
        .then_with(|| level(|weight| (weight.case, 0)))
        .then_with(|| first.encode_utf16().cmp(second.encode_utf16()))
}

#[cfg(test)]
mod tests {
    use std::cmp::Ordering;

    use super::locale_compare;

    fn sorted(names: &[&str]) -> Vec<String> {
        let mut names: Vec<String> = names.iter().map(ToString::to_string).collect();
        names.sort_by(|first, second| locale_compare(first, second));
        names
    }

    #[test]
    fn letters_ignore_case_first_and_put_lower_case_before_upper_case() {
        assert_eq!(
            sorted(&["b", "B", "a", "A", "ab", "Aa"]),
            ["a", "A", "Aa", "ab", "b", "B"]
        );
    }

    #[test]
    fn punctuation_comes_before_digits_and_digits_before_letters() {
        assert_eq!(
            sorted(&["user1", "user_", "users", "user id", "user-id"]),
            ["user id", "user_", "user-id", "user1", "users"]
        );
    }

    #[test]
    fn an_accent_counts_only_after_the_base_letters() {
        assert_eq!(
            sorted(&["cafe", "café", "cafes"]),
            ["cafe", "café", "cafes"]
        );
        assert_eq!(locale_compare("é", "f"), Ordering::Less);
    }

    #[test]
    fn equal_strings_compare_equal() {
        assert_eq!(locale_compare("posts", "posts"), Ordering::Equal);
    }
}
