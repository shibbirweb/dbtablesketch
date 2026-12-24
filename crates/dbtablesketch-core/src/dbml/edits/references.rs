//! Every place that names a table, a column or an enum follows its new name.

use super::super::syntax_tree::SyntaxNode;
use super::super::syntax_view::{
    ColumnSyntax, EndpointSyntax, NamedSyntax, RecordsSyntax, RelationshipSyntax, SyntaxView,
    SyntaxWithSettings, TableGroupSyntax, TableSyntax, WrittenName, blocks_at_the_top,
};
use super::Editing;
use super::names::{follow_column, follow_enum, follow_table};
use crate::model::{Column, ColumnType, Table};

impl Editing<'_> {
    pub(super) fn follow_names(
        &mut self,
        root: &SyntaxNode,
        tables: &[TableSyntax],
        relationships: &[RelationshipSyntax],
    ) {
        let before_tables = self.before.schema.tables.iter();
        for (syntax, before) in tables.iter().zip(before_tables) {
            let Some(after) = self.after.table(&before.id) else {
                continue;
            };
            for (column_syntax, column) in syntax.columns().zip(&before.columns) {
                self.follow_in_column(&column_syntax, column, before, after);
            }
            for part in syntax.indexes().flat_map(|index| index.parts()) {
                if let Some([name]) = part.name().map(|name| name.written_parts()).as_deref() {
                    follow_column(&mut self.changes, name, before, after);
                }
            }
            for records in syntax.records() {
                self.follow_columns(&records.column_names().unwrap_or_default(), before);
            }
        }
        for line in relationships.iter().flat_map(|block| block.lines()) {
            for side in [line.left_side(), line.right_side()].into_iter().flatten() {
                self.follow_endpoint(&side);
            }
        }
        for member in blocks_at_the_top::<TableGroupSyntax>(root).flat_map(|group| group.members())
        {
            if let Some(name) = member.name() {
                self.follow_table_name(&name.written_parts());
            }
        }
        for records in blocks_at_the_top::<RecordsSyntax>(root) {
            let Some(name) = records.name().map(|name| name.written_parts()) else {
                continue;
            };
            if let Some(table) = self.before.named_table(&name) {
                self.follow_columns(&records.column_names().unwrap_or_default(), table);
            }
            self.follow_table_name(&name);
        }
    }

    fn follow_table_name(&mut self, written: &[WrittenName]) {
        follow_table(&mut self.changes, written, &self.before, &self.after);
    }

    fn follow_columns(&mut self, written: &[WrittenName], before: &Table) {
        if let Some(after) = self.after.table(&before.id) {
            for name in written {
                follow_column(&mut self.changes, name, before, after);
            }
        }
    }

    fn follow_endpoint(&mut self, endpoint: &EndpointSyntax) {
        let (table_name, columns) = endpoint.table_and_columns();
        if let Some(table) = self.before.named_table(&table_name) {
            self.follow_columns(&columns, table);
            self.follow_table_name(&table_name);
        }
    }

    fn follow_in_column(
        &mut self,
        syntax: &ColumnSyntax,
        column: &Column,
        before: &Table,
        after: &Table,
    ) {
        let new_column = after.columns.iter().find(|found| found.id == column.id);
        let settings = syntax.settings();
        if let ColumnType::NamedEnum { enum_id, .. } = &column.column_type
            && let Some(new_column) = new_column
            && new_column.column_type == column.column_type
            && let Some(type_syntax) = syntax.column_type()
            && let Some(name) = type_syntax.name()
        {
            follow_enum(
                &mut self.changes,
                &name.written_parts(),
                enum_id,
                (&self.before, before),
                (&self.after, after),
                (
                    type_syntax.range(),
                    self.writer.column_type(after, new_column),
                ),
            );
            // `default: Status.active` names the enum too.
            let defaults = settings
                .iter()
                .filter(|setting| setting.name() == "default");
            for name in defaults.filter_map(|setting| setting.value()?.dotted_name()) {
                let mut parts = name.written_parts();
                parts.pop();
                if self.before.is_enum(&parts, before, enum_id) {
                    let whole_name = (name.range(), String::new());
                    follow_enum(
                        &mut self.changes,
                        &parts,
                        enum_id,
                        (&self.before, before),
                        (&self.after, after),
                        whole_name,
                    );
                }
            }
        }
        for setting in settings.iter().filter(|setting| setting.name() == "ref") {
            if let Some((_, other_side)) = setting.value().and_then(|value| value.relationship()) {
                self.follow_endpoint(&other_side);
            }
        }
    }
}
