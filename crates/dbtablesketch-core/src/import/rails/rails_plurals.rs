//! The plural of a word as Rails makes it (IM-10.4; `rails-plurals.ts` in the TypeScript core), for
//! the table a `foreign_key: true` means. The rules are the ones of
//! `activesupport/lib/active_support/inflections.rb` (8.1), in the order Rails tries them (the
//! last defined first), so they give what Rails gives, `human` to `humen` included.

/// One rule: a word with this ending keeps the first `kept` letters of it and gets `added`.
pub struct EndingRule {
    ending: &'static str,
    kept: usize,
    added: &'static str,
    /// The ending must be the whole word.
    is_whole_word: bool,
    /// A letter must stand before the ending, and none of these.
    not_after: Option<&'static str>,
}

pub const fn rule(ending: &'static str, kept: usize, added: &'static str) -> EndingRule {
    EndingRule {
        ending,
        kept,
        added,
        is_whole_word: false,
        not_after: None,
    }
}

pub const fn whole_word(ending: &'static str, kept: usize, added: &'static str) -> EndingRule {
    EndingRule {
        is_whole_word: true,
        ..rule(ending, kept, added)
    }
}

pub const fn rule_not_after(
    ending: &'static str,
    kept: usize,
    added: &'static str,
    not_after: &'static str,
) -> EndingRule {
    EndingRule {
        not_after: Some(not_after),
        ..rule(ending, kept, added)
    }
}

const PLURAL_RULES: [EndingRule; 53] = [
    // The irregular words, each with its plural, which stays as it is.
    rule("zombies", 1, "ombies"),
    rule("zombie", 1, "ombies"),
    rule("moves", 1, "oves"),
    rule("move", 1, "oves"),
    rule("sexes", 1, "exes"),
    rule("sex", 1, "exes"),
    rule("children", 1, "hildren"),
    rule("child", 1, "hildren"),
    rule("men", 1, "en"),
    rule("man", 1, "en"),
    rule("people", 1, "eople"),
    rule("person", 1, "eople"),
    // The regular ones.
    rule("quiz", 4, "zes"),
    whole_word("oxen", 4, ""),
    whole_word("ox", 2, "en"),
    whole_word("mice", 1, "ice"),
    whole_word("lice", 1, "ice"),
    whole_word("mouse", 1, "ice"),
    whole_word("louse", 1, "ice"),
    rule("matrix", 4, "ices"),
    rule("matrex", 4, "ices"),
    rule("vertix", 4, "ices"),
    rule("vertex", 4, "ices"),
    rule("indix", 3, "ices"),
    rule("index", 3, "ices"),
    rule("x", 1, "es"),
    rule("ch", 2, "es"),
    rule("ss", 2, "es"),
    rule("sh", 2, "es"),
    rule_not_after("y", 0, "ies", "aeiouy"),
    rule("quy", 2, "ies"),
    rule("hive", 4, "s"),
    rule_not_after("fe", 0, "ves", "f"),
    rule("lf", 1, "ves"),
    rule("rf", 1, "ves"),
    rule("sis", 0, "ses"),
    rule("ta", 1, "a"),
    rule("ia", 1, "a"),
    rule("tum", 1, "a"),
    rule("ium", 1, "a"),
    rule("buffalo", 6, "oes"),
    rule("tomato", 5, "oes"),
    rule("bus", 2, "ses"),
    rule("alias", 5, "es"),
    rule("status", 6, "es"),
    rule("octopi", 5, "i"),
    rule("viri", 3, "i"),
    rule("octopus", 5, "i"),
    rule("virus", 3, "i"),
    whole_word("axis", 2, "es"),
    whole_word("testis", 4, "es"),
    rule("s", 0, "s"),
    rule("", 0, "s"),
];

/// Words that are their own plural and singular, alone or after something that is no letter, digit or `_`.
const UNCOUNTABLE_WORDS: [&str; 10] = [
    "equipment",
    "information",
    "rice",
    "money",
    "species",
    "series",
    "fish",
    "sheep",
    "jeans",
    "police",
];

/// What stands before the ending, whose case does not matter; `None` when the word ends otherwise.
fn before_ending<'word>(word: &'word str, ending: &str) -> Option<&'word str> {
    let start = word.len().checked_sub(ending.len())?;
    let written = word.get(start..)?;
    written.eq_ignore_ascii_case(ending).then(|| &word[..start])
}

fn is_uncountable(word: &str) -> bool {
    UNCOUNTABLE_WORDS.iter().any(|uncountable| {
        before_ending(word, uncountable).is_some_and(|before| {
            !before.ends_with(|letter: char| letter.is_alphanumeric() || letter == '_')
        })
    })
}

fn takes_rule(word: &str, rule: &EndingRule) -> bool {
    let Some(before) = before_ending(word, rule.ending) else {
        return false;
    };
    if rule.is_whole_word {
        return before.is_empty();
    }
    rule.not_after.is_none_or(|not_after| {
        before
            .chars()
            .next_back()
            .is_some_and(|letter| !not_after.contains(letter.to_ascii_lowercase()))
    })
}

/// The word with the first rule its ending takes; the word itself when none does.
pub fn inflect(word: &str, rules: &[EndingRule]) -> String {
    if is_uncountable(word) {
        return word.to_string();
    }
    rules
        .iter()
        .find(|rule| takes_rule(word, rule))
        .map_or_else(
            || word.to_string(),
            |rule| {
                let kept = &word[..word.len() - rule.ending.len() + rule.kept];
                format!("{kept}{}", rule.added)
            },
        )
}

/// The word as Rails makes it plural: `category` is `categories`, `person` is `people`.
pub fn plural_of(word: &str) -> String {
    if word.is_empty() {
        return String::new();
    }
    inflect(word, &PLURAL_RULES)
}

#[cfg(test)]
mod tests {
    use super::plural_of;

    // AC: IM-10.4
    #[test]
    fn words_become_plural_as_rails_makes_them() {
        // The words of `rails-plurals.test.ts`.
        for (word, plural) in [
            ("user", "users"),
            ("users", "users"),
            ("Order", "Orders"),
            ("category", "categories"),
            ("day", "days"),
            ("y", "ys"),
            ("soliloquy", "soliloquies"),
            ("order_status", "order_statuses"),
            ("alias", "aliases"),
            ("address", "addresses"),
            ("box", "boxes"),
            ("branch", "branches"),
            ("dish", "dishes"),
            ("bus", "buses"),
            ("buffalo", "buffaloes"),
            ("tomato", "tomatoes"),
            ("photo", "photos"),
            ("datum", "data"),
            ("medium", "media"),
            ("media", "media"),
            ("analysis", "analyses"),
            ("wife", "wives"),
            ("giraffe", "giraffes"),
            ("half", "halves"),
            ("shelf", "shelves"),
            ("archive", "archives"),
            ("hive", "hives"),
            ("matrix", "matrices"),
            ("vertex", "vertices"),
            ("index", "indices"),
            ("mouse", "mice"),
            ("mice", "mice"),
            ("computer_mouse", "computer_mouses"),
            ("ox", "oxen"),
            ("oxen", "oxen"),
            ("fox", "foxes"),
            ("quiz", "quizzes"),
            ("axis", "axes"),
            ("testis", "testes"),
            ("octopus", "octopi"),
            ("virus", "viri"),
            ("viri", "viri"),
            ("person", "people"),
            ("salesperson", "salespeople"),
            ("people", "people"),
            ("man", "men"),
            ("human", "humen"),
            ("child", "children"),
            ("children", "children"),
            ("sex", "sexes"),
            ("move", "moves"),
            ("zombie", "zombies"),
            ("news", "news"),
            ("equipment", "equipment"),
            ("information", "information"),
            ("user-information", "user-information"),
            ("user_information", "user_informations"),
            ("series", "series"),
            ("police", "police"),
            ("Person", "People"),
            ("", ""),
        ] {
            assert_eq!(plural_of(word), plural, "{word}");
        }
    }
}
