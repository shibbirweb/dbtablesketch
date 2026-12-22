//! What the mapping leaves out or changes, with the names its sentence needs
//! (`diagnostics/messages.rs` has the sentences).

use std::collections::HashSet;

use rowan::{TextRange, TextSize};

/// Something the text says that the model does not hold as written.
#[derive(Clone, Debug, PartialEq, Eq)]
pub struct MappingProblem {
    /// The smallest text that is wrong.
    pub range: TextRange,
    /// What is wrong with it.
    pub kind: MappingProblemKind,
}

/// What a name can belong to.
#[derive(Clone, Copy, Debug, PartialEq, Eq, Hash)]
pub enum DefinedKind {
    /// A `Table` block.
    Table,
    /// The short name of a table.
    Alias,
    /// An `Enum` block.
    Enum,
    /// A column of one table.
    Column,
    /// A value of one enum.
    EnumValue,
    /// A `TableGroup` block.
    Group,
}

/// What can be wrong with the meaning of a text.
#[derive(Clone, Debug, PartialEq, Eq)]
pub enum MappingProblemKind {
    /// No table has this name.
    MissingTable {
        /// The name as written, without quotes.
        name: String,
        /// The only table whose name is almost the same.
        similar_name: Option<String>,
    },
    /// The table has no column of this name.
    MissingColumn {
        /// The table's name.
        table_name: String,
        /// The column's name as written, without quotes.
        column_name: String,
        /// The only column whose name is almost the same.
        similar_name: Option<String>,
    },
    /// One side of a relationship is a name without a table (`> id`).
    SideWithoutTable {
        /// The name.
        name: String,
    },
    /// One side of a relationship has empty parentheses (`users.()`).
    SideWithoutColumns,
    /// The sides of a relationship have different numbers of columns.
    DifferentColumnCounts {
        /// The columns of the first side.
        left_count: usize,
        /// The columns of the second side.
        right_count: usize,
    },
    /// The same columns are linked by another relationship, which stays (D18).
    LinkedBefore {
        /// Where the other one starts.
        first_place: TextSize,
    },
    /// Something else of this kind has the name.
    AlreadyDefined {
        /// What has the name.
        defined: DefinedKind,
        /// The name as written, without quotes.
        name: String,
        /// Where the first one's name starts.
        first_place: TextSize,
    },
    /// An alias is the name of another table.
    AliasIsTableName {
        /// The alias.
        alias: String,
        /// Where that table's name starts.
        table_place: TextSize,
    },
    /// An index has neither a column nor an expression.
    IndexWithoutParts,
    /// An earlier group has the table, which stays there (D19).
    TableInEarlierGroup {
        /// The table's name.
        table_name: String,
        /// The earlier group's name.
        group_name: String,
    },
    /// Records do not say which columns their values are for.
    RecordsWithoutColumns,
    /// A column stands twice in the header of records.
    ColumnNamedTwice,
    /// A row has more values than its records have columns.
    TooManyValues {
        /// The values of the row.
        value_count: usize,
        /// The columns of the records.
        column_count: usize,
    },
    /// A number in a row is larger than a number can be.
    ValueTooLarge,
    /// A value in a row is of no kind that records take.
    UnreadableValue,
    /// A second `Project` block.
    SecondProject {
        /// Where the first one starts.
        first_place: TextSize,
    },
}

impl MappingProblemKind {
    /// Whether a table or a column is missing, which can be because a broken line hides it (D23).
    pub fn is_missing_name(&self) -> bool {
        matches!(self, Self::MissingTable { .. } | Self::MissingColumn { .. })
    }

    /// Whether the text is valid and only the diagram shows something else (D25).
    pub fn is_notice(&self) -> bool {
        matches!(
            self,
            Self::LinkedBefore { .. } | Self::TableInEarlierGroup { .. }
        )
    }
}

/// How many names a search for a similar one looks at. Past that it gives up, so many wrong names
/// in a large text do not take the square of its length.
const SIMILAR_NAME_LIMIT: usize = 500;

/// The longest name, in characters, that gets a suggestion.
const LONGEST_SIMILAR_NAME: usize = 100;

/// The only one of `names` that is `written` in another case or one edit away: a character added,
/// left out or changed, or two neighbors swapped.
pub fn similar_name<'name>(
    written: &str,
    names: impl Iterator<Item = &'name str>,
) -> Option<String> {
    // One letter is one edit from every other.
    let written = lower_case_characters(written).filter(|characters| characters.len() > 1)?;
    let mut similar_names: HashSet<&str> = HashSet::new();
    for (position, name) in names.enumerate() {
        if position == SIMILAR_NAME_LIMIT {
            return None;
        }
        let is_similar = lower_case_characters(name)
            .is_some_and(|characters| is_one_edit_away(&written, &characters));
        if is_similar {
            similar_names.insert(name);
        }
    }
    let mut similar_names = similar_names.into_iter();
    let only_name = similar_names.next()?;
    similar_names.next().is_none().then(|| only_name.to_owned())
}

/// The characters to compare; `None` when there are too many.
fn lower_case_characters(name: &str) -> Option<Vec<char>> {
    let characters: Vec<char> = name
        .chars()
        .take(LONGEST_SIMILAR_NAME + 1)
        .flat_map(char::to_lowercase)
        .collect();
    (characters.len() <= LONGEST_SIMILAR_NAME).then_some(characters)
}

/// Whether the names are the same or one edit apart.
fn is_one_edit_away(first: &[char], second: &[char]) -> bool {
    let same_start = first
        .iter()
        .zip(second)
        .take_while(|(first_character, second_character)| first_character == second_character)
        .count();
    let first = first.get(same_start..).unwrap_or_default();
    let second = second.get(same_start..).unwrap_or_default();
    let same_end = first
        .iter()
        .rev()
        .zip(second.iter().rev())
        .take_while(|(first_character, second_character)| first_character == second_character)
        .count();
    let first = first.get(..first.len() - same_end).unwrap_or_default();
    let second = second.get(..second.len() - same_end).unwrap_or_default();
    match (first, second) {
        ([], [] | [_]) | ([_], [] | [_]) => true,
        ([first_left, first_right], [second_left, second_right]) => {
            first_left == second_right && first_right == second_left
        }
        _ => false,
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn a_similar_name_is_one_edit_away_and_the_only_one() {
        let names = ["users", "posts", "order_items"];
        let similar = |written: &str| similar_name(written, names.into_iter());
        for written in ["user", "userss", "usens", "usres", "USERS", "suers"] {
            assert_eq!(similar(written).as_deref(), Some("users"), "{written}");
        }
        for written in ["usr", "people", "resus", "", "u"] {
            assert_eq!(similar(written), None, "{written}");
        }
        assert_eq!(similar_name("cat", ["car", "cap"].into_iter()), None);
        assert_eq!(
            similar_name("cat", ["car", "car"].into_iter()).as_deref(),
            Some("car")
        );
    }

    #[test]
    fn the_search_gives_up_past_its_limits() {
        let names = vec!["other_name"; SIMILAR_NAME_LIMIT];
        let with_users = |names: &[&'static str]| -> Option<String> {
            similar_name("usrs", ["users"].into_iter().chain(names.iter().copied()))
        };
        assert_eq!(with_users(&names[1..]).as_deref(), Some("users"));
        assert_eq!(with_users(&names), None);
        let long_name = "a".repeat(LONGEST_SIMILAR_NAME + 1);
        assert_eq!(
            similar_name(&long_name, [long_name.as_str()].into_iter()),
            None
        );
    }
}
