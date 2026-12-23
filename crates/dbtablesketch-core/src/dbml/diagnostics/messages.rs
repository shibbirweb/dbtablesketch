//! Every sentence about a DBML text. They say what is wrong and, where it helps, what to write,
//! in words a person who never saw a grammar knows. A name stands in quotes as written.

use rowan::TextSize;

use super::super::mapping::{DefinedKind, MappingProblemKind, similar_name};
use super::super::parser::{ProblemKind, block_names};
use super::settings_check::{ACTIONS, WantedValue};
use crate::model::Dialect;

/// The most characters of the text that a sentence repeats.
const LONGEST_SHOWN_TEXT: usize = 60;

/// A part of the text as a sentence shows it: on one line and not too long.
pub(super) fn shown(text: &str) -> String {
    let one_line = |character: char| {
        if character.is_control() {
            ' '
        } else {
            character
        }
    };
    let mut characters = text.chars().map(one_line);
    let start: String = characters.by_ref().take(LONGEST_SHOWN_TEXT).collect();
    if characters.next().is_some() {
        format!("{start}...")
    } else {
        start
    }
}

/// ` Did you mean "users"?`, or nothing.
fn suggestion(similar_name: Option<&str>) -> String {
    similar_name
        .map(|name| format!(" Did you mean \"{}\"?", shown(name)))
        .unwrap_or_default()
}

/// `a, b or c`
fn choices(names: &[&str]) -> String {
    match names {
        [] => String::new(),
        [name] => (*name).to_owned(),
        [first_names @ .., last_name] => format!("{} or {last_name}", first_names.join(", ")),
    }
}

fn counted(count: usize, thing: &str) -> String {
    let ending = if count == 1 { "" } else { "s" };
    format!("{count} {thing}{ending}")
}

/// The sentence for a mistake of the grammar, which stands at `written`.
pub(super) fn syntax_message(kind: ProblemKind, written: &str) -> String {
    let text = shown(written);
    match kind {
        ProblemKind::MissingClosingBrace => format!("{text} has no closing }}."),
        ProblemKind::MissingClosingBracket => "This [ has no closing ].".to_owned(),
        ProblemKind::MissingClosingParenthesis => "This ( has no closing ).".to_owned(),
        ProblemKind::MissingOpeningBrace => format!("{text} has no opening {{."),
        ProblemKind::MissingRelationship => {
            "This relationship has no columns. Write for example \"Ref: posts.user_id > \
             users.id\"."
                .to_owned()
        }
        ProblemKind::MissingName => format!("A name is missing after \"{text}\"."),
        ProblemKind::MissingColumnType => {
            if let Some(name) = written.strip_prefix('"').and_then(|n| n.strip_suffix('"')) {
                let name = shown(name);
                format!("Column \"{name}\" needs a type, for example \"{name}\" text.")
            } else {
                format!("Column \"{text}\" needs a type, for example \"{text} text\".")
            }
        }
        ProblemKind::MissingValue => {
            let name = shown(written.trim_end_matches(':').trim_end());
            format!("\"{name}\" needs a value after its colon.")
        }
        ProblemKind::MissingNoteText => {
            "This note needs a text in quotes, for example 'Every order'.".to_owned()
        }
        ProblemKind::MissingRelationshipOperator => format!(
            "\"{text}\" is linked to nothing. Write a sign and the other column after it, for \
             example \"> users.id\"."
        ),
        ProblemKind::MissingEndpoint => {
            format!("A column is missing after \"{text}\". Write for example \"users.id\".")
        }
        ProblemKind::UnmatchedClosingBrace => "This } closes nothing.".to_owned(),
        ProblemKind::UnterminatedText => unterminated_text_message(written),
        ProblemKind::UnknownBlock => unknown_block_message(written),
        ProblemKind::UnreadableLine => "This line cannot be read.".to_owned(),
        ProblemKind::UnexpectedText => "This text does not belong here.".to_owned(),
    }
}

fn unterminated_text_message(written: &str) -> String {
    let forms = [
        ("/*", "This comment has no closing */."),
        ("`", "This expression has no closing `."),
        ("'''", "This text has no closing quotes (''')."),
        ("'", "This text has no closing quote (')."),
    ];
    let form = forms
        .iter()
        .find(|(opening, _)| written.starts_with(opening));
    form.map_or("This text has no closing quote (\").", |(_, message)| {
        message
    })
    .to_owned()
}

fn unknown_block_message(written: &str) -> String {
    let is_part_of_word = |character: char| character.is_alphanumeric() || character == '_';
    let word_length = written
        .find(|character: char| !is_part_of_word(character))
        .unwrap_or(written.len());
    let word = written.get(..word_length).unwrap_or_default();
    if !word.starts_with(char::is_alphabetic) {
        return "This line cannot be read.".to_owned();
    }
    let hint = match similar_name(word, block_names()) {
        Some(name) => suggestion(Some(&name)),
        None => " Use Table, TableGroup, Enum, Ref, Note, Records or Project.".to_owned(),
    };
    format!("\"{}\" is no block DBML knows.{hint}", shown(word))
}

/// The sentence for what the mapping left out or changed. `line_of` gives the line of a place.
pub(super) fn mapping_message(
    kind: &MappingProblemKind,
    line_of: impl Fn(TextSize) -> usize,
) -> String {
    match kind {
        MappingProblemKind::MissingTable { name, similar_name } => format!(
            "There is no table \"{}\".{}",
            shown(name),
            suggestion(similar_name.as_deref())
        ),
        MappingProblemKind::MissingColumn {
            table_name,
            column_name,
            similar_name,
        } => format!(
            "Table \"{}\" has no column \"{}\".{}",
            shown(table_name),
            shown(column_name),
            suggestion(similar_name.as_deref())
        ),
        MappingProblemKind::SideWithoutTable { name } => {
            let name = shown(name);
            format!(
                "\"{name}\" needs a table and a column with a dot between them, for example \
                 \"users.id\"."
            )
        }
        MappingProblemKind::SideWithoutColumns => {
            "This side of the relationship names no column. Write them between the parentheses."
                .to_owned()
        }
        MappingProblemKind::DifferentColumnCounts {
            left_count,
            right_count,
        } => format!(
            "The two sides of this relationship have {left_count} and {right_count} columns; \
             they need the same number."
        ),
        MappingProblemKind::LinkedBefore { first_place } => format!(
            "Line {} links the same columns, so the diagram shows only that relationship.",
            line_of(*first_place)
        ),
        MappingProblemKind::AlreadyDefined {
            defined,
            name,
            first_place,
        } => format!(
            "{} \"{}\" is already defined on line {}.",
            defined_thing(*defined),
            shown(name),
            line_of(*first_place)
        ),
        MappingProblemKind::AliasIsTableName { alias, table_place } => format!(
            "Alias \"{}\" is already the name of the table on line {}.",
            shown(alias),
            line_of(*table_place)
        ),
        MappingProblemKind::IndexWithoutParts => {
            "This index names no column. Write at least one between the parentheses.".to_owned()
        }
        MappingProblemKind::TableInEarlierGroup {
            table_name,
            group_name,
        } => format!(
            "Table \"{}\" is already in the group \"{}\" and stays there.",
            shown(table_name),
            shown(group_name)
        ),
        MappingProblemKind::RecordsWithoutColumns => {
            "These records need the names of their columns, for example \"Records users(id, \
             name)\"."
                .to_owned()
        }
        MappingProblemKind::ColumnNamedTwice => "This column is named twice.".to_owned(),
        MappingProblemKind::TooManyValues {
            value_count,
            column_count,
        } => format!(
            "This row has {} for {}.",
            counted(*value_count, "value"),
            counted(*column_count, "column")
        ),
        MappingProblemKind::ValueTooLarge => number_too_large(),
        MappingProblemKind::UnreadableValue => {
            "This value cannot be read. Write a text in quotes, a number, true, false, null or \
             SQL in backticks."
                .to_owned()
        }
        MappingProblemKind::SecondProject { first_place } => format!(
            "The project is already defined on line {}.",
            line_of(*first_place)
        ),
    }
}

fn defined_thing(defined: DefinedKind) -> &'static str {
    match defined {
        DefinedKind::Table => "Table",
        DefinedKind::Alias => "Alias",
        DefinedKind::Enum => "Enum",
        DefinedKind::Column => "Column",
        DefinedKind::EnumValue => "Value",
        DefinedKind::Group => "Table group",
    }
}

/// `text` between single quotes as DBML writes it.
fn as_dbml_text(text: &str) -> String {
    format!("'{}'", text.replace('\\', "\\\\").replace('\'', "\\'"))
}

// Settings.

pub(super) fn unknown_setting(
    name: &str,
    owner_name: &str,
    known_names: &[&str],
    similar_name: Option<&str>,
) -> String {
    let hint = if similar_name.is_some() {
        suggestion(similar_name)
    } else if known_names.is_empty() {
        String::new()
    } else {
        format!(" Use {}.", choices(known_names))
    };
    format!("\"{}\" is no setting of {owner_name}.{hint}", shown(name))
}

pub(super) fn order_outside_parentheses(order: &str) -> String {
    format!(
        "The order of a column stands inside parentheses, for example \"(created_at [{order}])\"."
    )
}

pub(super) fn setting_takes_no_value(name: &str) -> String {
    format!("\"{name}\" takes no value. Write only \"{name}\".")
}

pub(super) fn setting_needs_value(name: &str, wanted: WantedValue) -> String {
    let (wanted_name, example) = match wanted {
        WantedValue::Text => ("a text in quotes", "'Every order'"),
        WantedValue::Name => ("a name in quotes", "'orders_by_date'"),
        WantedValue::Expression => ("SQL in backticks", "`price > 0`"),
        WantedValue::Color | WantedValue::UnusedColor => ("a color", "#3498DB"),
        WantedValue::Default => (
            "a text in quotes, a number, true, false, null or SQL in backticks",
            "'new'",
        ),
        WantedValue::Action => ("an action", "cascade"),
        WantedValue::IndexType => ("a type", "btree"),
        WantedValue::Relationship => ("a sign and the other column", "> users.id"),
        WantedValue::Nothing | WantedValue::Later => ("a value", "'...'"),
    };
    format!("\"{name}\" needs {wanted_name}, for example \"{name}: {example}\".")
}

pub(super) fn invalid_color(written: &str) -> String {
    format!(
        "\"{}\" is no color. Use 3 or 6 hex digits, for example #3498DB.",
        shown(written)
    )
}

pub(super) fn unknown_action(written: &str) -> String {
    format!(
        "\"{}\" is no action. Use {}.",
        shown(written),
        choices(ACTIONS)
    )
}

pub(super) fn bare_word_default(words: &str) -> String {
    let words = shown(words);
    format!(
        "The default \"{words}\" needs quotes or backticks. Write {} for a text or `{words}` for \
         SQL.",
        as_dbml_text(&words)
    )
}

pub(super) fn number_too_large() -> String {
    "This number is too large.".to_owned()
}

pub(super) fn empty_name() -> String {
    "A name cannot be empty.".to_owned()
}

pub(super) fn empty_expression() -> String {
    "This expression is empty. Write SQL between the backticks.".to_owned()
}

// Notices.

/// CM-05.6 fixes these words.
pub(super) fn not_shown_yet() -> String {
    "Not shown on the diagram yet".to_owned()
}

/// CM-03.8 fixes these words.
pub(super) fn other_dialect(dialect: Dialect) -> String {
    format!(
        "This diagram is {}. Change the dialect in Diagram settings.",
        dialect.display_name()
    )
}

pub(super) fn unused_note_color() -> String {
    "Sticky note colors are not read from the code yet.".to_owned()
}
