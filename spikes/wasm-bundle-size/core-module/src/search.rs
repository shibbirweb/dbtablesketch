//! Search over table and column names, following `apps/web/src/lib/core/ts-core/search.ts`:
//! `fuzzy` (exact names first, then names that start with the query, contain it, or hold its
//! letters in order; `table.column` matches columns by both names), `contains` and `qualified`.
//! Positions count characters where the TypeScript core counts UTF-16 code units, and names sort
//! by code point where it uses `localeCompare`.

use std::collections::HashMap;

use serde::{Deserialize, Serialize};

use crate::model::{ColumnType, Diagram, TypeParam};

#[derive(Debug, Clone, Copy, PartialEq, Eq, Deserialize, Default)]
#[serde(rename_all = "snake_case")]
pub enum SearchMatchRule {
    #[default]
    Fuzzy,
    Contains,
    Qualified,
}

#[derive(Debug, Deserialize)]
pub struct SearchPayload {
    pub query: String,
    pub limit: i64,
    #[serde(default, rename = "match")]
    pub match_rule: Option<SearchMatchRule>,
}

#[derive(Debug, Clone, Copy, Serialize)]
#[serde(rename_all = "snake_case")]
pub enum SearchMatchKind {
    Table,
    Column,
}

#[derive(Debug, Clone, Serialize)]
pub struct SearchMatch {
    pub kind: SearchMatchKind,
    pub id: String,
    pub table_id: String,
    pub name: String,
    pub score: f64,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub column_type: Option<String>,
}

#[derive(Debug, Serialize)]
pub struct SearchResult {
    pub matches: Vec<SearchMatch>,
}

/// The character position where `query` starts in `text`, searching from `start`.
fn position_of(text: &[char], query: &[char], start: usize) -> Option<usize> {
    if query.is_empty() {
        return Some(start.min(text.len()));
    }
    if query.len() > text.len() {
        return None;
    }
    (start..=text.len() - query.len()).find(|&position| text[position..].starts_with(query))
}

/// How well `text` matches `query` (both lower case), from 0 (no match) to 1 (the same).
pub fn match_score(query: &str, text: &str) -> f64 {
    let query_characters: Vec<char> = query.chars().collect();
    let text_characters: Vec<char> = text.chars().collect();
    if query_characters.is_empty() {
        return 0.0;
    }
    if text_characters == query_characters {
        return 1.0;
    }
    let length_penalty = f64::min(
        0.09,
        (text_characters.len() as f64 - query_characters.len() as f64) / 1000.0,
    );
    if text_characters.starts_with(&query_characters) {
        return 0.9 - length_penalty;
    }
    if let Some(position) = position_of(&text_characters, &query_characters, 0) {
        return 0.7 - length_penalty - f64::min(0.05, position as f64 / 1000.0);
    }
    let mut search_from = 0;
    let mut gaps = 0usize;
    for letter in &query_characters {
        let Some(found) = position_of(&text_characters, std::slice::from_ref(letter), search_from)
        else {
            return 0.0;
        };
        gaps += found - search_from;
        search_from = found + 1;
    }
    f64::max(0.05, 0.4 - gaps as f64 / 100.0 - length_penalty)
}

/// A column type as people read it: `char(36)`, `decimal(19,2)`, `text[]`, an enum's name.
pub fn column_type_text(column_type: &ColumnType, enum_names: &HashMap<&str, &str>) -> String {
    let array_suffix = "[]".repeat(column_type.array_dims() as usize);
    match column_type {
        ColumnType::NamedEnum { enum_id, .. } => {
            let name = enum_names.get(enum_id.as_str()).copied().unwrap_or("enum");
            format!("{name}{array_suffix}")
        }
        ColumnType::Named { name, params, .. } => {
            let params_text = if params.is_empty() {
                String::new()
            } else {
                let written: Vec<String> = params.iter().map(type_param_text).collect();
                format!("({})", written.join(","))
            };
            format!("{name}{params_text}{array_suffix}")
        }
    }
}

pub fn type_param_text(param: &TypeParam) -> String {
    match param {
        TypeParam::Number(number) => number.to_string(),
        TypeParam::Text(text) => text.clone(),
    }
}

fn round_score(score: f64) -> f64 {
    (score * 1000.0).round() / 1000.0
}

pub fn search_document(
    document: &Diagram,
    query: &str,
    limit: i64,
    match_rule: SearchMatchRule,
) -> Vec<SearchMatch> {
    let normalized = query.trim().to_lowercase();
    if normalized.is_empty() || limit <= 0 {
        return Vec::new();
    }
    let limit = limit as usize;
    let enum_names: HashMap<&str, &str> = document
        .schema
        .enums
        .iter()
        .map(|named_enum| (named_enum.id.as_str(), named_enum.name.as_str()))
        .collect();
    if match_rule == SearchMatchRule::Qualified {
        let mut matches = qualified_matches(document, &normalized, &enum_names);
        matches.truncate(limit);
        return matches;
    }
    let is_contains_only = match_rule == SearchMatchRule::Contains;
    let name_score = |text: &str| -> f64 {
        if is_contains_only && !text.contains(normalized.as_str()) {
            0.0
        } else {
            match_score(&normalized, text)
        }
    };
    let qualified_parts = if !is_contains_only {
        normalized.split_once('.')
    } else {
        None
    };
    let mut matches: Vec<SearchMatch> = Vec::new();
    let mut add = |kind: SearchMatchKind,
                   id: &str,
                   table_id: &str,
                   name: &str,
                   score: f64,
                   column_type: Option<String>| {
        if score <= 0.0 {
            return;
        }
        matches.push(SearchMatch {
            kind,
            id: id.to_owned(),
            table_id: table_id.to_owned(),
            name: name.to_owned(),
            score: round_score(score),
            column_type,
        });
    };
    for table in &document.schema.tables {
        let table_name = table.name.to_lowercase();
        if let Some((table_part, column_part)) = qualified_parts {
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
                    (table_score + column_score) / 2.0
                } else {
                    0.0
                };
                add(
                    SearchMatchKind::Column,
                    &column.id,
                    &table.id,
                    &column.name,
                    score,
                    Some(column_type_text(&column.column_type, &enum_names)),
                );
            }
            continue;
        }
        add(
            SearchMatchKind::Table,
            &table.id,
            &table.id,
            &table.name,
            name_score(&table_name),
            None,
        );
        for column in &table.columns {
            // A column ranks just below a table with the same score, so tables lead.
            add(
                SearchMatchKind::Column,
                &column.id,
                &table.id,
                &column.name,
                name_score(&column.name.to_lowercase()) * 0.98,
                Some(column_type_text(&column.column_type, &enum_names)),
            );
        }
    }
    matches.sort_by(|first, second| {
        second
            .score
            .total_cmp(&first.score)
            .then_with(|| first.name.cmp(&second.name))
            .then_with(|| first.id.cmp(&second.id))
    });
    matches.truncate(limit);
    matches
}

/// Tables whose name contains `normalized` and columns whose `table.column` contains it, in
/// diagram order: each table, then its columns (the command palette, NV-03).
fn qualified_matches(
    document: &Diagram,
    normalized: &str,
    enum_names: &HashMap<&str, &str>,
) -> Vec<SearchMatch> {
    let mut matches = Vec::new();
    for table in &document.schema.tables {
        let table_name = table.name.to_lowercase();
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
