//! The entries under `indexes:` of a Laravel Blueprint draft (EX-04.4; `blueprint-indexes.ts`): a
//! word with the names of the columns. Laravel names each index itself, so one it would name like
//! another, or that the database would refuse without what a draft cannot say, is left out and
//! named in the omissions.

use std::collections::HashSet;

use super::blueprint_columns::shown;
use super::draft_table::{DraftIndex, DraftTable, first_word};
use crate::export::laravel::column_types::{INDEX_METHOD, LaravelDialect, SQL_METHOD};
use crate::export::laravel::keys::implied_name;
use crate::export::primary_key::ordered_key_column_ids;
use crate::export::sql::SqlWriter;
use crate::model::{Index, IndexKind, IndexPart, SortOrder, Table};

/// What a unique key of columns that may be empty does in SQL Server, where Laravel makes it.
const EMPTY_VALUES_TEXT: &str =
    "takes empty values as equal, since Laravel leaves none out of a unique key";

/// Whether an entry can name the columns, which Blueprint reads with commas between them.
fn are_names_kept(column_names: &[&str]) -> bool {
    column_names
        .iter()
        .all(|name| !name.contains(',') && *name == name.trim())
}

fn index_text(table: &Table, index: &Index) -> String {
    let parts: Vec<&str> = index
        .parts
        .iter()
        .map(|part| match part {
            IndexPart::Expression { expression, .. } => expression.as_str(),
            IndexPart::Column { column_id, .. } => table
                .columns
                .iter()
                .find(|column| column.id == *column_id)
                .map_or(column_id.as_str(), |column| column.name.as_str()),
        })
        .collect();
    let word = match index.kind {
        IndexKind::Index => "index",
        IndexKind::Unique => "unique index",
        IndexKind::Primary => "primary key",
    };
    let name = own_name(index).map_or_else(String::new, |name| format!(" {name}"));
    shown(&format!("The {word}{name} ({})", parts.join(", ")))
}

fn own_name(index: &Index) -> Option<&str> {
    index.name.as_deref().filter(|name| !name.is_empty())
}

fn is_descending(part: &IndexPart) -> bool {
    match part {
        IndexPart::Column { order, .. } | IndexPart::Expression { order, .. } => {
            *order == SortOrder::Desc
        }
    }
}

fn say_lost(omissions: &mut Vec<String>, text: &str, lost: &[&str]) {
    if !lost.is_empty() {
        omissions.push(format!(
            "{text} loses its {}, since a draft cannot say that",
            lost.join(", ")
        ));
    }
}

/// What the entry of an index does not say.
fn lost_by(index: &Index, algorithm: Option<&str>, writes_length: bool) -> Vec<&'static str> {
    let has_length = |part: &IndexPart| {
        matches!(
            part,
            IndexPart::Column {
                length: Some(_),
                ..
            }
        )
    };
    let mut lost = Vec::new();
    let mut add = |what: &'static str, is_lost: bool| {
        if is_lost {
            lost.push(what);
        }
    };
    add("name", own_name(index).is_some());
    add("order", index.parts.iter().any(is_descending));
    add(
        "length",
        writes_length && index.parts.iter().any(has_length),
    );
    add("method", matches!(algorithm, Some("hash" | "brin")));
    add("comment", !index.comment.is_empty());
    lost
}

/// Adds the indexes of each model; `taken_names` holds the names Laravel gave the indexes before.
pub(super) fn add_indexes(
    draft: &mut DraftTable<'_>,
    laravel: &LaravelDialect,
    writer: &SqlWriter<'_>,
    taken_names: &mut HashSet<String>,
) {
    let table = draft.table;
    let sql = laravel.sql;
    let is_mysql_family = laravel.has_unsigned;
    let database_name = laravel.dialect.display_name();
    let table_name = draft.model.table_name.clone();
    let is_sqlserver = laravel.names_primary_keys;
    // PostgreSQL cuts a long name, and SQLite takes any.
    let is_too_long = |name: &str| {
        (is_mysql_family || is_sqlserver) && name.encode_utf16().count() > sql.maximum_name_length()
    };
    let too_long = format!("the name Laravel gives it is too long for {database_name}");

    let primary_key = ordered_key_column_ids(table, sql);
    for (place, column) in table.columns.iter().enumerate() {
        if !column.unique || matches!(primary_key.as_slice(), [only] if *only == column.id) {
            continue;
        }
        let column_name = draft.column_names[place].clone();
        let name = implied_name(&table_name, &[&column_name], "unique");
        let definition = draft.definition_mut(&column_name);
        match definition.filter(|definition| definition.ends_with(" unique")) {
            Some(definition) if is_too_long(&name) => {
                definition.truncate(definition.len() - " unique".len());
                draft.omissions.push(format!(
                    "{} is not unique, since {too_long}",
                    shown(&column.name)
                ));
            }
            _ => {
                taken_names.insert(name);
                if writer.is_unique_with_nulls(table, column) {
                    draft
                        .omissions
                        .push(format!("{} {EMPTY_VALUES_TEXT}", shown(&column.name)));
                }
            }
        }
    }
    let mut entries = Vec::new();
    let mut omissions = Vec::new();
    // Only SQL Server gets the name Laravel gives the key.
    let is_key_too_long = is_sqlserver && {
        let column_names: Vec<&str> = primary_key
            .iter()
            .filter_map(|id| draft.column_name(id))
            .collect();
        is_too_long(&implied_name(&table_name, &column_names, "primary"))
    };
    if let ([column_id], true) = (primary_key.as_slice(), is_key_too_long) {
        let column_name = draft.column_name(column_id).unwrap_or_default().to_owned();
        if let Some(definition) = draft
            .definition_mut(&column_name)
            .filter(|definition| definition.ends_with(" primary"))
        {
            definition.truncate(definition.len() - " primary".len());
            omissions.push(format!("The primary key is left out, since {too_long}"));
        }
    }
    let mut add_entry = |word: &'static str, column_names: &[&str]| {
        entries.push(DraftIndex {
            word,
            column_names: column_names.iter().map(|name| (*name).to_owned()).collect(),
        });
    };
    let name_of = |column_id: &str| draft.column_name(column_id).unwrap_or_default();
    if primary_key.len() > 1 {
        let column_names: Vec<&str> = primary_key.iter().map(|id| name_of(id)).collect();
        if !are_names_kept(&column_names) {
            omissions.push(
                "The primary key is left out, since a draft cannot name its columns".to_owned(),
            );
        } else if is_key_too_long {
            omissions.push(format!("The primary key is left out, since {too_long}"));
        } else {
            add_entry("primary", &column_names);
        }
    }
    for index in &table.indexes {
        let text = index_text(table, index);
        if index.kind == IndexKind::Primary {
            let mut lost = Vec::new();
            if own_name(index).is_some() && sql.names_primary_keys() {
                lost.push("name");
            }
            if index.parts.iter().any(is_descending) && sql.orders_primary_keys() {
                lost.push("order");
            }
            if !index.comment.is_empty() && sql.has_descriptions() {
                lost.push("comment");
            }
            say_lost(&mut omissions, &text, &lost);
            continue;
        }
        if writer.is_left_out(table, index) {
            omissions.push(shown(&writer.left_out_index_text(table, index)));
            continue;
        }
        let column_names: Vec<&str> = index
            .parts
            .iter()
            .filter_map(|part| match part {
                IndexPart::Column { column_id, .. } => Some(name_of(column_id)),
                IndexPart::Expression { .. } => None,
            })
            .collect();
        let index_method = index.method.as_deref().unwrap_or_default().to_lowercase();
        let made_by = (laravel.index_method)(&index_method);
        let is_plain_method = made_by.method == INDEX_METHOD;
        let word = if is_plain_method && index.kind == IndexKind::Unique {
            "unique"
        } else {
            made_by.method
        };
        let name = implied_name(&table_name, &column_names, word);
        // MySQL makes no index of these without a length, SQL Server none at all, and PostgreSQL
        // none of `json`.
        let without_index = column_names.iter().find(|column_name| {
            let word = first_word(draft.definition(column_name));
            if is_sqlserver {
                return matches!(word, "text" | "binary" | "geometry" | "geography");
            }
            word == "json"
                || (is_mysql_family
                    && matches!(
                        word,
                        "text" | "mediumText" | "longText" | "binary" | "geometry"
                    ))
        });
        let reason = if column_names.len() < index.parts.len() {
            Some("a draft has no indexes of expressions".to_owned())
        } else if !are_names_kept(&column_names) {
            Some("a draft cannot name its columns".to_owned())
        } else if let Some(algorithm) = made_by
            .algorithm
            // The methods whose indexes a btree can stand for.
            .filter(|algorithm| !matches!(*algorithm, "btree" | "hash" | "brin"))
        {
            Some(format!("a draft makes no {algorithm} indexes"))
        } else if made_by.method == SQL_METHOD {
            Some("a draft makes no spatial indexes".to_owned())
        } else if let Some(column_name) = without_index.filter(|_| is_plain_method && is_sqlserver)
        {
            Some(format!("{database_name} makes no index of {column_name}"))
        } else if let Some(column_name) =
            without_index.filter(|_| is_plain_method && !sql.foreign_keys_in_table())
        {
            Some(if is_mysql_family {
                format!("{database_name} needs a length for {column_name}")
            } else {
                format!("{database_name} makes no such index of json")
            })
        } else if is_too_long(&name) {
            Some(too_long.clone())
        } else if taken_names.contains(&name) {
            Some("the draft has one of the same columns".to_owned())
        } else {
            None
        };
        if let Some(reason) = reason {
            omissions.push(format!("{text} is left out, since {}", shown(&reason)));
            continue;
        }
        taken_names.insert(name);
        add_entry(word, &column_names);
        if writer.is_unique_key_with_nulls(table, index) {
            omissions.push(format!("{text} {EMPTY_VALUES_TEXT}"));
        }
        let lost = lost_by(index, made_by.algorithm, sql.writes_index_prefix_length());
        say_lost(&mut omissions, &text, &lost);
    }
    draft.indexes.extend(entries);
    draft.omissions.extend(omissions);
}
