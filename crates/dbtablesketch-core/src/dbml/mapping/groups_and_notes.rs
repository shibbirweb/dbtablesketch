//! Table groups, sticky notes and the project.

use std::collections::HashMap;

use super::super::syntax_view::{
    NamedSyntax, ProjectSyntax, StickyNoteSyntax, SyntaxView, SyntaxWithSettings, TableGroupSyntax,
};
use super::{
    DefinedKind, MappedTable, Mapping, MappingProblemKind, ProjectDetails, comment_of, last_name,
    last_setting,
};
use crate::model::{FontSize, Group, Id, Note};
use crate::operations::DEFAULT_NOTE_COLOR;

impl Mapping {
    /// Makes the groups and puts the tables in them.
    pub(super) fn read_groups<'tree>(
        &mut self,
        tables: &mut [MappedTable],
        blocks: impl Iterator<Item = TableGroupSyntax<'tree>>,
    ) -> Vec<Group> {
        let mut groups = Vec::new();
        let mut group_names: HashMap<Id, String> = HashMap::new();
        for block in blocks {
            if let Some(group) = self.read_group(&block, tables, &group_names) {
                group_names.insert(group.id.clone(), group.name.clone());
                groups.push(group);
            }
        }
        groups
    }

    /// Makes a group and puts its tables in it; `None` when it has no name. A table that an
    /// earlier group has stays there (D19 of the dbml-parser plan).
    fn read_group(
        &mut self,
        syntax: &TableGroupSyntax,
        tables: &mut [MappedTable],
        earlier_group_names: &HashMap<Id, String>,
    ) -> Option<Group> {
        let written_name = syntax.name()?;
        let name = last_name(Some(written_name))?;
        // Only the last part is the group's name.
        if let Some(last_part) = written_name.written_parts().last() {
            self.define(DefinedKind::Group, None, std::slice::from_ref(last_part));
        }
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
                .and_then(|name| self.find_table(&name.written_parts()))
                .and_then(|place| tables.get_mut(place));
            let Some(mapped_table) = mapped_table else {
                continue;
            };
            let group_id = mapped_table
                .table
                .group_id
                .get_or_insert_with(|| group.id.clone());
            // Naming a table twice in one group changes nothing.
            if let Some(group_name) = earlier_group_names.get(group_id) {
                let kind = MappingProblemKind::TableInEarlierGroup {
                    table_name: mapped_table.qualified_name.text(),
                    group_name: group_name.clone(),
                };
                self.report(member.range(), kind);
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

    /// What the first `Project` block says; every other one is reported.
    pub(super) fn read_first_project<'tree>(
        &mut self,
        mut projects: impl Iterator<Item = ProjectSyntax<'tree>>,
    ) -> Option<ProjectDetails> {
        let first_project = projects.next()?;
        let first_place = first_project.range().start();
        for project in projects {
            let range = project.header_range();
            self.report(range, MappingProblemKind::SecondProject { first_place });
        }
        Some(read_project(&first_project))
    }
}

/// What a `Project` block says.
fn read_project(syntax: &ProjectSyntax) -> ProjectDetails {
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
