//! The ids of a link with changes (PG-04.3): the ones the link's writer chose, which may look like
//! names (`users`), and the new ids the core gives their objects. Only fields that hold ids are
//! changed; a name, a comment or a default with the same text stays as it is.

use std::collections::{HashMap, HashSet};

use serde_json::{Map, Value, json};

use crate::document_lookup::find_column;
use crate::model::{Diagram, Id};
use crate::protocol::{CoreFailure, ErrorCode};

/// What an `id` field of an operation does.
#[derive(Clone, Copy, PartialEq, Eq)]
enum IdRole {
    /// Names an object an operation before this one made.
    Names,
    /// Gives a new object its id.
    Makes,
    /// In the `set` of an update: names a check the column already has, or makes a new one.
    NamesOrMakes,
}

/// The new id of every id the link has chosen so far.
#[derive(Default)]
pub(super) struct LinkIds {
    new_ids: HashMap<Id, Id>,
}

/// One operation being rewritten.
struct OperationIds<'link> {
    link_ids: &'link mut LinkIds,
    make_id: &'link mut dyn FnMut() -> Id,
    /// The new ids of the checks the updated column has.
    own_check_ids: HashSet<Id>,
    /// The first id the operation may not use, for when the operation itself does not refuse it.
    problem: Option<CoreFailure>,
}

impl LinkIds {
    /// Puts the new ids into `operation`, making one for each object it adds; `document` is the
    /// diagram as the operations before it left it. An id that names nothing yet stays as it is,
    /// so the operation refuses it in its own words. Returns the failure for one that does not.
    pub(super) fn rewrite(
        &mut self,
        operation: &mut Value,
        document: &Diagram,
        make_id: &mut dyn FnMut() -> Id,
    ) -> Option<CoreFailure> {
        let own_check_ids = self.checks_of_updated_column(operation, document);
        let fields = operation.as_object_mut()?;
        let name = fields.get("op").and_then(Value::as_str).unwrap_or_default();
        let is_adding = name.ends_with(".add");
        let mut ids = OperationIds {
            link_ids: self,
            make_id,
            own_check_ids,
            problem: None,
        };
        let role_inside = |field: &str| match field {
            "set" => IdRole::NamesOrMakes,
            _ if is_adding => IdRole::Makes,
            _ => IdRole::Names,
        };
        // What the operation makes comes first: a new table's indexes name its new columns.
        for (field, value) in fields.iter_mut() {
            ids.make_new_ids(field, value, role_inside(field));
        }
        for (field, value) in fields.iter_mut() {
            ids.replace_names(field, value);
        }
        ids.problem
    }

    /// The new id of an id the link chose.
    pub(super) fn new_id_of(&self, link_id: &str) -> Option<&Id> {
        self.new_ids.get(link_id)
    }

    /// The failure with the link's own ids in place of the new ones, which its writer never saw.
    pub(super) fn in_link_words(&self, mut failure: CoreFailure) -> CoreFailure {
        for (link_id, new_id) in &self.new_ids {
            failure.message = failure.message.replace(new_id.as_str(), link_id);
            for detail in failure.details.iter_mut().flat_map(Map::values_mut) {
                replace_text(detail, new_id, link_id);
            }
        }
        failure
    }

    fn checks_of_updated_column(&self, operation: &Value, document: &Diagram) -> HashSet<Id> {
        let column = operation["id"]
            .as_str()
            .filter(|_| operation["op"] == "column.update")
            .and_then(|link_id| self.new_id_of(link_id))
            .and_then(|column_id| find_column(document, column_id));
        let checks = column.map(|place| &place.column(document).checks);
        checks
            .into_iter()
            .flatten()
            .map(|check| check.id.clone())
            .collect()
    }
}

/// Replaces `from` with `to` in every text of a detail.
fn replace_text(value: &mut Value, from: &str, to: &str) {
    match value {
        Value::String(text) if text.contains(from) => *text = text.replace(from, to),
        Value::Array(items) => items
            .iter_mut()
            .for_each(|item| replace_text(item, from, to)),
        Value::Object(fields) => fields
            .values_mut()
            .for_each(|field| replace_text(field, from, to)),
        _ => {}
    }
}

/// Whether a field other than `id` holds the id of another object, or a list of them. The columns
/// of sample rows are ids too, where a table's own `columns` are objects.
fn names_other_objects(field: &str) -> bool {
    field.ends_with("_id") || field == "ids" || field.ends_with("_ids") || field == "columns"
}

impl OperationIds<'_> {
    fn note_problem(&mut self, code: ErrorCode, link_id: &str, message: String) {
        self.problem.get_or_insert_with(|| {
            CoreFailure::with_details(
                code,
                message,
                Map::from_iter([("id".to_string(), json!(link_id))]),
            )
        });
    }

    /// Makes the new id of an id the operation gives an object. One given before keeps its new
    /// id, which the operation then finds taken.
    fn make(&mut self, link_id: &Value) {
        let Some(link_id) = link_id.as_str().filter(|link_id| !link_id.is_empty()) else {
            return;
        };
        if self.link_ids.new_ids.contains_key(link_id) {
            self.note_problem(
                ErrorCode::Conflict,
                link_id,
                format!("The id {link_id} was given to an object before"),
            );
            return;
        }
        let new_id = (self.make_id)();
        self.link_ids.new_ids.insert(link_id.to_string(), new_id);
    }

    fn is_own_check(&self, link_id: &Value) -> bool {
        link_id
            .as_str()
            .and_then(|link_id| self.link_ids.new_id_of(link_id))
            .is_some_and(|new_id| self.own_check_ids.contains(new_id))
    }

    /// Makes the ids of every object in `value`, and of a copied table and what is in it.
    fn make_new_ids(&mut self, field: &str, value: &Value, role: IdRole) {
        match (field, value) {
            ("new_id", link_id) => self.make(link_id),
            ("id_map", Value::Object(copies)) => {
                copies.values().for_each(|link_id| self.make(link_id));
            }
            (_, Value::Object(fields)) => {
                if let Some(link_id) = fields.get("id")
                    && (role == IdRole::Makes
                        || (role == IdRole::NamesOrMakes && !self.is_own_check(link_id)))
                {
                    self.make(link_id);
                }
                for (field, value) in fields {
                    self.make_new_ids(field, value, role);
                }
            }
            (_, Value::Array(items)) => {
                for item in items {
                    self.make_new_ids(field, item, role);
                }
            }
            _ => {}
        }
    }

    /// Puts the new id in place of an id.
    fn replace(&mut self, value: &mut Value) {
        let Value::String(link_id) = value else {
            return;
        };
        if link_id.is_empty() {
            return;
        }
        if let Some(new_id) = self.link_ids.new_ids.get(link_id.as_str()) {
            link_id.clone_from(new_id);
        } else {
            let link_id = link_id.clone();
            self.note_problem(
                ErrorCode::NotFound,
                &link_id,
                format!("Nothing before this has the id {link_id}"),
            );
        }
    }

    /// Puts the new ids in place of every id in the field: what it names and what it made.
    fn replace_names(&mut self, field: &str, value: &mut Value) {
        match value {
            Value::String(_) if field == "id" || names_other_objects(field) => self.replace(value),
            Value::Object(copies) if field == "id_map" => {
                for (link_id, mut copy_id) in std::mem::take(copies) {
                    let mut source_id = Value::String(link_id);
                    self.replace(&mut source_id);
                    self.replace(&mut copy_id);
                    copies.insert(source_id.as_str().unwrap_or_default().to_string(), copy_id);
                }
            }
            Value::Object(fields) => {
                for (field, value) in fields {
                    self.replace_names(field, value);
                }
            }
            Value::Array(items) => {
                for item in items {
                    self.replace_names(field, item);
                }
            }
            _ => {}
        }
    }
}
