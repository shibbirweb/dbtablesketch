//! One migration file as `node ace make:migration` writes it (EX-05.1). The stubs of Lucid 22
//! (AdonisJS 7) and Lucid 21 (AdonisJS 6) are the same: a class of `BaseSchema` with the table's
//! name, `up()` and `down()`, named after the milliseconds since 1970.

use std::collections::HashSet;

use super::typescript_text::{typescript_comment_lines, typescript_text};
use crate::export::ExportedFile;
use crate::export::laravel::migration_file::{free_name, safe_file_name};

/// Lines of TypeScript that belong together. A line may hold line breaks of its own, inside a
/// text, so only its start may be indented.
pub(super) type CodeBlock = Vec<String>;

/// What one migration file holds.
pub(super) struct Migration {
    /// What the file name says after the time, `create_users_table`.
    pub name: String,
    /// Texts for the `//` lines at the top of the file.
    pub comments: Vec<String>,
    /// The table the file makes, without its schema.
    pub table_name: Option<String>,
    pub up: Vec<CodeBlock>,
    pub down: Vec<CodeBlock>,
}

pub(super) fn indented(lines: &[String], depth: usize) -> impl Iterator<Item = String> {
    let indent = "  ".repeat(depth);
    lines.iter().map(move |line| format!("{indent}{line}"))
}

fn method_lines(name: &str, blocks: &[CodeBlock]) -> Vec<String> {
    let mut lines = vec![String::new(), format!("  async {name}() {{")];
    for (position, block) in blocks.iter().filter(|block| !block.is_empty()).enumerate() {
        if position > 0 {
            lines.push(String::new());
        }
        lines.extend(indented(block, 2));
    }
    lines.push("  }".to_owned());
    lines
}

fn migration_text(migration: &Migration) -> String {
    let mut lines: Vec<String> = migration
        .comments
        .iter()
        .flat_map(|comment| typescript_comment_lines(comment))
        .collect();
    lines.extend(
        [
            "",
            "import { BaseSchema } from '@adonisjs/lucid/schema'",
            "",
            "export default class extends BaseSchema {",
        ]
        .map(str::to_owned),
    );
    let mut members = Vec::new();
    if let Some(table_name) = &migration.table_name {
        members.push(format!(
            "  protected tableName = {}",
            typescript_text(table_name)
        ));
    }
    members.extend(method_lines("up", &migration.up));
    members.extend(method_lines("down", &migration.down));
    // The class starts with its first member, not with an empty line.
    lines.extend(members.into_iter().skip_while(String::is_empty));
    lines.push("}\n".to_owned());
    lines.join("\n")
}

/// The files in the order they run in, one second apart from the time of the export (EX-05.1).
pub(super) fn migration_files(migrations: &[Migration], exported_at: u64) -> Vec<ExportedFile> {
    let mut taken_names = HashSet::new();
    migrations
        .iter()
        .zip((exported_at..).step_by(1000))
        .map(|(migration, time)| {
            let file_name = free_name(&safe_file_name(&migration.name), &mut taken_names);
            ExportedFile {
                path: format!("database/migrations/{time}_{file_name}.ts"),
                text: migration_text(migration),
            }
        })
        .collect()
}
