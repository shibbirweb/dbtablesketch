//! Tables with their columns, checks and indexes.

use std::collections::hash_map::Entry;
use std::collections::{HashMap, HashSet};

use super::super::syntax_view::{
    ColumnSyntax, IndexPartSyntax, IndexSyntax, NamedSyntax, SettingSyntax, SyntaxView,
    SyntaxWithSettings, TableSyntax, ValueSyntax, WrittenName, dotted_text, range_of_names,
};
use super::super::type_text::{ReadType, written_type};
use super::relationships::ColumnRelationship;
use super::{
    DefinedKind, DefinedName, MappedTable, Mapping, MappingProblemKind, NamedColumn, QualifiedName,
    comment_of, last_setting, setting_text, single_name,
};
use crate::identity_columns::complete_identity;
use crate::model::{
    Check, Column, ColumnDefault, ColumnType, Id, Index, IndexKind, IndexPart, SortOrder, Table,
};

impl Mapping {
    /// Makes a table with what its header says; `None` when it has no name.
    pub(super) fn add_table<'tree>(
        &mut self,
        syntax: TableSyntax<'tree>,
    ) -> Option<MappedTable<'tree>> {
        let name = syntax.name()?;
        let qualified_name = QualifiedName::from_parts(name.parts())?;
        self.define(DefinedKind::Table, None, &name.written_parts());
        if let Some(alias) = syntax.alias() {
            self.define(DefinedKind::Alias, None, &alias.written_parts());
        }
        let settings = syntax.settings();
        let schema_id = self.schema_id(qualified_name.schema_name.as_deref());
        let table = Table {
            id: self.next_id(),
            schema_id,
            name: qualified_name.name.clone(),
            alias: single_name(syntax.alias()),
            comment: comment_of(syntax.notes(), &settings),
            color: last_setting(&settings, "headercolor")
                .and_then(|setting| setting.value()?.color()),
            group_id: None,
            columns: Vec::new(),
            indexes: Vec::new(),
            checks: Vec::new(),
            records: None,
        };
        Some(MappedTable {
            syntax,
            qualified_name,
            table,
            columns_by_name: HashMap::new(),
            column_relationships: Vec::new(),
        })
    }

    /// Reports each alias that is the name of another table, once every table has its name.
    pub(super) fn check_aliases(&mut self, tables: &[MappedTable]) {
        for mapped_table in tables {
            let Some(alias) = &mapped_table.table.alias else {
                continue;
            };
            let defined_name = DefinedName {
                defined: DefinedKind::Table,
                owner_id: None,
                name: QualifiedName {
                    schema_name: None,
                    name: alias.clone(),
                },
            };
            if defined_name.name == mapped_table.qualified_name {
                continue;
            }
            let table_place = self.first_places.get(&defined_name).copied();
            if let (Some(table_place), Some(written_alias)) =
                (table_place, mapped_table.syntax.alias())
            {
                self.report(
                    written_alias.range(),
                    MappingProblemKind::AliasIsTableName {
                        alias: alias.clone(),
                        table_place,
                    },
                );
            }
        }
    }

    /// Adds the columns and checks, once every enum has its id.
    pub(super) fn fill_table(&mut self, mapped_table: &mut MappedTable) {
        let schema_name = mapped_table.qualified_name.schema_name.as_deref();
        // Counted first: a column is large, and moving them all as the list grows takes time.
        let column_count = mapped_table.syntax.columns().count();
        mapped_table.table.columns.reserve_exact(column_count);
        mapped_table.columns_by_name.reserve(column_count);
        for column_syntax in mapped_table.syntax.columns() {
            let settings = column_syntax.settings();
            let Some(column) = self.read_column(&column_syntax, &settings, schema_name) else {
                continue;
            };
            let relationships = settings
                .iter()
                .filter(|setting| setting.name() == "ref")
                .filter_map(|setting| {
                    let value = setting.value()?;
                    Some((value.range(), value.relationship()?))
                })
                .map(|(range, (operator, other_side))| ColumnRelationship {
                    column_id: column.id.clone(),
                    range,
                    operator,
                    other_side,
                });
            mapped_table.column_relationships.extend(relationships);
            let range = column_syntax
                .name()
                .map_or_else(|| column_syntax.range(), |name| name.range());
            // Of two columns with one name, the first one is meant.
            match mapped_table.columns_by_name.entry(column.name.clone()) {
                Entry::Occupied(known) => self.report(
                    range,
                    MappingProblemKind::AlreadyDefined {
                        defined: DefinedKind::Column,
                        name: column.name.clone(),
                        first_place: known.get().first_place,
                    },
                ),
                Entry::Vacant(free) => {
                    free.insert(NamedColumn {
                        id: column.id.clone(),
                        first_place: range.start(),
                    });
                }
            }
            mapped_table.table.columns.push(column);
        }
        for check in mapped_table.syntax.checks() {
            let name = setting_text(&check.settings(), "name");
            let check = self.new_check(check.expression(), name);
            mapped_table.table.checks.extend(check);
        }
    }

    fn new_check(&mut self, expression: Option<String>, name: Option<String>) -> Option<Check> {
        let expression = expression.filter(|expression| !expression.is_empty())?;
        Some(Check {
            id: self.next_id(),
            name: name.filter(|name| !name.is_empty()),
            expression,
        })
    }

    /// Reads a column's line; `None` when it has no name or no type.
    fn read_column(
        &mut self,
        syntax: &ColumnSyntax,
        settings: &[SettingSyntax],
        table_schema_name: Option<&str>,
    ) -> Option<Column> {
        let name = single_name(syntax.name())?;
        let read_type = self.read_type(syntax, table_schema_name)?;
        let has_setting = |name: &str| last_setting(settings, name).is_some();
        let primary_key = has_setting("pk") || has_setting("primary key");
        let id = self.next_id();
        let checks = settings
            .iter()
            .filter(|setting| setting.name() == "check")
            .filter_map(|setting| self.new_check(setting.value()?.expression(), None))
            .collect();
        let mut column = Column {
            id,
            name,
            column_type: read_type.column_type,
            nullable: !primary_key && !has_setting("not null"),
            primary_key,
            unique: has_setting("unique"),
            auto_increment: has_setting("increment"),
            identity: None,
            unsigned: read_type.unsigned,
            default: last_setting(settings, "default")
                .and_then(|setting| default_value(&setting.value()?)),
            checks,
            comment: setting_text(settings, "note").unwrap_or_default(),
        };
        complete_identity(&mut column, self.type_names.dialect());
        Some(column)
    }

    /// The column's type: an enum of the text when it names one, else a type of the dialect.
    fn read_type(
        &mut self,
        syntax: &ColumnSyntax,
        table_schema_name: Option<&str>,
    ) -> Option<ReadType> {
        let written = written_type(&syntax.column_type()?)?;
        let enum_type = |enum_id: Id, array_dims: u32| ReadType {
            column_type: ColumnType::NamedEnum {
                enum_id,
                array_dims,
            },
            unsigned: false,
        };
        if let Some(quoted_text) = &written.quoted_text
            && let Some(enum_id) =
                self.find_enum(std::slice::from_ref(quoted_text), table_schema_name)
        {
            return Some(enum_type(enum_id, written.array_dims_after_quotes));
        }
        if !written.has_arguments()
            && let Some(enum_id) = self.find_enum(&written.name_parts, table_schema_name)
        {
            return Some(enum_type(enum_id, written.array_dims));
        }
        Some(written.read_for(&mut self.type_names))
    }

    /// Adds the indexes, once the table has its columns.
    pub(super) fn add_indexes(&mut self, mapped_table: &mut MappedTable) {
        let mut primary_column_ids: HashSet<Id> = HashSet::new();
        for index in mapped_table.syntax.indexes() {
            let Some(index) = self.read_index(&index, mapped_table) else {
                continue;
            };
            if index.kind == IndexKind::Primary {
                primary_column_ids.extend(index.parts.iter().filter_map(|part| match part {
                    IndexPart::Column { column_id, .. } => Some(column_id.clone()),
                    IndexPart::Expression { .. } => None,
                }));
            }
            mapped_table.table.indexes.push(index);
        }
        for column in &mut mapped_table.table.columns {
            if primary_column_ids.contains(&column.id) {
                column.nullable = false;
            }
        }
    }

    /// Reads an index's line; `None` when none of its parts is left.
    fn read_index(&mut self, syntax: &IndexSyntax, mapped_table: &MappedTable) -> Option<Index> {
        if syntax.parts().next().is_none() {
            self.report(syntax.range(), MappingProblemKind::IndexWithoutParts);
        }
        let parts: Vec<IndexPart> = syntax
            .parts()
            .filter_map(|part| self.read_index_part(&part, mapped_table))
            .collect();
        if parts.is_empty() {
            return None;
        }
        let settings = syntax.settings();
        let has_setting = |name: &str| last_setting(&settings, name).is_some();
        let kind = if has_setting("pk") || has_setting("primary key") {
            IndexKind::Primary
        } else if has_setting("unique") {
            IndexKind::Unique
        } else {
            IndexKind::Index
        };
        let method = last_setting(&settings, "type")
            .and_then(|setting| setting.value())
            .and_then(|value| value.words().or_else(|| value.text()))
            .map(|method| method.to_lowercase());
        Some(Index {
            id: self.next_id(),
            name: setting_text(&settings, "name").filter(|name| !name.is_empty()),
            kind,
            method: method.filter(|method| !method.is_empty()),
            parts,
            comment: setting_text(&settings, "note").unwrap_or_default(),
        })
    }

    /// Reads a part of an index; `None` when it names a column the table does not have.
    fn read_index_part(
        &mut self,
        syntax: &IndexPartSyntax,
        mapped_table: &MappedTable,
    ) -> Option<IndexPart> {
        let order = syntax
            .settings()
            .iter()
            .rev()
            .find_map(|setting| match setting.name() {
                "asc" => Some(SortOrder::Asc),
                "desc" => Some(SortOrder::Desc),
                _ => None,
            })
            .unwrap_or(SortOrder::Asc);
        if let Some(expression) = syntax.expression() {
            return (!expression.is_empty()).then_some(IndexPart::Expression { expression, order });
        }
        let parts = syntax.name()?.written_parts();
        let column = WrittenName {
            text: dotted_text(&parts),
            range: range_of_names(&parts)?,
        };
        // A dotted name is no column's, also when one has a dot in its quoted name.
        if parts.len() > 1 {
            self.report_missing_column(mapped_table, &column);
            return None;
        }
        Some(IndexPart::Column {
            column_id: self.find_column(mapped_table, &column)?,
            order,
            length: None,
        })
    }
}

/// The default a setting's value gives.
pub(super) fn default_value(value: &ValueSyntax) -> Option<ColumnDefault> {
    if let Some(value) = value.text() {
        return Some(ColumnDefault::String { value });
    }
    if let Some(value) = value.expression() {
        return Some(ColumnDefault::Expression { value });
    }
    if let Some(value) = value.number() {
        return Some(ColumnDefault::Number { value });
    }
    // `Status.active`: a value of an enum, whose name the column's type says already.
    if let Some(name) = value.dotted_name() {
        let value = name.parts().pop()?;
        return Some(ColumnDefault::String { value });
    }
    let words = value.words()?;
    Some(match words.to_lowercase().as_str() {
        "true" => ColumnDefault::Boolean { value: true },
        "false" => ColumnDefault::Boolean { value: false },
        "null" => ColumnDefault::Null,
        _ => ColumnDefault::String { value: words },
    })
}
