//! Maps a table alone, with the enums of the whole text known already (`reread.rs`).

use super::super::parser::ParsedText;
use super::super::syntax_kind::SyntaxKind;
use super::super::syntax_view::{
    NamedSyntax, SyntaxView, SyntaxWithSettings, TableSyntax, blocks_at_the_top,
};
use super::{Mapping, QualifiedName};
use crate::model::{Dialect, Enum, Id, Schema, Table};

/// A table that was read alone.
pub(in crate::dbml) struct MappedAlone<'tree> {
    /// The table. Its schema and its group are those it had.
    pub(in crate::dbml) table: Table,
    /// What the rest of the text knows it by.
    pub(in crate::dbml) links: TableLinks<'tree>,
}

/// What other blocks depend on: a table's name, and the relationships on its columns.
#[derive(PartialEq)]
pub(in crate::dbml) struct TableLinks<'tree> {
    name: QualifiedName,
    alias: Option<String>,
    /// The name of each column with a `ref`, and the words of that setting.
    column_references: Vec<(String, Vec<&'tree str>)>,
}

/// The links of a table block; `None` when it has no name.
pub(in crate::dbml) fn table_links<'tree>(
    syntax: &TableSyntax<'tree>,
) -> Option<TableLinks<'tree>> {
    let mut column_references = Vec::new();
    for column in syntax.columns() {
        for setting in column.settings() {
            if setting.name() == "ref" {
                let words = setting.syntax().all_tokens().filter(|token| {
                    !matches!(
                        token.kind,
                        SyntaxKind::Whitespace
                            | SyntaxKind::Newline
                            | SyntaxKind::LineComment
                            | SyntaxKind::BlockComment
                    )
                });
                let words = words.map(|token| token.text).collect();
                column_references.push((super::single_name(column.name())?, words));
            }
        }
    }
    Some(TableLinks {
        name: QualifiedName::from_parts(syntax.name()?.parts())?,
        alias: super::single_name(syntax.alias()),
        column_references,
    })
}

/// The id an enum of the diagram has while a table is mapped alone, by its place.
pub(in crate::dbml) fn known_enum_id(place: usize) -> Id {
    format!("known-enum-{place}")
}

/// Maps the only table of `parsed`. The types of its columns can name one of `enums`, which are in
/// `schemas`. `None` when there is anything to tell about it: that needs the whole text.
pub(in crate::dbml) fn map_table_alone<'tree>(
    parsed: &'tree ParsedText,
    dialect: Dialect,
    schemas: &[Schema],
    enums: &[Enum],
) -> Option<MappedAlone<'tree>> {
    let mut mapping = Mapping::new(dialect);
    for (place, named_enum) in enums.iter().enumerate() {
        let schema = named_enum.schema_id.as_ref();
        let schema = schema.and_then(|id| schemas.iter().find(|schema| schema.id == *id));
        let mut name_parts: Vec<String> = schema
            .map(|schema| schema.name.clone())
            .into_iter()
            .collect();
        name_parts.push(named_enum.name.clone());
        mapping.name_enum(QualifiedName::from_parts(name_parts)?, known_enum_id(place));
    }
    let syntax = blocks_at_the_top::<TableSyntax>(&parsed.tree).next()?;
    let mut mapped_tables = [mapping.add_table(syntax)?];
    for mapped_table in &mut mapped_tables {
        mapping.fill_table(mapped_table);
        mapping.add_indexes(mapped_table);
    }
    // There are none at the top; another kind of iterator would build the function a second time.
    mapping.add_records(&mut mapped_tables, blocks_at_the_top(&parsed.tree));
    let [mapped_table] = mapped_tables;
    let links = table_links(&syntax)?;
    mapping.problems.is_empty().then_some(MappedAlone {
        table: mapped_table.table,
        links,
    })
}

#[cfg(test)]
mod tests {
    use super::super::super::parser::parse;
    use super::*;

    #[test]
    fn the_links_of_a_table_are_its_names_and_the_references_on_its_columns() {
        let text_links = |text: &str| -> bool {
            let before = parse("Table a.b as c { x int [ref: > d.id]\n y int }");
            let after = parse(text);
            let links_of = |parsed: &ParsedText| -> bool {
                let table = blocks_at_the_top::<TableSyntax>(&before.tree).next();
                let other = blocks_at_the_top::<TableSyntax>(&parsed.tree).next();
                table_links(&table.expect("a table")) == table_links(&other.expect("a table"))
            };
            links_of(&after)
        };
        assert!(text_links(
            "Table a.\"b\" as c {\n x text [pk, ref:>d.id]\n z int }"
        ));
        for other in [
            "Table b as c { x int [ref: > d.id] }",
            "Table a.b { x int [ref: > d.id] }",
            "Table a.b as c { x int }",
            "Table a.b as c { x int [ref: - d.id] }",
            "Table a.b as c { z int [ref: > d.id] }",
        ] {
            assert!(!text_links(other), "{other}");
        }
    }
}
