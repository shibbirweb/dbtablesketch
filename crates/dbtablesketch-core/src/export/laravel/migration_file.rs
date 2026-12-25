//! One migration file as `php artisan make:migration` writes it in Laravel 13 (EX-03.1;
//! `migration-file.ts`): an anonymous class whose `up()` and `down()` run with foreign key checks
//! off (EX-03.3).

use std::collections::HashSet;

use super::php_text::{php_comment_lines, php_text};
use crate::export::ExportedFile;
use crate::timestamps::civil_date_from_days;

/// Lines of PHP that belong together. A line may hold line breaks of its own, inside a PHP string,
/// so only its start may be indented.
pub(super) type PhpBlock = Vec<String>;

/// What one migration file holds.
pub(super) struct Migration {
    /// What the file name says after the time, `create_users_table`.
    pub name: String,
    /// Texts for the `//` lines at the top of the file.
    pub comments: Vec<String>,
    pub up: Vec<PhpBlock>,
    pub down: Vec<PhpBlock>,
}

fn indented(lines: &[String], depth: usize) -> impl Iterator<Item = String> {
    let indent = "    ".repeat(depth);
    lines.iter().map(move |line| format!("{indent}{line}"))
}

/// `Schema::create('users', function (Blueprint $table) { ... });`; the method is `create` or
/// `table`.
pub(super) fn schema_call(method: &str, table_name: &str, lines: &[String]) -> PhpBlock {
    let mut call = vec![format!(
        "Schema::{method}({}, function (Blueprint $table) {{",
        php_text(table_name)
    )];
    if lines.is_empty() {
        call.push("    //".to_owned());
    }
    call.extend(indented(lines, 1));
    call.push("});".to_owned());
    call
}

/// Whether PDO finds a `?` to fill in with a value: one that is outside of the SQL's quotes.
pub(super) fn has_placeholder(sql: &str) -> bool {
    let mut rest = sql;
    while let Some(place) = rest.find(['?', '\'', '"', '`']) {
        let (found, after) = rest[place..].split_at(1);
        if found == "?" {
            return true;
        }
        rest = after
            .split_once(found)
            .map_or(after, |(_, outside)| outside);
    }
    false
}

/// `DB::statement('...');` for one SQL statement, without the `;` it may end with. SQL that PDO
/// would find a placeholder in runs with `DB::unprepared`, which reads none.
pub(super) fn database_statement(sql: &str) -> String {
    let method = if has_placeholder(sql) {
        "unprepared"
    } else {
        "statement"
    };
    format!(
        "DB::{method}({});",
        php_text(sql.strip_suffix(';').unwrap_or(sql))
    )
}

fn method_lines(comment: &str, name: &str, blocks: &[PhpBlock]) -> Vec<String> {
    let mut lines = vec![
        "    /**".to_owned(),
        format!("     * {comment}"),
        "     */".to_owned(),
        format!("    public function {name}(): void"),
        "    {".to_owned(),
        "        Schema::disableForeignKeyConstraints();".to_owned(),
        String::new(),
    ];
    for block in blocks.iter().filter(|block| !block.is_empty()) {
        lines.extend(indented(block, 2));
        lines.push(String::new());
    }
    lines.push("        Schema::enableForeignKeyConstraints();".to_owned());
    lines.push("    }".to_owned());
    lines
}

fn migration_text(migration: &Migration) -> String {
    let mut methods = method_lines("Run the migrations.", "up", &migration.up);
    methods.push(String::new());
    methods.extend(method_lines(
        "Reverse the migrations.",
        "down",
        &migration.down,
    ));
    let is_used = |name: &str| methods.iter().any(|line| line.contains(name));
    let mut lines = vec!["<?php".to_owned(), String::new()];
    lines.extend(
        migration
            .comments
            .iter()
            .flat_map(|comment| php_comment_lines(comment)),
    );
    lines.push(String::new());
    lines.push("use Illuminate\\Database\\Migrations\\Migration;".to_owned());
    if is_used("Blueprint $table") {
        lines.push("use Illuminate\\Database\\Schema\\Blueprint;".to_owned());
    }
    if is_used("DB::") {
        lines.push("use Illuminate\\Support\\Facades\\DB;".to_owned());
    }
    lines.extend(
        [
            "use Illuminate\\Support\\Facades\\Schema;",
            "",
            "return new class extends Migration",
            "{",
        ]
        .map(str::to_owned),
    );
    lines.extend(methods);
    lines.push("};\n".to_owned());
    lines.join("\n")
}

/// `2026_12_23_101500`, in UTC.
fn file_time(milliseconds_since_epoch: u64) -> String {
    let seconds = milliseconds_since_epoch / 1000;
    let (year, month, day) = civil_date_from_days(seconds / 86_400);
    let seconds_of_day = seconds % 86_400;
    format!(
        "{year:04}_{month:02}_{day:02}_{:02}{:02}{:02}",
        seconds_of_day / 3600,
        seconds_of_day % 3600 / 60,
        seconds_of_day % 60
    )
}

/// A name for a file: small letters, digits and `_`, everything else as `_`.
pub(in crate::export) fn safe_file_name(name: &str) -> String {
    name.chars()
        .map(|character| {
            if character.is_ascii_alphanumeric() {
                character.to_ascii_lowercase()
            } else {
                '_'
            }
        })
        .collect()
}

/// The files in the order they run in, one second apart from the time of the export (EX-03.1).
pub(super) fn migration_files(migrations: &[Migration], exported_at: u64) -> Vec<ExportedFile> {
    let mut taken_names = HashSet::new();
    let mut time = exported_at;
    let mut files = Vec::with_capacity(migrations.len());
    for migration in migrations {
        let file_name = free_name(&safe_file_name(&migration.name), &mut taken_names);
        files.push(ExportedFile {
            path: format!("database/migrations/{}_{file_name}.php", file_time(time)),
            text: migration_text(migration),
        });
        time += 1000;
    }
    files
}

/// The name, or with `_2`, `_3` and so on when it is taken in any letter case; it is taken then.
pub(in crate::export) fn free_name(wanted_name: &str, taken_names: &mut HashSet<String>) -> String {
    let mut name = wanted_name.to_owned();
    let mut number = 2;
    while !taken_names.insert(name.to_lowercase()) {
        name = format!("{wanted_name}_{number}");
        number += 1;
    }
    name
}

#[cfg(test)]
mod tests {
    use super::*;

    // AC: EX-03.3
    #[test]
    fn sql_with_a_placeholder_runs_unprepared() {
        assert_eq!(
            database_statement("CHECK (labels ? 'rare');"),
            "DB::unprepared('CHECK (labels ? \\'rare\\')');"
        );
        for quoted in ["'why?'", "\"why?\"", "`why?`", "'it''s?' \"a'?\""] {
            assert!(!has_placeholder(quoted), "{quoted}");
        }
        for open in ["'why' ?", "it's ?", "`a`?`b`"] {
            assert!(has_placeholder(open), "{open}");
        }
    }
}
