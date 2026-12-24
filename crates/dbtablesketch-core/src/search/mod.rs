//! Search over table and column names (`09-core-interface.md`, `search`; `search.ts` in the
//! TypeScript core): exact names first, then names that start with the query, contain it, or
//! hold its letters in order. A query with a dot, such as `users.em`, matches columns by table
//! and column name. The `contains` match keeps only names that hold the query as written,
//! ignoring case (the Tables list search, NV-07). The `qualified` match lists tables whose name
//! contains the query and columns whose `table.column` contains it, in diagram order (the
//! command palette, NV-03). Where a table is outside the default schema, a query with a dot also
//! reads its name with the schema before it, such as `core.users` (DB-09.3). Lengths and positions count UTF-16 code units, as JavaScript strings
//! do, so scores are equal on every name.

mod name_order;

use std::collections::HashMap;

use serde::{Deserialize, Serialize};

use crate::column_type_text::column_type_text;
use crate::model::{Diagram, Id, Table};
use crate::schema_names::shown_schema_names;

pub use name_order::locale_compare;

/// How `search` matches names.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Default, Serialize, Deserialize)]
#[cfg_attr(feature = "typescript", derive(ts_rs::TS), ts(export))]
#[serde(rename_all = "snake_case")]
pub enum SearchMatchRule {
    /// Ranked: exact, start, contains, then letters in order; `table.column` splits.
    #[default]
    Fuzzy,
    /// Only names that hold the query as written, ranked the same way.
    Contains,
    /// Tables and `table.column` text that contain the query, in diagram order.
    Qualified,
}

/// Whether a match is a table or a column.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[cfg_attr(feature = "typescript", derive(ts_rs::TS), ts(export))]
#[serde(rename_all = "snake_case")]
pub enum SearchMatchKind {
    /// A table.
    Table,
    /// A column, with its table in `table_id`.
    Column,
}

/// One match (`search`'s `matches`).
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[cfg_attr(feature = "typescript", derive(ts_rs::TS), ts(export))]
#[serde(deny_unknown_fields)]
pub struct SearchMatch {
    /// A table or a column.
    pub kind: SearchMatchKind,
    /// The table's or column's id.
    pub id: Id,
    /// The table, or the column's table.
    pub table_id: Id,
    /// The name as written.
    pub name: String,
    /// From 0 to 1, rounded to three decimals.
    pub score: f64,
    /// A column's type as people read it; left out for tables.
    #[serde(skip_serializing_if = "Option::is_none")]
    #[cfg_attr(feature = "typescript", ts(optional))]
    pub column_type: Option<String>,
}

/// JavaScript's `String.prototype.indexOf` on UTF-16 code units, from `from`.
fn index_of(text: &[u16], query: &[u16], from: usize) -> Option<usize> {
    let from = from.min(text.len());
    if query.is_empty() {
        return Some(from);
    }
    text[from..]
        .windows(query.len())
        .position(|window| window == query)
        .map(|position| position + from)
}

/// A count of code units as a number.
fn length_number(length: usize) -> f64 {
    length as f64
}

/// How well `text` matches `query` (both lower case), from 0 (no match) to 1 (the same).
pub fn match_score(query: &str, text: &str) -> f64 {
    let query_units: Vec<u16> = query.encode_utf16().collect();
    let text_units: Vec<u16> = text.encode_utf16().collect();
    if query_units.is_empty() {
        return 0.0;
    }
    if text_units == query_units {
        return 1.0;
    }
    let length_penalty =
        ((length_number(text_units.len()) - length_number(query_units.len())) / 1000.0).min(0.09);
    if text_units.starts_with(&query_units) {
        return 0.9 - length_penalty;
    }
    if let Some(position) = index_of(&text_units, &query_units, 0) {
        return 0.7 - length_penalty - (length_number(position) / 1000.0).min(0.05);
    }
    let mut search_from = 0;
    let mut gaps = 0;
    let mut letter_units = [0u16; 2];
    for letter in query.chars() {
        let letter_units = letter.encode_utf16(&mut letter_units);
        let Some(found) = index_of(&text_units, letter_units, search_from) else {
            return 0.0;
        };
        gaps += found - search_from;
        search_from = found + 1;
    }
    (0.4 - length_number(gaps) / 100.0 - length_penalty).max(0.05)
}

/// JavaScript's `String.prototype.trim`: white space and line ends, the byte order mark too.
fn javascript_trim(text: &str) -> &str {
    text.trim_matches(|character: char| {
        character == '\u{feff}' || (character.is_whitespace() && character != '\u{85}')
    })
}

/// `Math.round(score * 1000) / 1000`, for scores of 0 or more.
fn rounded_score(score: f64) -> f64 {
    (score * 1000.0).round() / 1000.0
}

/// What a query with a dot also finds before the name of each table outside the default schema, by
/// schema id: the schema in lower case and a dot. Empty for a query without one.
fn schema_prefixes<'document>(
    document: &'document Diagram,
    normalized: &str,
) -> HashMap<&'document str, String> {
    if !normalized.contains('.') {
        return HashMap::new();
    }
    let with_dot = |(id, name): (&'document str, &str)| (id, format!("{}.", name.to_lowercase()));
    shown_schema_names(document)
        .into_iter()
        .map(with_dot)
        .collect()
}

/// The matches for `query`, best first, at most `limit` of them.
pub fn search_document(
    document: &Diagram,
    query: &str,
    limit: usize,
    match_rule: SearchMatchRule,
) -> Vec<SearchMatch> {
    let normalized = javascript_trim(query).to_lowercase();
    if normalized.is_empty() || limit == 0 {
        return Vec::new();
    }
    let enum_names: HashMap<Id, String> = document
        .schema
        .enums
        .iter()
        .map(|named_enum| (named_enum.id.clone(), named_enum.name.clone()))
        .collect();
    let prefixes = schema_prefixes(document, &normalized);
    if match_rule == SearchMatchRule::Qualified {
        let mut matches = qualified_matches(document, &normalized, &enum_names, &prefixes);
        matches.truncate(limit);
        return matches;
    }
    let is_contains_only = match_rule == SearchMatchRule::Contains;
    let name_score = |text: &str| {
        if is_contains_only && !text.contains(normalized.as_str()) {
            0.0
        } else {
            match_score(&normalized, text)
        }
    };
    let mut matches = Vec::new();
    let mut add = |kind, id: &Id, table_id: &Id, name: &str, score: f64, column_type| {
        if score <= 0.0 {
            return;
        }
        matches.push(SearchMatch {
            kind,
            id: id.clone(),
            table_id: table_id.clone(),
            name: name.to_string(),
            score: rounded_score(score),
            column_type,
        });
    };
    for table in &document.schema.tables {
        let table_name = table.name.to_lowercase();
        let prefix = prefix_of(&prefixes, table);
        let qualified_name = format!("{prefix}{table_name}");
        let dotted_parts = if is_contains_only {
            None
        } else {
            // `core.users.em` is a column of `core.users`; `core.users` can be one of a table `core`.
            let in_schema = normalized.strip_prefix(prefix);
            in_schema
                .and_then(|rest| rest.split_once('.'))
                .or_else(|| normalized.split_once('.'))
        };
        if let Some((table_part, column_part)) = dotted_parts {
            if !prefix.is_empty() && qualified_name.contains(&normalized) {
                let score = match_score(&normalized, &qualified_name);
                let kind = SearchMatchKind::Table;
                add(kind, &table.id, &table.id, &table.name, score, None);
            }
            let table_score = match_score(table_part, &table_name);
            if table_score == 0.0 {
                continue;
            }
            for column in &table.columns {
                let column_score = if column_part.is_empty() {
                    0.5
                } else {
                    match_score(column_part, &column.name.to_lowercase())
                };
                let score = if column_score > 0.0 {
                    f64::midpoint(table_score, column_score)
                } else {
                    0.0
                };
                let column_type = column_type_text(&column.column_type, &enum_names);
                add(
                    SearchMatchKind::Column,
                    &column.id,
                    &table.id,
                    &column.name,
                    score,
                    Some(column_type),
                );
            }
            continue;
        }
        add(
            SearchMatchKind::Table,
            &table.id,
            &table.id,
            &table.name,
            name_score(&qualified_name),
            None,
        );
        for column in &table.columns {
            // A column ranks just below a table with the same score, so tables lead.
            let column_type = column_type_text(&column.column_type, &enum_names);
            add(
                SearchMatchKind::Column,
                &column.id,
                &table.id,
                &column.name,
                name_score(&column.name.to_lowercase()) * 0.98,
                Some(column_type),
            );
        }
    }
    matches.sort_by(|first, second| {
        second
            .score
            .total_cmp(&first.score)
            .then_with(|| locale_compare(&first.name, &second.name))
            .then_with(|| locale_compare(&first.id, &second.id))
    });
    matches.truncate(limit);
    matches
}

/// The prefix of a table's schema, empty when it has none to show.
fn prefix_of<'prefix>(prefixes: &'prefix HashMap<&str, String>, table: &Table) -> &'prefix str {
    let schema_id = table.schema_id.as_deref();
    schema_id
        .and_then(|schema_id| prefixes.get(schema_id))
        .map_or("", String::as_str)
}

/// Tables whose name contains `normalized` and columns whose `table.column` contains it, in
/// diagram order: each table, then its columns (the command palette, NV-03).
fn qualified_matches(
    document: &Diagram,
    normalized: &str,
    enum_names: &HashMap<Id, String>,
    prefixes: &HashMap<&str, String>,
) -> Vec<SearchMatch> {
    let mut matches = Vec::new();
    for table in &document.schema.tables {
        let table_name = format!(
            "{}{}",
            prefix_of(prefixes, table),
            table.name.to_lowercase()
        );
        if table_name.contains(normalized) {
            matches.push(SearchMatch {
                kind: SearchMatchKind::Table,
                id: table.id.clone(),
                table_id: table.id.clone(),
                name: table.name.clone(),
                score: 1.0,
                column_type: None,
            });
        }
        for column in &table.columns {
            let qualified_name = format!("{table_name}.{}", column.name.to_lowercase());
            if qualified_name.contains(normalized) {
                matches.push(SearchMatch {
                    kind: SearchMatchKind::Column,
                    id: column.id.clone(),
                    table_id: table.id.clone(),
                    name: column.name.clone(),
                    score: 1.0,
                    column_type: Some(column_type_text(&column.column_type, enum_names)),
                });
            }
        }
    }
    matches
}
