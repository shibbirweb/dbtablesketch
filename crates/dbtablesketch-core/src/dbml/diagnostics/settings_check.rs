//! Which settings each part of a text takes and what each of them wants after its colon.

use super::super::literals::expression_value;
use super::super::mapping::similar_name;
use super::super::syntax_kind::SyntaxKind;
use super::super::syntax_tree::{SyntaxNode, SyntaxToken};
use super::super::syntax_view::{SettingSyntax, SyntaxView, ValueSyntax};
use super::{Finding, messages};

/// What a setting wants after its colon.
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub(super) enum WantedValue {
    /// No value and no colon.
    Nothing,
    /// A text in quotes.
    Text,
    /// A text in quotes that is a name, so not an empty one.
    Name,
    /// SQL in backticks.
    Expression,
    /// A color.
    Color,
    /// A color that the diagram does not use (D20 of the dbml-parser plan).
    UnusedColor,
    /// What a column holds when nothing is given.
    Default,
    /// What happens to a row when the one it points at changes.
    Action,
    /// The method of an index.
    IndexType,
    /// A sign and the other column.
    Relationship,
    /// Anything: the app does not read the setting yet.
    Later,
}

/// The settings of one part of a text.
struct SettingRules {
    /// The part they stand on.
    owner: SyntaxKind,
    /// Its name in a sentence, with `a` or `an`.
    owner_name: &'static str,
    settings: &'static [(&'static str, WantedValue)],
}

const RELATIONSHIP_SETTINGS: &[(&str, WantedValue)] = &[
    ("delete", WantedValue::Action),
    ("update", WantedValue::Action),
    ("color", WantedValue::Color),
    ("note", WantedValue::Text),
    ("inactive", WantedValue::Later),
];

const SETTING_RULES: &[SettingRules] = &[
    SettingRules {
        owner: SyntaxKind::Table,
        owner_name: "a table",
        settings: &[
            ("headercolor", WantedValue::Color),
            ("note", WantedValue::Text),
        ],
    },
    SettingRules {
        owner: SyntaxKind::Column,
        owner_name: "a column",
        settings: &[
            ("pk", WantedValue::Nothing),
            ("primary key", WantedValue::Nothing),
            ("null", WantedValue::Nothing),
            ("not null", WantedValue::Nothing),
            ("unique", WantedValue::Nothing),
            ("increment", WantedValue::Nothing),
            ("default", WantedValue::Default),
            ("check", WantedValue::Expression),
            ("ref", WantedValue::Relationship),
            ("note", WantedValue::Text),
            ("dep", WantedValue::Later),
            ("example", WantedValue::Later),
        ],
    },
    SettingRules {
        owner: SyntaxKind::Index,
        owner_name: "an index",
        settings: &[
            ("pk", WantedValue::Nothing),
            ("primary key", WantedValue::Nothing),
            ("unique", WantedValue::Nothing),
            ("name", WantedValue::Name),
            ("type", WantedValue::IndexType),
            ("note", WantedValue::Text),
        ],
    },
    SettingRules {
        owner: SyntaxKind::IndexPart,
        owner_name: "a column in an index",
        settings: &[
            ("asc", WantedValue::Nothing),
            ("desc", WantedValue::Nothing),
        ],
    },
    SettingRules {
        owner: SyntaxKind::Check,
        owner_name: "a check",
        settings: &[("name", WantedValue::Name)],
    },
    SettingRules {
        owner: SyntaxKind::Enum,
        owner_name: "an enum",
        settings: &[("note", WantedValue::Text)],
    },
    SettingRules {
        owner: SyntaxKind::EnumValue,
        owner_name: "an enum value",
        settings: &[("note", WantedValue::Text)],
    },
    SettingRules {
        owner: SyntaxKind::Relationship,
        owner_name: "a relationship",
        settings: RELATIONSHIP_SETTINGS,
    },
    SettingRules {
        owner: SyntaxKind::RelationshipLine,
        owner_name: "a relationship",
        settings: RELATIONSHIP_SETTINGS,
    },
    SettingRules {
        owner: SyntaxKind::TableGroup,
        owner_name: "a table group",
        settings: &[("color", WantedValue::Color), ("note", WantedValue::Text)],
    },
    SettingRules {
        owner: SyntaxKind::StickyNote,
        owner_name: "a sticky note",
        settings: &[("color", WantedValue::UnusedColor)],
    },
    SettingRules {
        owner: SyntaxKind::Project,
        owner_name: "a project",
        settings: &[],
    },
    SettingRules {
        owner: SyntaxKind::Records,
        owner_name: "records",
        settings: &[],
    },
];

/// The words `delete` and `update` take.
pub(super) const ACTIONS: &[&str] = &[
    "cascade",
    "restrict",
    "set null",
    "set default",
    "no action",
];

/// Checks every setting between the brackets of `settings`.
pub(super) fn check_settings(settings: &SyntaxNode, findings: &mut Vec<Finding>) {
    let owner = settings.parent().map(|parent| parent.kind());
    let Some(rules) = SETTING_RULES
        .iter()
        .find(|rules| Some(rules.owner) == owner)
    else {
        return;
    };
    findings.extend(
        settings
            .children()
            .filter_map(SettingSyntax::cast)
            .filter_map(|setting| check_setting(&setting, rules)),
    );
}

fn check_setting(setting: &SettingSyntax, rules: &SettingRules) -> Option<Finding> {
    let name = setting.name();
    let wanted = rules
        .settings
        .iter()
        .find(|(known_name, _)| *known_name == name)
        .map(|(_, wanted)| *wanted);
    let Some(wanted) = wanted else {
        // A custom property (D24 of the dbml-parser plan).
        if setting.has_colon() {
            return Some(Finding::notice(setting.range(), messages::not_shown_yet()));
        }
        return Some(Finding::error(
            setting.range(),
            unknown_setting_message(&name, rules),
        ));
    };
    if wanted == WantedValue::Later {
        return Some(Finding::notice(setting.range(), messages::not_shown_yet()));
    }
    if wanted == WantedValue::Nothing {
        return setting
            .has_colon()
            .then(|| Finding::error(setting.range(), messages::setting_takes_no_value(&name)));
    }
    let Some(value) = setting.value() else {
        // With a colon the grammar has reported it.
        return (!setting.has_colon()).then(|| {
            Finding::error(
                setting.range(),
                messages::setting_needs_value(&name, wanted),
            )
        });
    };
    check_value(&name, &value, wanted)
}

fn unknown_setting_message(name: &str, rules: &SettingRules) -> String {
    let is_order = matches!(name, "asc" | "desc");
    if is_order && rules.owner == SyntaxKind::Index {
        return messages::order_outside_parentheses(name);
    }
    let known_names: Vec<&str> = rules
        .settings
        .iter()
        .filter(|(_, wanted)| *wanted != WantedValue::Later)
        .map(|(known_name, _)| *known_name)
        .collect();
    let suggestion = similar_name(name, known_names.iter().copied());
    messages::unknown_setting(name, rules.owner_name, &known_names, suggestion.as_deref())
}

/// Checks the value a setting has; `None` when it is what the setting wants.
fn check_value(name: &str, value: &ValueSyntax, wanted: WantedValue) -> Option<Finding> {
    let range = value.range();
    let written = value.syntax().text().to_string();
    let is_empty_expression =
        value_tokens(value).any(|expression| is_empty_expression(&expression));
    let message = match wanted {
        WantedValue::Text if value.text().is_some() => return None,
        WantedValue::Name => match value.text() {
            Some(text) if text.is_empty() => messages::empty_name(),
            Some(_) => return None,
            None => messages::setting_needs_value(name, wanted),
        },
        WantedValue::Expression if is_empty_expression => messages::empty_expression(),
        WantedValue::Expression if value.expression().is_some() => return None,
        WantedValue::Color if value.color().is_some() => return None,
        WantedValue::UnusedColor if value.color().is_some() => {
            return Some(Finding::notice(range, messages::unused_note_color()));
        }
        WantedValue::Color | WantedValue::UnusedColor => messages::invalid_color(&written),
        WantedValue::Action => {
            let is_action = value.words().is_some_and(|words| {
                ACTIONS
                    .iter()
                    .any(|action| action.eq_ignore_ascii_case(&words))
            });
            if is_action {
                return None;
            }
            messages::unknown_action(&written)
        }
        WantedValue::IndexType => {
            let index_type = value.words().or_else(|| value.text());
            if index_type.is_some_and(|index_type| !index_type.is_empty()) {
                return None;
            }
            messages::setting_needs_value(name, wanted)
        }
        // A side that is missing after the sign is reported by the grammar.
        WantedValue::Relationship if has_operator(value) => return None,
        WantedValue::Default => return check_default(name, value),
        _ => messages::setting_needs_value(name, wanted),
    };
    Some(Finding::error(range, message))
}

fn check_default(name: &str, value: &ValueSyntax) -> Option<Finding> {
    let has_value = value.text().is_some()
        || value.expression().is_some()
        || value.number().is_some()
        || value.dotted_name().is_some();
    if has_value {
        return None;
    }
    let message = match value.words() {
        Some(words)
            if ["true", "false", "null"]
                .iter()
                .any(|word| word.eq_ignore_ascii_case(&words)) =>
        {
            return None;
        }
        Some(words) => messages::bare_word_default(&words),
        None if value.is_written_as_number() => messages::number_too_large(),
        None => messages::setting_needs_value(name, WantedValue::Default),
    };
    Some(Finding::error(value.range(), message))
}

fn has_operator(value: &ValueSyntax) -> bool {
    value
        .syntax()
        .children()
        .any(|part| part.kind() == SyntaxKind::RelationshipOperator)
}

fn value_tokens(value: &ValueSyntax) -> impl Iterator<Item = SyntaxToken> {
    super::tokens_in(value.syntax())
}

/// Whether a token is an expression without any SQL in it, which the file format refuses.
pub(super) fn is_empty_expression(token: &SyntaxToken) -> bool {
    expression_value(token).is_some_and(|expression| expression.is_empty())
}
