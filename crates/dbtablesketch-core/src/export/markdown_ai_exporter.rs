//! Markdown for AI (EX-10; `markdown-ai-exporter.ts`): the schema as one Markdown file made to be
//! pasted into an AI assistant, `<diagram>-for-ai.md`. The sections are Tables, Relationships,
//! Enums, Groups and Notes, each left out when it would be empty. Everything is sorted by name
//! (UTF-16 code units, as JavaScript sorts), so the order on the canvas and in the document never
//! shows (EX-10.4). Types, defaults and SQL stand in code spans, names and comments are escaped
//! text.

use std::collections::{HashMap, HashSet};

use super::sql::referential_action_words;
use super::{ExportContent, ExportInput, ExportOutput, Exporter, export_file_name};
use crate::file_format::javascript_number_text;
use crate::index_names::index_display_name;
use crate::model::{
    Check, Column, ColumnDefault, Diagram, Dialect, Id, Index, IndexKind, IndexPart, Relationship,
    RelationshipEnd, RelationshipKind, SortOrder, Table,
};
use crate::protocol::CoreFailure;
use crate::rendering::format_column_type;

/// Characters that mean something anywhere in a line of Markdown.
const ALWAYS_ESCAPED: &str = "\\`*<[]~";

/// Characters that start a heading, a list, a quote, a table or an underline.
const ESCAPED_AT_LINE_START: &str = "#-+>=|:";

const BLANKS: [char; 2] = [' ', '\t'];

/// Whether the text, which starts with `&`, starts with a character reference such as `&amp;`.
fn starts_with_reference(text: &str) -> bool {
    let name = &text[1..];
    let name = name.strip_prefix('#').unwrap_or(name);
    name.find(|character: char| !character.is_ascii_alphanumeric())
        .is_some_and(|end| end > 0 && name[end..].starts_with(';'))
}

fn escape_one_line(line: &str, is_cell: bool, escaped: &mut String) {
    let bytes = line.as_bytes();
    let is_word_at = |position: usize| bytes.get(position).is_some_and(u8::is_ascii_alphanumeric);
    for (position, character) in line.char_indices() {
        let is_at_start = position == 0;
        let is_escaped = ALWAYS_ESCAPED.contains(character)
            || match character {
                '|' if is_cell => true,
                // `user_id` stays as it is; an underscore at the edge of a word could start
                // emphasis.
                '_' => is_at_start || !is_word_at(position - 1) || !is_word_at(position + 1),
                '&' => starts_with_reference(&line[position..]),
                _ if is_cell => false,
                '.' | ')' => !is_at_start && bytes[..position].iter().all(u8::is_ascii_digit),
                // A heading drops the `#` it ends with.
                '#' if position + 1 == line.len() => true,
                _ => is_at_start && ESCAPED_AT_LINE_START.contains(character),
            };
        if is_escaped {
            escaped.push('\\');
        }
        escaped.push(character);
    }
}

fn with_plain_line_breaks(text: &str, line_break: &str) -> String {
    text.replace("\r\n", "\n").replace(['\r', '\n'], line_break)
}

/// The text's lines without the blanks around them, escaped and joined by `line_break`.
fn escaped_text(text: &str, is_cell: bool, line_break: &str) -> String {
    let text = with_plain_line_breaks(text, "\n");
    let mut escaped = String::new();
    for (position, line) in text.trim_matches([' ', '\t', '\n']).split('\n').enumerate() {
        if position > 0 {
            escaped.push_str(line_break);
        }
        escape_one_line(line.trim_matches(BLANKS), is_cell, &mut escaped);
    }
    escaped
}

/// Text in a table cell.
fn cell_text(text: &str) -> String {
    escaped_text(text, true, "<br>")
}

/// Text in a heading or a list line.
fn line_text(text: &str) -> String {
    escaped_text(text, false, "<br>")
}

/// Text that stands on its own and keeps its line breaks.
fn block_text(text: &str) -> String {
    escaped_text(text, false, "\n")
}

/// A code span, with more backticks around it than the text has in a row.
fn code_span(text: &str, is_cell: bool) -> String {
    let mut code = with_plain_line_breaks(text, " ");
    if code.is_empty() {
        return code;
    }
    if is_cell {
        // A table reads `\\|` as a backslash and the end of the cell, so a code span cannot hold
        // it.
        if code.contains("\\|") {
            return cell_text(text);
        }
        code = code.replace('|', "\\|");
    }
    let longest_run = code
        .split(|character| character != '`')
        .map(str::len)
        .max()
        .unwrap_or_default();
    let fence = "`".repeat(longest_run + 1);
    let needs_padding = code.starts_with('`')
        || code.ends_with('`')
        || (code.starts_with(' ') && code.ends_with(' '));
    let padding = if needs_padding { " " } else { "" };
    format!("{fence}{padding}{code}{padding}{fence}")
}

/// `. <comment>` at the end of a list line, or nothing.
fn comment_suffix(comment: &str) -> String {
    let text = line_text(comment);
    if text.is_empty() {
        text
    } else {
        format!(". {text}")
    }
}

/// `<name>: ` before a list line's text, or nothing for an object without a name.
fn name_prefix(name: Option<&str>) -> String {
    let text = line_text(name.unwrap_or_default());
    if text.is_empty() {
        text
    } else {
        format!("{text}: ")
    }
}

/// The places of the keys in order of their UTF-16 code units; equal keys keep their order.
fn sorted_places(keys: &[String]) -> Vec<usize> {
    let mut places: Vec<usize> = (0..keys.len()).collect();
    places.sort_by(|first, second| {
        keys[*first]
            .encode_utf16()
            .cmp(keys[*second].encode_utf16())
    });
    places
}

/// The objects sorted by their keys (`sortedByKey`).
fn sorted_by_key<Named>(objects: &[Named], key_of: impl Fn(&Named) -> String) -> Vec<&Named> {
    let keys: Vec<String> = objects.iter().map(key_of).collect();
    sorted_places(&keys)
        .into_iter()
        .map(|place| &objects[place])
        .collect()
}

fn column_name<'names>(table: &'names Table, column_id: &'names Id) -> &'names str {
    table
        .columns
        .iter()
        .find(|column| column.id == *column_id)
        .map_or(column_id, |column| &column.name)
}

fn default_text(column: &Column) -> String {
    if column.auto_increment || column.identity.is_some() {
        return "auto increment".to_owned();
    }
    let text = match &column.default {
        None => return String::new(),
        Some(ColumnDefault::Null) => "null".to_owned(),
        Some(ColumnDefault::String { value }) => format!("'{}'", value.replace('\'', "''")),
        Some(ColumnDefault::Number { value }) => javascript_number_text(*value),
        Some(ColumnDefault::Boolean { value }) => value.to_string(),
        Some(ColumnDefault::Expression { value }) => value.clone(),
    };
    code_span(&text, true)
}

/// The columns with the primary key flag or in a primary index.
fn primary_key_columns(table: &Table) -> HashSet<&str> {
    let flagged = table
        .columns
        .iter()
        .filter(|column| column.primary_key)
        .map(|column| column.id.as_str());
    let indexed = table
        .indexes
        .iter()
        .filter(|index| index.kind == IndexKind::Primary)
        .flat_map(|index| &index.parts)
        .filter_map(|part| match part {
            IndexPart::Column { column_id, .. } => Some(column_id.as_str()),
            IndexPart::Expression { .. } => None,
        });
    flagged.chain(indexed).collect()
}

fn index_line(table: &Table, index: &Index) -> String {
    let order_text = |order: SortOrder| match order {
        SortOrder::Asc => "",
        SortOrder::Desc => " desc",
    };
    let parts: Vec<String> = index
        .parts
        .iter()
        .map(|part| match part {
            IndexPart::Expression { expression, order } => {
                format!("{}{}", code_span(expression, false), order_text(*order))
            }
            IndexPart::Column {
                column_id,
                order,
                length,
            } => {
                let length = length.map_or(String::new(), |length| {
                    format!("({})", javascript_number_text(length))
                });
                let name = line_text(column_name(table, column_id));
                format!("{name}{length}{}", order_text(*order))
            }
        })
        .collect();
    let unique = if index.kind == IndexKind::Unique {
        "unique, "
    } else {
        ""
    };
    let method = match index.method.as_deref() {
        None | Some("") => String::new(),
        Some(method) => format!("{}, ", line_text(method)),
    };
    format!(
        "- {}: {unique}{method}on {}{}",
        line_text(&index_display_name(table, index)),
        parts.join(", "),
        comment_suffix(&index.comment)
    )
}

fn check_line(check: &Check) -> String {
    format!(
        "- {}{}",
        name_prefix(check.name.as_deref()),
        code_span(&check.expression, false)
    )
}

struct MarkdownWriter<'writer> {
    document: &'writer Diagram,
    whole_document: &'writer Diagram,
    schema_names: HashMap<&'writer str, &'writer str>,
    enum_names: HashMap<&'writer str, &'writer str>,
    /// Every table of the diagram, since a foreign key may point outside the scope.
    tables: HashMap<&'writer str, &'writer Table>,
    shown_tables: Vec<&'writer Table>,
    shown_table_ids: HashSet<&'writer str>,
    shown_tables_by_group: HashMap<&'writer str, Vec<&'writer Table>>,
    /// The whole diagram's foreign keys by their from table, sorted once for every table.
    foreign_keys_by_table: HashMap<&'writer str, Vec<&'writer Relationship>>,
}

impl<'writer> MarkdownWriter<'writer> {
    fn new(document: &'writer Diagram, whole_document: &'writer Diagram) -> Self {
        let schema = &whole_document.schema;
        let mut writer = Self {
            document,
            whole_document,
            schema_names: schema
                .schemas
                .iter()
                .map(|namespace| (namespace.id.as_str(), namespace.name.as_str()))
                .collect(),
            enum_names: schema
                .enums
                .iter()
                .map(|named_enum| (named_enum.id.as_str(), named_enum.name.as_str()))
                .collect(),
            tables: schema
                .tables
                .iter()
                .map(|table| (table.id.as_str(), table))
                .collect(),
            shown_tables: Vec::new(),
            shown_table_ids: HashSet::new(),
            shown_tables_by_group: HashMap::new(),
            foreign_keys_by_table: HashMap::new(),
        };
        writer.shown_tables = sorted_by_key(&document.schema.tables, |table| {
            writer.name_key(table.schema_id.as_ref(), &table.name)
        });
        for table in &writer.shown_tables {
            writer.shown_table_ids.insert(&table.id);
            if let Some(group_id) = &table.group_id {
                writer
                    .shown_tables_by_group
                    .entry(group_id)
                    .or_default()
                    .push(table);
            }
        }
        for relationship in writer.sorted_relationships(whole_document) {
            if relationship.kind != RelationshipKind::ManyToMany {
                writer
                    .foreign_keys_by_table
                    .entry(&relationship.from.table_id)
                    .or_default()
                    .push(relationship);
            }
        }
        writer
    }

    fn write(&self) -> String {
        let document = self.document;
        let mut blocks = vec![
            format!("# {}", line_text(&document.name)),
            format!("Database: {}", document.dialect.display_name()),
            block_text(&document.description),
        ];
        let table_blocks = self
            .shown_tables
            .iter()
            .flat_map(|table| self.table_blocks(table))
            .collect();
        let sections: [(&str, Vec<String>); 5] = [
            ("Tables", table_blocks),
            ("Relationships", vec![self.relationship_lines().join("\n")]),
            ("Enums", vec![self.enum_lines().join("\n")]),
            ("Groups", vec![self.group_lines().join("\n")]),
            ("Notes", self.note_blocks()),
        ];
        for (title, section_blocks) in sections {
            if section_blocks.iter().any(|block| !block.is_empty()) {
                blocks.push(format!("## {title}"));
                blocks.extend(section_blocks);
            }
        }
        blocks.retain(|block| !block.is_empty());
        format!("{}\n", blocks.join("\n\n"))
    }

    fn schema_name(&self, schema_id: Option<&Id>) -> &'writer str {
        schema_id
            .and_then(|schema_id| self.schema_names.get(schema_id.as_str()))
            .copied()
            .unwrap_or_default()
    }

    /// `schema.name`, or the name alone.
    fn qualified_name(&self, schema_id: Option<&Id>, name: &str) -> String {
        match self.schema_name(schema_id) {
            "" => name.to_owned(),
            schema_name => format!("{schema_name}.{name}"),
        }
    }

    fn table_name(&self, table: &Table) -> String {
        self.qualified_name(table.schema_id.as_ref(), &table.name)
    }

    /// Sorts by schema, then name.
    fn name_key(&self, schema_id: Option<&Id>, name: &str) -> String {
        format!("{}\0{name}", self.schema_name(schema_id))
    }

    fn table_blocks(&self, table: &Table) -> Vec<String> {
        let mut blocks = vec![
            format!("### {}", line_text(&self.table_name(table))),
            block_text(&table.comment),
            if table.columns.is_empty() {
                "This table has no columns.".to_owned()
            } else {
                self.column_table(table)
            },
        ];
        let index_lines: Vec<String> = table
            .indexes
            .iter()
            .filter(|index| index.kind != IndexKind::Primary)
            .map(|index| index_line(table, index))
            .collect();
        let check_lines: Vec<String> = table
            .columns
            .iter()
            .flat_map(|column| &column.checks)
            .chain(&table.checks)
            .map(check_line)
            .collect();
        for (label, lines) in [("Indexes:", index_lines), ("Checks:", check_lines)] {
            if !lines.is_empty() {
                blocks.push(label.to_owned());
                blocks.push(lines.join("\n"));
            }
        }
        blocks
    }

    fn column_table(&self, table: &Table) -> String {
        let foreign_keys = self
            .foreign_keys_by_table
            .get(table.id.as_str())
            .map_or(&[][..], Vec::as_slice);
        let primary_key = primary_key_columns(table);
        let mut lines = vec![
            "| Column | Type | Nullable | Default | Key | Comment |".to_owned(),
            "| --- | --- | --- | --- | --- | --- |".to_owned(),
        ];
        for column in &table.columns {
            let cells = [
                cell_text(&column.name),
                code_span(&self.type_text(column), true),
                if column.nullable { "yes" } else { "no" }.to_owned(),
                default_text(column),
                self.key_text(column, &primary_key, foreign_keys),
                cell_text(&column.comment),
            ];
            lines.push(format!("| {} |", cells.join(" | ")));
        }
        lines.join("\n")
    }

    /// The type as the canvas writes it; only MySQL and MariaDB have `unsigned`.
    fn type_text(&self, column: &Column) -> String {
        let has_unsigned = matches!(self.document.dialect, Dialect::Mysql | Dialect::Mariadb);
        let unsigned = if column.unsigned && has_unsigned {
            " unsigned"
        } else {
            ""
        };
        format!(
            "{}{unsigned}",
            format_column_type(&column.column_type, &self.enum_names)
        )
    }

    fn key_text(
        &self,
        column: &Column,
        primary_key: &HashSet<&str>,
        foreign_keys: &[&Relationship],
    ) -> String {
        let mut keys: Vec<String> = Vec::new();
        if primary_key.contains(column.id.as_str()) {
            keys.push("PK".to_owned());
        }
        if column.unique {
            keys.push("UK".to_owned());
        }
        for Relationship { from, to, .. } in foreign_keys {
            let target_column_id = from
                .column_ids
                .iter()
                .position(|column_id| *column_id == column.id)
                .and_then(|position| to.column_ids.get(position));
            let target = self.tables.get(to.table_id.as_str());
            if let (Some(target), Some(target_column_id)) = (target, target_column_id) {
                let is_shown = self.shown_table_ids.contains(target.id.as_str());
                keys.push(format!(
                    "FK -> {}{}",
                    cell_text(&format!(
                        "{}.{}",
                        self.table_name(target),
                        column_name(target, target_column_id)
                    )),
                    if is_shown {
                        ""
                    } else {
                        " (not in this export)"
                    }
                ));
            }
        }
        keys.join(", ")
    }

    fn end_key(&self, end: &RelationshipEnd) -> String {
        let Some(table) = self.tables.get(end.table_id.as_str()) else {
            return String::new();
        };
        let mut key = self.name_key(table.schema_id.as_ref(), &table.name);
        for column_id in &end.column_ids {
            key.push('\0');
            key.push_str(column_name(table, column_id));
        }
        key
    }

    /// Relationships by their from table and columns, then their to table and columns.
    fn sorted_relationships<'document>(
        &self,
        document: &'document Diagram,
    ) -> Vec<&'document Relationship> {
        sorted_by_key(&document.schema.relationships, |relationship| {
            format!(
                "{}\0\0{}",
                self.end_key(&relationship.from),
                self.end_key(&relationship.to)
            )
        })
    }

    /// `orders.user_id`, or `orders.(a, b)` for more than one column; `None` without its table.
    fn end_text(&self, end: &RelationshipEnd) -> Option<String> {
        let table = self.tables.get(end.table_id.as_str())?;
        let names: Vec<&str> = end
            .column_ids
            .iter()
            .map(|column_id| column_name(table, column_id))
            .collect();
        let table_name = self.table_name(table);
        Some(line_text(&match names.as_slice() {
            [name] => format!("{table_name}.{name}"),
            _ => format!("{table_name}.({})", names.join(", ")),
        }))
    }

    fn relationship_lines(&self) -> Vec<String> {
        self.sorted_relationships(self.document)
            .into_iter()
            .filter_map(|relationship| {
                let from = self.end_text(&relationship.from)?;
                let to = self.end_text(&relationship.to)?;
                let mut facts = match relationship.kind {
                    RelationshipKind::ManyToOne => "many to one",
                    RelationshipKind::OneToOne => "one to one",
                    RelationshipKind::ManyToMany => "many to many",
                }
                .to_owned();
                for (event, action) in [
                    ("delete", relationship.on_delete),
                    ("update", relationship.on_update),
                ] {
                    if let Some(action) = action {
                        let words = referential_action_words(action).to_ascii_lowercase();
                        facts.push_str(&format!(", on {event} {words}"));
                    }
                }
                Some(format!(
                    "- {}{from} -> {to} ({facts}){}",
                    name_prefix(relationship.name.as_deref()),
                    comment_suffix(&relationship.comment)
                ))
            })
            .collect()
    }

    fn enum_lines(&self) -> Vec<String> {
        sorted_by_key(&self.document.schema.enums, |named_enum| {
            self.name_key(named_enum.schema_id.as_ref(), &named_enum.name)
        })
        .into_iter()
        .map(|named_enum| {
            let values: Vec<String> = named_enum
                .values
                .iter()
                .map(|value| {
                    let name = line_text(&value.name);
                    match line_text(&value.comment).as_str() {
                        "" => name,
                        note => format!("{name} ({note})"),
                    }
                })
                .collect();
            let list = if values.is_empty() {
                " (no values)".to_owned()
            } else {
                format!(": {}", values.join(", "))
            };
            let name = self.qualified_name(named_enum.schema_id.as_ref(), &named_enum.name);
            format!(
                "- {}{list}{}",
                line_text(&name),
                comment_suffix(&named_enum.comment)
            )
        })
        .collect()
    }

    /// The groups that hold a shown table; a selection of tables leaves its group out of the cut.
    fn group_lines(&self) -> Vec<String> {
        sorted_by_key(&self.whole_document.schema.groups, |group| {
            group.name.clone()
        })
        .into_iter()
        .filter_map(|group| {
            let table_names: Vec<String> = self
                .shown_tables_by_group
                .get(group.id.as_str())?
                .iter()
                .map(|table| line_text(&self.table_name(table)))
                .collect();
            Some(format!(
                "- {}: {}{}",
                line_text(&group.name),
                table_names.join(", "),
                comment_suffix(&group.comment)
            ))
        })
        .collect()
    }

    /// Each note's text under its name, or under its place among the notes; none for a blank note.
    fn note_blocks(&self) -> Vec<String> {
        let mut blocks = Vec::new();
        for (position, note) in self.document.schema.notes.iter().enumerate() {
            let text = block_text(&note.content);
            if text.is_empty() {
                continue;
            }
            let mut name = line_text(note.name.as_deref().unwrap_or_default());
            if name.is_empty() {
                name = format!("Note {}", position + 1);
            }
            blocks.push(format!("### {name}"));
            blocks.push(text);
        }
        blocks
    }
}

/// Writes the scope as Markdown for an AI assistant.
#[derive(Debug, Clone, Copy)]
pub struct MarkdownAiExporter;

impl Exporter for MarkdownAiExporter {
    fn format(&self) -> &'static str {
        "markdown_ai"
    }

    fn write(&self, input: &ExportInput<'_>) -> Result<ExportOutput, CoreFailure> {
        Ok(ExportOutput {
            filename: export_file_name(&input.document.name, "-for-ai.md"),
            mime: "text/markdown".to_owned(),
            content: ExportContent::Text(
                MarkdownWriter::new(input.document, input.whole_document).write(),
            ),
        })
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    // AC: EX-10.4
    #[test]
    fn names_above_the_basic_plane_sort_by_utf16_code_units_as_in_javascript() {
        // U+1F600 is D83D DE00 in UTF-16, before U+FB00; its bytes sort after it.
        let names = ["\u{fb00}", "\u{1f600}", "z", "\u{fb00}"].map(str::to_owned);
        assert_eq!(sorted_places(&names), [2, 1, 0, 3]);
    }

    // AC: EX-10.2
    #[test]
    fn cells_escape_what_would_end_them() {
        assert_eq!(cell_text(" a|b\\\r\nc_ d_e "), "a\\|b\\\\<br>c\\_ d_e");
        assert_eq!(code_span("a|b", true), "`a\\|b`");
        assert_eq!(code_span("a|b", false), "`a|b`");
        assert_eq!(code_span("`a``", false), "``` `a`` ```");
        assert_eq!(code_span("(a\\|b)", true), "(a\\\\\\|b)");
    }
}
