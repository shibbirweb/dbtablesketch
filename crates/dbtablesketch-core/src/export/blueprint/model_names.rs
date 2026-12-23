//! The models of a Laravel Blueprint draft (EX-04.1; `model-names.ts`): the name of each table's
//! model, and whether Laravel finds the table by it. Laravel makes the table's name of the model's
//! with the plural of Doctrine's inflector; the few rules here give the same or say that they do
//! not know, and then the draft names the table.

use std::collections::HashSet;

use crate::model::Table;

/// The model of a table in a draft.
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct DraftModel {
    /// The model's name, which no other model of the draft has in any letter case.
    pub name: String,
    /// The table as the draft writes it, with its schema.
    pub table_name: String,
    /// Laravel may take the model's table to be another, so the draft names it (`meta: table:`).
    pub names_table: bool,
    /// The table's own name, when Laravel or PHP cannot take it as it is.
    pub refused_name: Option<String>,
}

/// The singular of the words with these endings, `ending:singular`, the first that fits. The lists
/// are one text each, since a list of texts takes more of `export.wasm`.
const SINGULAR_ENDINGS: &str = "people:person children:child men:man feet:foot teeth:tooth geese:goose mice:mouse \
    criteria:criterion media:medium series:series species:species news:news isms:ism \
    asms:asm sms:sms alias:alias atlas:atlas bias:bias canvas:canvas lens:lens menus:menu \
    cpus:cpu gpus:gpu skus:sku apis:api kpis:kpi emojis:emoji taxis:taxi statuses:status \
    aliases:alias viruses:virus campuses:campus bonuses:bonus buses:bus canvases:canvas \
    lenses:lens movies:movie cookies:cookie ies:y quizzes:quiz matrices:matrix \
    vertices:vertex indices:index caches:cache niches:niche faxes:fax taxes:tax axes:axis \
    xes:x ches:ch shes:sh sses:ss valves:valve lves:lf knives:knife wives:wife leaves:leaf \
    thieves:thief heroes:hero potatoes:potato tomatoes:tomato echoes:echo analyses:analysis \
    crises:crisis theses:thesis diagnoses:diagnosis ss:ss us:us is:is s:";

/// Endings whose plural is not the regular one, or not always.
const UNSURE_ENDINGS: &str = "fe lf rf tum ium mouse louse man child person foot taxon criterion ese ware media people \
    buffalo hero potato tomato volcano quiz matrix vertix vertex indix index matrex";

/// Words whose plural is not the regular one: those without a plural, and irregular ones.
const UNSURE_WORDS: &str = "advice aircraft alga art audio baggage bison bream butter carp cattle chateau clothing \
    coal cod compensation cotton curriculum data deer die djinn domino echo education eland \
    elk emoji epoch equipment evidence feedback fish flounder flour food furniture gold \
    goose graffito homework impatience information jedi kin knowledge larva leaf leather \
    loaf love luggage mackerel management memorandum metadata money moose motto music niveau \
    numen nutrition offspring oil ox passerby patience plankton plateau pokemon police \
    polish progress rain recommended related research rice salmon sand sheep silk soap spam \
    staff sugar swine talent thief tooth toothpaste tornado traffic travel trilby trivia \
    trout tuna vinegar weather wheat whiting wildebeest wood wool";

/// Names, in lower case, that PHP keeps for itself, and the classes a model file imports.
const REFUSED_MODEL_NAMES: &str = "abstract and array as bool break callable case catch class clone const continue declare \
    default die do echo else elseif empty enddeclare endfor endforeach endif endswitch \
    endwhile eval exit extends false final finally float fn for foreach function global goto \
    if implements include include_once instanceof insteadof int interface isset iterable \
    list match mixed namespace never new null object or parent print private protected \
    public readonly require require_once return self static string switch throw trait true \
    try unset use var void while xor yield belongsto hasfactory hasmany hasone hasuuids \
    model";

/// Whether a list of words with spaces between them has the word.
fn has_word(words: &str, word: &str) -> bool {
    words.split(' ').any(|listed| listed == word)
}

/// The singular of an English word in lower case.
pub(super) fn singular_of(word: &str) -> String {
    SINGULAR_ENDINGS
        .split(' ')
        .filter_map(|pair| pair.split_once(':'))
        .find_map(|(ending, singular)| {
            word.strip_suffix(ending)
                .map(|start| format!("{start}{singular}"))
        })
        .unwrap_or_else(|| word.to_owned())
}

/// The plural Laravel gives a word in lower case, or `None` for one it may have a rule of its own
/// for.
pub(super) fn regular_plural_of(word: &str) -> Option<String> {
    let is_unsure = has_word(UNSURE_WORDS, word)
        || (word.len() > 1 && word.ends_with('s') && !word.ends_with("ss"))
        || UNSURE_ENDINGS
            .split(' ')
            .any(|ending| word.ends_with(ending));
    if is_unsure {
        return None;
    }
    if let Some(start) = word.strip_suffix('y') {
        let is_after_vowel = start.is_empty() || start.ends_with(['a', 'e', 'i', 'o', 'u', 'y']);
        if !is_after_vowel || start.ends_with("qu") {
            return Some(format!("{start}ies"));
        }
    }
    let takes_e = ["x", "ch", "ss", "sh"]
        .iter()
        .any(|ending| word.ends_with(ending));
    Some(format!("{word}{}", if takes_e { "es" } else { "s" }))
}

/// A name in StudlyCase before its last word, and that word.
fn split_last_word(name: &str) -> (&str, &str) {
    let start = name
        .rfind(|letter: char| letter.is_ascii_uppercase())
        .unwrap_or(0);
    name.split_at(start)
}

/// The table Laravel takes for a model, `Str::snake(Str::pluralStudly(name))`, or `None` when the
/// rules here are not sure of it.
fn implied_table_name(model_name: &str) -> Option<String> {
    let (start, last_word) = split_last_word(model_name);
    // A word that is only a capital stays in capitals, and other letters have rules of their own.
    let is_known = model_name.bytes().all(|byte| byte.is_ascii_alphanumeric())
        && last_word.bytes().any(|byte| byte.is_ascii_lowercase());
    if !is_known {
        return None;
    }
    let plural = regular_plural_of(&last_word.to_ascii_lowercase())?;
    let mut table_name = snake_name(start);
    if !table_name.is_empty() {
        table_name.push('_');
    }
    Some(table_name + &plural)
}

/// `order_item` for `OrderItem`, as Laravel's `Str::snake` gives it.
pub(super) fn snake_name(name: &str) -> String {
    let mut snake = String::with_capacity(name.len() + 8);
    for letter in name.chars() {
        if letter.is_ascii_uppercase() && !snake.is_empty() {
            snake.push('_');
        }
        snake.extend(letter.to_lowercase());
    }
    snake
}

/// `OrderItem` for `order_items`: the words in StudlyCase, the last one in the singular. Blueprint
/// takes the same for the model of a key's table, also where PHP has no class of that name.
pub(super) fn plain_model_name(table_name: &str) -> String {
    let is_in_capitals = table_name == table_name.to_uppercase();
    let written = if is_in_capitals {
        table_name.to_lowercase()
    } else {
        table_name.to_owned()
    };
    let mut studly_name = String::with_capacity(written.len());
    for word in written.split(|letter: char| !letter.is_alphanumeric()) {
        let mut letters = word.chars();
        if let Some(first) = letters.next() {
            studly_name.extend(first.to_uppercase());
            studly_name.push_str(letters.as_str());
        }
    }
    let (start, last_word) = split_last_word(&studly_name);
    let mut name = start.to_owned();
    // The first letter keeps its case; a word whose singular begins otherwise does not exist.
    if let Some(first_letter) = last_word.chars().next() {
        name.push(first_letter);
        name.extend(singular_of(&last_word.to_lowercase()).chars().skip(1));
    }
    name
}

/// The model of a table, by a name PHP takes for a class.
fn model_name_of(table_name: &str) -> String {
    let name = plain_model_name(table_name);
    let is_refused = name.chars().next().is_none_or(char::is_numeric)
        || has_word(REFUSED_MODEL_NAMES, &name.to_lowercase());
    if is_refused {
        format!("Table{name}")
    } else {
        name
    }
}

/// The name, or with a number after it when `taken` has its key; the key is taken then.
pub(super) fn free_draft_name(
    wanted: String,
    separator: &str,
    taken: &mut HashSet<String>,
    key_of: fn(&str) -> String,
) -> String {
    let mut name = wanted.clone();
    let mut number = 2;
    while !taken.insert(key_of(&name)) {
        name = format!("{wanted}{separator}{number}");
        number += 1;
    }
    name
}

/// A name as the migrations can take it. Blueprint puts it into PHP between single quotes as it
/// is, and Laravel reads `.`, `->`, ` as ` and `*` as more than a name.
pub(super) fn taken_name(name: &str) -> String {
    const ALIAS: &str = " as ";
    if name.is_empty() || name == "*" {
        return "_".to_owned();
    }
    let replaced = name.replace("->", "_").replace(
        |letter: char| matches!(letter, '.' | '\'' | '\\' | '/') || letter.is_control(),
        "_",
    );
    let mut taken = String::with_capacity(replaced.len());
    let mut rest = replaced.as_str();
    while let Some(letter) = rest.chars().next() {
        let is_alias = rest
            .get(..ALIAS.len())
            .is_some_and(|start| start.eq_ignore_ascii_case(ALIAS));
        if is_alias {
            taken.push_str("_as_");
            rest = &rest[ALIAS.len()..];
        } else {
            taken.push(letter);
            rest = &rest[letter.len_utf8()..];
        }
    }
    taken
}

/// The models of the tables, in their order; `schema_name_of` gives the schema a table is named
/// with.
pub fn draft_models<'schema>(
    tables: &[Table],
    schema_name_of: impl Fn(&Table) -> Option<&'schema str>,
) -> Vec<DraftModel> {
    let mut taken_model_names = HashSet::new();
    let mut taken_table_names = HashSet::new();
    tables
        .iter()
        .map(|table| {
            let schema_name = schema_name_of(table);
            let taken_table_name = taken_name(&table.name);
            let (wanted_name, own_name) = match schema_name {
                Some(schema_name) => (
                    format!("{}.{taken_table_name}", taken_name(schema_name)),
                    format!("{schema_name}.{}", table.name),
                ),
                None => (taken_table_name, table.name.clone()),
            };
            let table_name =
                free_draft_name(wanted_name, "_", &mut taken_table_names, str::to_owned);
            let name = free_draft_name(
                model_name_of(&table.name),
                "",
                &mut taken_model_names,
                str::to_lowercase,
            );
            DraftModel {
                names_table: implied_table_name(&name).as_deref() != Some(table_name.as_str()),
                refused_name: (own_name != table_name).then_some(own_name),
                name,
                table_name,
            }
        })
        .collect()
}

#[cfg(test)]
mod tests {
    use super::*;

    // AC: EX-04.1
    #[test]
    fn a_plural_is_laravels_or_not_known() {
        for (model_name, table_name) in [
            ("User", Some("users")),
            ("OrderItem", Some("order_items")),
            ("Category", Some("categories")),
            ("Address", Some("addresses")),
            ("Warehouse", Some("warehouses")),
            ("Status", None),
            ("Food", None),
            ("Leaf", None),
            ("OrderA", None),
            ("Élève", None),
        ] {
            assert_eq!(implied_table_name(model_name).as_deref(), table_name);
        }
    }

    // AC: EX-04.1
    #[test]
    fn names_laravel_would_split_are_written_otherwise() {
        for (name, taken) in [
            ("a.b", "a_b"),
            ("a->b", "a_b"),
            ("a AS as b", "a_AS_as b"),
            ("it's", "it_s"),
            ("*", "_"),
            ("", "_"),
            ("é as è", "é_as_è"),
        ] {
            assert_eq!(taken_name(name), taken.replace("_AS_", "_as_"));
        }
    }
}
