//! The two references the extraction is compared with: the catalog counts the TypeScript tests
//! hold, and what the TypeScript importer reads from the same dump
//! (`results/typescript-counts.json`, written by `typescript-counts.ts`).

use std::fs;
use std::path::Path;

use serde_json::Value;

/// Counts from the source database's catalog (`real-dumps.test.ts`) or counted by hand from the
/// fixture (`hosted-dumps.test.ts`).
pub struct CatalogCounts {
    pub tables: usize,
    pub columns: usize,
    pub relationships: usize,
    pub indexes: usize,
}

/// The catalog counts of a fixture, by its path; the two online shop dumps have none.
pub fn catalog_counts(relative_path: &str) -> Option<CatalogCounts> {
    let (tables, columns, relationships, indexes) = match relative_path {
        "hosted-dumps/supabase.sql" => (4, 19, 5, 3),
        "hosted-dumps/neon.sql" => (3, 14, 3, 3),
        "hosted-dumps/rds-postgresql.sql" => (3, 14, 2, 3),
        "hosted-dumps/planetscale.sql" => (4, 18, 3, 3),
        "hosted-dumps/rds-mysql.sql" => (3, 15, 2, 2),
        "real-dumps/sakila/mysql.sql" => (16, 90, 22, 27),
        "real-dumps/chinook/mysql.sql" => (11, 64, 11, 12),
        "real-dumps/mediawiki/mysql.sql" => (66, 400, 0, 146),
        "real-dumps/pagila/postgresql.sql" => (70, 476, 36, 140),
        "real-dumps/chinook/postgresql.sql" => (11, 64, 11, 12),
        "real-dumps/adventureworks/postgresql.sql" => (68, 456, 89, 23),
        _ => return None,
    };
    Some(CatalogCounts {
        tables,
        columns,
        relationships,
        indexes,
    })
}

/// What the TypeScript importer read from one dump: the names, from which every count follows.
pub struct TypescriptCounts {
    pub table_names: Vec<String>,
    pub column_names: Vec<String>,
    pub relationship_names: Vec<String>,
    pub index_names: Vec<String>,
    pub commented_table_names: Vec<String>,
    pub commented_column_names: Vec<String>,
    pub enums: usize,
    pub enum_columns: usize,
}

/// Every dump's TypeScript counts by fixture path, or the reason they cannot be read.
pub fn read_typescript_counts(path: &Path) -> Result<Vec<(String, TypescriptCounts)>, String> {
    let text = fs::read_to_string(path).map_err(|error| {
        format!(
            "{} cannot be read ({error}); run `bun spikes/sqlparser-coverage/typescript-counts.ts` from the repository root first",
            path.display()
        )
    })?;
    let dumps: Value = serde_json::from_str(&text).map_err(|error| error.to_string())?;
    let dumps = dumps.as_array().ok_or("the file holds no list")?;
    Ok(dumps
        .iter()
        .map(|dump| {
            let relative_path = dump["relative_path"].as_str().unwrap_or("").to_string();
            let counts = TypescriptCounts {
                table_names: string_list(&dump["table_names"]),
                column_names: string_list(&dump["column_names"]),
                relationship_names: string_list(&dump["relationship_names"]),
                index_names: string_list(&dump["index_names"]),
                commented_table_names: string_list(&dump["commented_table_names"]),
                commented_column_names: string_list(&dump["commented_column_names"]),
                enums: dump["enums"].as_u64().unwrap_or(0) as usize,
                enum_columns: dump["enum_columns"].as_u64().unwrap_or(0) as usize,
            };
            (relative_path, counts)
        })
        .collect())
}

fn string_list(value: &Value) -> Vec<String> {
    value
        .as_array()
        .map(|items| {
            items
                .iter()
                .filter_map(Value::as_str)
                .map(str::to_string)
                .collect()
        })
        .unwrap_or_default()
}
