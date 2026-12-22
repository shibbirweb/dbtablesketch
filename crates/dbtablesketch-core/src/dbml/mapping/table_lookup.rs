//! Finds the table a name in the text means.

use std::collections::HashMap;

use super::QualifiedName;

/// The places of the tables in the schema's list, by name and by alias.
#[derive(Default)]
pub(super) struct TableLookup {
    places: HashMap<QualifiedName, usize>,
    alias_places: HashMap<String, usize>,
    /// The table of each name, whatever its schema; `None` when several schemas have one.
    only_places: HashMap<String, Option<usize>>,
}

impl TableLookup {
    /// Adds the table at `place`. Of two with one name or alias, the first one is meant.
    pub(super) fn add(&mut self, table_name: &QualifiedName, alias: Option<&str>, place: usize) {
        if let Some(alias) = alias {
            self.alias_places.entry(alias.to_owned()).or_insert(place);
        }
        if self.places.contains_key(table_name) {
            return;
        }
        self.only_places
            .entry(table_name.name.clone())
            .and_modify(|only_place| *only_place = None)
            .or_insert(Some(place));
        self.places.insert(table_name.clone(), place);
    }

    /// The place of the table these name parts mean: a dotted name says its schema; a bare one is
    /// a table of the diagram's own schema, an alias, or the only table of that name anywhere.
    pub(super) fn find(&self, name_parts: Vec<String>) -> Option<usize> {
        let is_dotted = name_parts.len() > 1;
        let written_name = QualifiedName::from_parts(name_parts)?;
        let exact_place = self.places.get(&written_name).copied();
        if is_dotted {
            return exact_place;
        }
        exact_place
            .or_else(|| self.alias_places.get(&written_name.name).copied())
            .or_else(|| self.only_places.get(&written_name.name).copied().flatten())
    }
}
