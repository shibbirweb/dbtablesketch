//! Table groups, sticky notes and the project.

use super::super::syntax_view::{
    NamedSyntax, ProjectSyntax, StickyNoteSyntax, SyntaxWithSettings, TableGroupSyntax,
};
use super::{MappedTable, Mapping, ProjectDetails, comment_of, last_name, last_setting};
use crate::model::{FontSize, Group, Note};
use crate::operations::DEFAULT_NOTE_COLOR;

impl Mapping {
    /// Makes a group and puts its tables in it; `None` when it has no name. A table that an
    /// earlier group has stays there (D19 of the dbml-parser plan).
    pub(super) fn read_group(
        &mut self,
        syntax: &TableGroupSyntax,
        tables: &mut [MappedTable],
    ) -> Option<Group> {
        let name = last_name(syntax.name())?;
        let settings = syntax.settings();
        let group = Group {
            id: self.next_id(),
            name,
            color: last_setting(&settings, "color").and_then(|setting| setting.value()?.color()),
            comment: comment_of(syntax.notes(), &settings),
        };
        for member in syntax.members() {
            let mapped_table = member
                .name()
                .and_then(|name| self.table_lookup.find(name.parts()))
                .and_then(|place| tables.get_mut(place));
            if let Some(mapped_table) = mapped_table {
                mapped_table
                    .table
                    .group_id
                    .get_or_insert_with(|| group.id.clone());
            }
        }
        Some(group)
    }

    /// Makes a sticky note. Its color is one of the app's own, whatever the text says (D20).
    pub(super) fn read_sticky_note(&mut self, syntax: &StickyNoteSyntax) -> Note {
        Note {
            id: self.next_id(),
            name: last_name(syntax.name()),
            content: syntax.text().unwrap_or_default(),
            color: DEFAULT_NOTE_COLOR.to_owned(),
            font_size: FontSize::M,
            group_id: None,
        }
    }
}

/// What a `Project` block says.
pub(super) fn read_project(syntax: &ProjectSyntax) -> ProjectDetails {
    let database_type = syntax
        .properties()
        .filter(|property| {
            property
                .name()
                .and_then(|name| name.single_part())
                .is_some_and(|name| name.eq_ignore_ascii_case("database_type"))
        })
        .filter_map(|property| {
            let value = property.value()?;
            value.text().or_else(|| value.words())
        })
        .last();
    ProjectDetails {
        name: last_name(syntax.name()),
        note: syntax.notes().filter_map(|note| note.text()).last(),
        database_type,
    }
}
