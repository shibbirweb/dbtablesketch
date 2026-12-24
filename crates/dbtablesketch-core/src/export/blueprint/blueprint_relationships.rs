//! The foreign keys and relationships of a Laravel Blueprint draft (EX-04.3, EX-04.6;
//! `blueprint-relationships.ts`). Blueprint 2.13 makes a `belongsTo` of every column with `foreign:`
//! and of every `uuid` column that ends with `_id`, and names its methods itself, so a key stands
//! only where the migration and the model come out right; what does not is named in the omissions.

use std::collections::HashMap;

use super::blueprint_columns::{draft_value, shown};
use super::blueprint_comments::default_schema_name;
use super::draft_table::{DraftIndex, DraftTable, first_word};
use super::model_names::{plain_model_name, regular_plural_of, singular_of, snake_name};
use crate::export::laravel::column_types::LaravelDialect;
use crate::export::laravel::keys::implied_name;
use crate::export::migration_order::is_foreign_key;
use crate::export::primary_key::primary_key_column_ids;
use crate::export::refused_by_database::foreign_key_text;
use crate::export::sql::many_to_many_text;
use crate::model::{Diagram, ReferentialAction, Relationship, RelationshipKind};
use crate::validation::cascade_tree::{CascadeTree, refuses_cascade_paths};

/// The word of each action; Blueprint has none for `SET DEFAULT`.
fn action_word(action: ReferentialAction) -> Option<&'static str> {
    match action {
        ReferentialAction::Cascade => Some("cascade"),
        ReferentialAction::Restrict => Some("restrict"),
        ReferentialAction::SetNull => Some("null"),
        ReferentialAction::NoAction => Some("no_action"),
        ReferentialAction::SetDefault => None,
    }
}

/// The methods a model has already that a table or a column may be named like.
const MODEL_METHODS: &str = "append boot booted booting casts created creating decrement delete deleted deleting destroy \
    except factory fill fillable fresh guard increment is load observe on only push query \
    refresh reguard replicate replicating retrieved save saved saving through touch touches \
    unguard unguarded update updated updating with";

/// A foreign key over one column, by the draft's names.
struct DraftKey {
    /// The places of the two tables in the draft.
    from: usize,
    to: usize,
    column_name: String,
    /// The table it names, without the schema the database looks in by itself.
    table_name: String,
    /// The column it names.
    to_column_name: String,
}

/// What a method is called in PHP, which reads its letters in any case.
fn method_key(name: &str) -> String {
    name.replace(|letter: char| !letter.is_alphanumeric(), "")
        .to_lowercase()
}

/// Whether PHP takes the name, in camel case, for a method or a class.
fn is_php_name(name: &str) -> bool {
    name.chars()
        .all(|letter| letter.is_alphanumeric() || letter == '_')
        && name
            .trim_start_matches('_')
            .starts_with(|first: char| !first.is_numeric())
}

/// What Blueprint names the relationship of a column: the text before the last `_id`.
fn relationship_name(column_name: &str) -> &str {
    column_name
        .rfind("_id")
        .map_or(column_name, |end| &column_name[..end])
}

/// Whether an entry can name the relationship of the column, which Blueprint finds by `<name>_id`.
fn is_named_by_entry(column_name: &str) -> bool {
    column_name.ends_with("_id") && column_name == column_name.to_lowercase()
}

/// Whether Laravel finds the column by the name of the relationship's method.
fn is_found_by_method(column_name: &str) -> bool {
    is_named_by_entry(column_name)
        && !column_name.starts_with('_')
        && column_name
            .split('_')
            .skip(1)
            .all(|word| word.starts_with(|first: char| first.is_ascii_lowercase()))
}

/// The plural of a name in snake case, when it is known.
fn plural_of_name(name: &str) -> Option<String> {
    let (start, last_word) = name.split_at(name.rfind('_').map_or(0, |place| place + 1));
    Some(format!("{start}{}", regular_plural_of(last_word)?))
}

/// Whether Blueprint leaves the table of a `uuid` key to Laravel, which takes the plural of the
/// column's name and its `id`, and that may be another one.
fn is_table_guessed_wrong(key: &DraftKey) -> bool {
    let start = key
        .column_name
        .strip_suffix(&key.to_column_name)
        .and_then(|start| start.strip_suffix('_'));
    let Some(start) = start else {
        return false;
    };
    let lower_start = start.to_lowercase();
    let lower_table_name = key.table_name.to_lowercase();
    (lower_start == lower_table_name || lower_start == singular_of(&lower_table_name))
        && (key.to_column_name != "id" || plural_of_name(start).as_ref() != Some(&key.table_name))
}

/// Whether the definition is of the type whose key Blueprint makes with the column.
fn is_uuid(definition: &str) -> bool {
    first_word(definition) == "uuid"
}

/// The call of a relationship that Blueprint makes without its columns.
fn call_omission(
    other_table_name: &str,
    word: &str,
    model_name: &str,
    column_names: &[&str],
) -> String {
    format!(
        "The relationship to {} has to be {word}({model_name}::class, '{}') in the model, since a draft cannot say its column",
        shown(other_table_name),
        column_names.join("', '")
    )
}

/// The methods of a model, each with the column or relationship it is of.
type Methods = Vec<(String, String)>;

fn owner_of<'methods>(methods: &'methods Methods, key: &str) -> Option<&'methods str> {
    methods
        .iter()
        .find(|(method, _)| method == key)
        .map(|(_, owner)| owner.as_str())
}

/// The methods of a model before it has its relationships.
fn first_methods(draft: &DraftTable<'_>) -> Methods {
    let mut methods: Methods = MODEL_METHODS
        .split(' ')
        .map(|name| (name.to_owned(), String::new()))
        .collect();
    for entry in &draft.entries {
        let name = relationship_name(&entry.key);
        let is_made = entry.key.ends_with("_id")
            && entry.definition.as_deref().is_some_and(is_uuid)
            && is_php_name(name);
        if is_made && owner_of(&methods, &method_key(name)).is_none() {
            methods.push((method_key(name), entry.key.clone()));
        }
    }
    methods
}

fn has_column_named(draft: &DraftTable<'_>, key: &str) -> bool {
    draft
        .column_names
        .iter()
        .any(|name| method_key(name) == key)
}

struct RelationshipWriter<'draft, 'document> {
    drafts: &'draft mut [DraftTable<'document>],
    laravel: &'static LaravelDialect,
    late_foreign_keys: &'draft [&'document Relationship],
    methods: Vec<Methods>,
    cascades: CascadeTree,
}

impl RelationshipWriter<'_, '_> {
    /// Writes the foreign key on its column, or says why not; gives the key when both models get
    /// it.
    fn add_foreign_key(
        &mut self,
        relationship: &Relationship,
        from: usize,
        to: usize,
    ) -> Option<DraftKey> {
        let text = shown(&foreign_key_text(
            relationship,
            self.drafts[from].table,
            self.drafts[to].table,
        ));
        match self.written_key(relationship, from, to, &text) {
            Ok(key) => Some(key),
            Err((reason, key)) => {
                self.drafts[from]
                    .omissions
                    .push(format!("{text} is left out, since {reason}"));
                key
            }
        }
    }

    /// The key once it is on its column, or why it is not, with the key when the models have the
    /// relationship without it.
    fn written_key(
        &mut self,
        relationship: &Relationship,
        from: usize,
        to: usize,
        text: &str,
    ) -> Result<DraftKey, (String, Option<DraftKey>)> {
        let without_key = |reason: String| Err((reason, None));
        let names = match relationship.from.column_ids.as_slice() {
            [column_id] => self.drafts[from].column_name(column_id).zip(
                relationship
                    .to
                    .column_ids
                    .first()
                    .and_then(|to_column_id| self.drafts[to].column_name(to_column_id)),
            ),
            _ => None,
        };
        let Some((column_name, to_column_name)) = names else {
            return without_key("a draft has only keys of one column".to_owned());
        };
        let definition = self.drafts[from].definition(column_name).to_owned();
        if definition.is_empty() || column_name == "id" {
            return without_key(format!(
                "Blueprint makes no key of a column named {column_name}"
            ));
        }
        if definition.starts_with("uuid:") || definition.contains(" foreign:") {
            return without_key(format!("{column_name} is a key already"));
        }
        let to_model = &self.drafts[to].model;
        let to_model_name = to_model.name.clone();
        let table_name = to_model.table_name.as_str();
        let key = DraftKey {
            from,
            to,
            column_name: column_name.to_owned(),
            table_name: table_name
                .strip_prefix(default_schema_name(self.laravel))
                .and_then(|rest| rest.strip_prefix('.'))
                .unwrap_or(table_name)
                .to_owned(),
            to_column_name: to_column_name.to_owned(),
        };
        let is_uuid = is_uuid(&definition);
        if let Some(reason) = self.reason_without_key(&key, &relationship.id, is_uuid) {
            if !(is_uuid && self.keeps_relationship(&key)) {
                return without_key(reason);
            }
            // `uuid:User` names the model.
            if let Some(definition) = self.drafts[from].definition_mut(&key.column_name) {
                definition.insert_str("uuid".len(), &format!(":{to_model_name}"));
            }
            return Err((reason, Some(key)));
        }
        let belongs_to = self.belongs_to(&key);
        // Of a `uuid` column Blueprint makes the method with a key and without one.
        let is_made_anyway =
            is_uuid && key.column_name.ends_with("_id") && key.to_column_name == "id";
        if belongs_to.is_none() && !is_made_anyway {
            return without_key("the model has another method of the name it gets".to_owned());
        }
        let actions = self.written_actions(relationship, from, to);
        let has_restrict = self.laravel.sql.has_restrict();
        let draft = &mut self.drafts[from];
        draft
            .belongs_to
            .extend(belongs_to.filter(|entry| !entry.is_empty()));
        let mut written = if is_uuid {
            uuid_with_key(draft, &key.column_name, &definition).to_owned()
        } else {
            definition
        };
        let target = format!("{}.{}", key.table_name, key.to_column_name);
        written += &format!(" foreign:{}", draft_value(&target).unwrap_or_default());
        if plain_model_name(&key.table_name) != to_model_name {
            draft.omissions.push(format!(
                "The factory has to take {to_model_name} for {}, since Blueprint names another model",
                key.column_name
            ));
        }
        let [on_delete, on_update] = actions.unwrap_or_else(|| {
            draft.omissions.push(format!(
                "{text} has no actions, since {} refuses a second path of actions to a table",
                self.laravel.dialect.display_name()
            ));
            [None, None]
        });
        let mut lost = Vec::new();
        if relationship
            .name
            .as_ref()
            .is_some_and(|name| !name.is_empty())
        {
            lost.push("name");
        }
        for (word, lost_action, action) in [
            ("onDelete", "ON DELETE SET DEFAULT", on_delete),
            ("onUpdate", "ON UPDATE SET DEFAULT", on_update),
        ] {
            let action = action.map(|action| match action {
                ReferentialAction::Restrict if !has_restrict => ReferentialAction::NoAction,
                _ => action,
            });
            match action.map(action_word) {
                Some(Some(action_word)) => written += &format!(" {word}:{action_word}"),
                Some(None) => lost.push(lost_action),
                None => {}
            }
        }
        if !lost.is_empty() {
            draft.omissions.push(format!(
                "{text} loses its {}, since a draft cannot say that",
                lost.join(", ")
            ));
        }
        if let Some(definition) = draft.definition_mut(&key.column_name) {
            *definition = written;
        }
        Ok(key)
    }

    /// The key's actions, on delete and on update, or `None` when the database refuses them with
    /// those of the keys before.
    fn written_actions(
        &mut self,
        relationship: &Relationship,
        from: usize,
        to: usize,
    ) -> Option<[Option<ReferentialAction>; 2]> {
        let Relationship {
            on_delete,
            on_update,
            ..
        } = *relationship;
        // The draft has no `SET DEFAULT`, so it closes nothing.
        let said = |action: Option<ReferentialAction>| {
            action.filter(|action| *action != ReferentialAction::SetDefault)
        };
        let is_refused = refuses_cascade_paths(self.laravel.dialect)
            && self
                .cascades
                .join(to, from, said(on_delete), said(on_update))
                .is_some();
        (!is_refused).then_some([on_delete, on_update])
    }

    /// Why the migrations could not make the key, or `None` when they do.
    fn reason_without_key(
        &self,
        key: &DraftKey,
        relationship_id: &str,
        is_uuid: bool,
    ) -> Option<String> {
        let LaravelDialect {
            sql,
            dialect,
            has_unsigned: is_mysql_family,
            names_primary_keys,
            ..
        } = self.laravel;
        let to = &self.drafts[key.to];
        if key.table_name.contains('.') {
            return Some("a draft names no schema in a key".to_owned());
        }
        if ![&key.column_name, &key.table_name, &key.to_column_name]
            .iter()
            .all(|name| is_php_name(name))
        {
            return Some("a draft cannot name it".to_owned());
        }
        if self
            .late_foreign_keys
            .iter()
            .any(|late| late.id == relationship_id)
        {
            return Some(format!("{} is made later", shown(&to.table.name)));
        }
        if key.from == key.to && !self.is_key_there_at_once(to, &key.to_column_name) {
            return Some(format!(
                "Blueprint makes it before the key of {}",
                key.to_column_name
            ));
        }
        let name = implied_name(
            &self.drafts[key.from].model.table_name,
            &[&key.column_name],
            "foreign",
        );
        if (*is_mysql_family || *names_primary_keys)
            && name.encode_utf16().count() > sql.maximum_name_length()
        {
            return Some(format!(
                "the name Laravel gives it is too long for {}",
                dialect.display_name()
            ));
        }
        (is_uuid && is_table_guessed_wrong(key)).then(|| {
            format!(
                "Blueprint may take {} for a key to another table",
                key.column_name
            )
        })
    }

    /// Whether the key a table's foreign key to itself names is made with the table: MySQL's
    /// tables are made with their primary key, the others only with a counting one.
    fn is_key_there_at_once(&self, draft: &DraftTable<'_>, to_column_name: &str) -> bool {
        if self.laravel.sql.foreign_keys_in_table() {
            return true;
        }
        let primary_key = primary_key_column_ids(draft.table);
        let [primary_column_id] = primary_key.as_slice() else {
            return false;
        };
        let definition = draft.definition(to_column_name);
        let word = first_word(definition);
        draft.column_name(primary_column_id) == Some(to_column_name)
            && (self.laravel.has_unsigned
                || word == "id"
                || word.ends_with("ncrements")
                || definition.contains(" autoIncrement"))
    }

    /// Whether the models can have the relationship of a `uuid` column without the key.
    fn keeps_relationship(&self, key: &DraftKey) -> bool {
        let name = relationship_name(&key.column_name);
        key.to_column_name == "id"
            && is_found_by_method(&key.column_name)
            && is_php_name(name)
            && owner_of(&self.methods[key.from], &method_key(name))
                == Some(key.column_name.as_str())
    }

    /// The entry of the key under `belongsTo:`, an empty text where Blueprint makes the
    /// relationship of the column alone, or `None` when the model would have two methods of one
    /// name.
    fn belongs_to(&mut self, key: &DraftKey) -> Option<String> {
        let to = &self.drafts[key.to];
        let model_name = to.model.name.as_str();
        let column_name = key.column_name.as_str();
        let name = relationship_name(column_name);
        let methods = &mut self.methods[key.from];
        let is_free = |method: &str| {
            is_php_name(method)
                && owner_of(methods, &method_key(method)).is_none_or(|owner| owner == column_name)
        };
        let is_to_id = key.to_column_name == "id";
        let singular_table_name;
        let (method, entry, is_said) = if is_to_id && is_named_by_entry(column_name) {
            // The other form names the method after the model.
            let forms = [name, model_name];
            let from = &self.drafts[key.from];
            let is_free_of_columns =
                |method: &&str| is_free(method) && !has_column_named(from, &method_key(method));
            let method = forms
                .into_iter()
                .find(is_free_of_columns)
                .or_else(|| forms.into_iter().find(|method| is_free(method)))?;
            let entry = if method != name {
                format!("{model_name}.id:{name}")
            } else if snake_name(model_name) == name {
                model_name.to_owned()
            } else {
                format!("{model_name}:{name}")
            };
            (
                method,
                entry,
                method != name || !is_found_by_method(column_name),
            )
        } else {
            singular_table_name = singular_of(&key.table_name.to_lowercase());
            let method = if is_to_id { name } else { &singular_table_name };
            if !is_free(method) {
                return None;
            }
            let is_said = is_to_id || plain_model_name(&key.table_name) != model_name;
            (method, String::new(), is_said)
        };
        let method = method_key(method);
        if owner_of(methods, &method).is_none() {
            methods.push((method, column_name.to_owned()));
        }
        if is_said {
            let column_names = [column_name, key.to_column_name.as_str()];
            let omission = call_omission(
                &to.table.name,
                "belongsTo",
                model_name,
                &column_names[..if is_to_id { 1 } else { 2 }],
            );
            self.drafts[key.from].omissions.push(omission);
        }
        Some(entry)
    }

    /// Adds the other side of a key, `hasMany` or `hasOne`, to the model it names.
    fn add_other_side(
        &mut self,
        key: &DraftKey,
        relationship: &Relationship,
        is_one_of_several: bool,
    ) {
        let is_one = relationship.kind == RelationshipKind::OneToOne;
        let from = &self.drafts[key.from];
        let from_table_name = from.table.name.as_str();
        let model_name = from.model.name.clone();
        let column_name = key.column_name.as_str();
        let is_to_id = key.to_column_name == "id";
        let is_found_by_model =
            format!("{}_id", snake_name(&self.drafts[key.to].model.name)) == column_name;
        let child_name = snake_name(&model_name);
        let long_name = format!("{}_{child_name}", relationship_name(column_name));
        let methods = &mut self.methods[key.to];
        let to = &self.drafts[key.to];
        let free_keys = |method: &str| {
            let keys = if is_one {
                vec![method_key(method)]
            } else if let Some(plural) = plural_of_name(method) {
                vec![method_key(&plural)]
            } else {
                // Of a plural that is not known, the ones it may be.
                let key = method_key(method);
                vec![
                    format!("{key}s"),
                    format!("{key}es"),
                    key,
                    method_key(from_table_name),
                ]
            };
            keys.iter()
                .all(|key| owner_of(methods, key).is_none() && !has_column_named(to, key))
                .then_some(keys)
        };
        let free_form = if !is_to_id {
            free_keys(&child_name).map(|keys| {
                let entry = format!("{child_name}.{}:{column_name}", key.to_column_name);
                (keys, entry)
            })
        } else {
            let short_keys = if is_one_of_several && !is_found_by_model {
                None
            } else {
                free_keys(&child_name)
            };
            match short_keys {
                Some(keys) => Some((keys, model_name.clone())),
                None => {
                    free_keys(&long_name).map(|keys| (keys, format!("{model_name}:{long_name}")))
                }
            }
        };
        let omission = match &free_form {
            None => Some(format!(
                "The relationship to {} by {column_name} is left out, since the model has another of its name",
                shown(from_table_name)
            )),
            Some(_) if is_to_id && !is_found_by_model => Some(call_omission(
                from_table_name,
                if is_one { "hasOne" } else { "hasMany" },
                &model_name,
                &[column_name],
            )),
            Some(_) => None,
        };
        let to = &mut self.drafts[key.to];
        to.omissions.extend(omission);
        if let Some((keys, entry)) = free_form {
            for key in keys {
                methods.push((key, entry.clone()));
            }
            if is_one {
                to.has_one.push(entry);
            } else {
                to.has_many.push(entry);
            }
        }
    }

    /// Says which methods Blueprint makes of `uuid` columns that PHP cannot read or a model has.
    fn say_refused_methods(&mut self) {
        for (draft, methods) in self.drafts.iter_mut().zip(&self.methods) {
            for entry in &draft.entries {
                let is_made = entry.key.ends_with("_id")
                    && entry
                        .definition
                        .as_deref()
                        .is_some_and(|definition| first_word(definition).starts_with("uuid"));
                if is_made && !methods.iter().any(|(_, owner)| *owner == entry.key) {
                    draft.omissions.push(format!(
                        "The relationship Blueprint makes of {} has to be named otherwise in the model, which cannot have its method",
                        shown(&entry.key)
                    ));
                }
            }
        }
    }
}

/// The definition of a `uuid` column that gets a key: Blueprint puts the other modifiers behind the
/// key, where Laravel does not read them.
fn uuid_with_key(draft: &mut DraftTable<'_>, column_name: &str, definition: &str) -> &'static str {
    for word in ["default", "comment"] {
        if definition.contains(&format!(" {word}:")) {
            draft.omissions.push(format!(
                "{column_name} has no {word}, since Blueprint loses it on a uuid key"
            ));
        }
    }
    for word in ["primary", "unique"] {
        if definition.rsplit(' ').next() == Some(word) {
            draft.indexes.push(DraftIndex {
                word,
                column_names: vec![column_name.to_owned()],
            });
        }
    }
    if definition.starts_with("uuid nullable") {
        "uuid nullable"
    } else {
        "uuid"
    }
}

/// Adds the foreign keys and relationships to the models. `document` is the export without what the
/// database refuses, `whole_document` has the tables outside of it too, and `late_foreign_keys` are
/// the ones whose table is made after theirs.
pub(super) fn add_relationships<'document>(
    drafts: &mut [DraftTable<'document>],
    document: &'document Diagram,
    whole_document: &Diagram,
    laravel: &'static LaravelDialect,
    late_foreign_keys: &[&'document Relationship],
) {
    let places: HashMap<&str, usize> = drafts
        .iter()
        .enumerate()
        .map(|(place, draft)| (draft.table.id.as_str(), place))
        .collect();
    let exported: HashMap<&str, &Relationship> = document
        .schema
        .relationships
        .iter()
        .map(|relationship| (relationship.id.as_str(), relationship))
        .collect();
    let mut writer = RelationshipWriter {
        methods: drafts.iter().map(first_methods).collect(),
        cascades: CascadeTree::new(drafts.len()),
        drafts,
        laravel,
        late_foreign_keys,
    };
    let mut written: Vec<(DraftKey, &Relationship)> = Vec::new();
    for whole_relationship in &whole_document.schema.relationships {
        let to_table_id = whole_relationship.to.table_id.as_str();
        let Some(&from) = places.get(whole_relationship.from.table_id.as_str()) else {
            continue;
        };
        let to = places.get(to_table_id).copied();
        let relationship = exported.get(whole_relationship.id.as_str());
        if let (true, Some(to), Some(relationship)) =
            (is_foreign_key(whole_relationship), to, relationship)
        {
            if let Some(key) = writer.add_foreign_key(relationship, from, to) {
                written.push((key, relationship));
            }
            continue;
        }
        let to_table = whole_document
            .schema
            .tables
            .iter()
            .find(|table| table.id == to_table_id);
        let Some(to_table) = to_table else {
            continue;
        };
        let draft = &mut writer.drafts[from];
        if is_foreign_key(whole_relationship) {
            draft.omissions.push(shown(&format!(
                "{} is left out, since {} is not in this export",
                foreign_key_text(whole_relationship, draft.table, to_table),
                to_table.name
            )));
        } else if to.is_some() {
            draft
                .omissions
                .push(shown(&many_to_many_text(draft.table, to_table)));
        }
    }
    for (key, relationship) in &written {
        let is_one_of_several = written
            .iter()
            .filter(|(other, _)| other.from == key.from && other.to == key.to)
            .count()
            > 1;
        writer.add_other_side(key, relationship, is_one_of_several);
    }
    writer.say_refused_methods();
}
