//! Checks a parsed document against the file format's JSON Schema
//! (`packages/file-format/schema/dbtablesketch.schema.json`), as `packages/file-format/src/schema.ts`
//! does: a strict check for the current version, and a lenient one for files from a newer
//! version, which allows unknown fields and any `format_version`.
//!
//! The schema is compiled into the crate (`include_str!`, no file is read at run time), without
//! its indentation and descriptions, which `build.rs` leaves out to keep the modules small, and
//! interpreted here for the keywords it uses (`SUPPORTED_KEYWORDS` in the tests). A test fails when
//! the schema starts using a keyword, pattern or format this file does not check, so a schema
//! change cannot slip past the Rust reader. No JSON Schema crate and no regular expression
//! engine are needed.

use std::cell::RefCell;
use std::collections::{BTreeSet, HashMap};
use std::rc::Rc;
use std::sync::OnceLock;

use serde_json::{Map, Value};

use super::string_formats::{has_format, matches_pattern};

/// The schema text: the published one without indentation and descriptions (`build.rs`).
const SCHEMA_TEXT: &str = include_str!(concat!(env!("OUT_DIR"), "/dbtablesketch.schema.json"));

/// The most problems one check reports; a broken file can have thousands.
const PROBLEM_LIMIT: usize = 20;

fn strict_schema() -> &'static Value {
    static STRICT_SCHEMA: OnceLock<Value> = OnceLock::new();
    STRICT_SCHEMA.get_or_init(|| {
        serde_json::from_str(SCHEMA_TEXT).expect("the compiled-in schema is valid JSON")
    })
}

/// A copy of the schema with every `additionalProperties: false` left out and any
/// `format_version` of 0 or more allowed, as `lenientSchema` in `schema.ts`.
fn lenient_schema() -> &'static Value {
    static LENIENT_SCHEMA: OnceLock<Value> = OnceLock::new();
    LENIENT_SCHEMA.get_or_init(|| {
        let mut schema = lenient_copy(strict_schema());
        if let Some(root) = schema.as_object_mut() {
            root.remove("$id");
        }
        schema["properties"]["format_version"] = serde_json::json!({
            "type": "integer",
            "minimum": 0
        });
        schema
    })
}

fn lenient_copy(schema: &Value) -> Value {
    match schema {
        Value::Array(items) => Value::Array(items.iter().map(lenient_copy).collect()),
        Value::Object(fields) => Value::Object(
            fields
                .iter()
                .filter(|(key, value)| {
                    !(key.as_str() == "additionalProperties" && **value == Value::Bool(false))
                })
                .map(|(key, value)| (key.clone(), lenient_copy(value)))
                .collect(),
        ),
        other => other.clone(),
    }
}

/// Where a document breaks the current format's schema; empty when it follows it.
pub(super) fn schema_problems(document: &Value) -> Vec<String> {
    problems_against(document, strict_schema())
}

/// Where a newer document breaks the shapes this version can show; empty when it can be shown.
pub(super) fn lenient_schema_problems(document: &Value) -> Vec<String> {
    problems_against(document, lenient_schema())
}

fn problems_against(document: &Value, root_schema: &Value) -> Vec<String> {
    let checker = SchemaChecker::new(root_schema);
    let mut found = Problems::recording();
    checker.check(document, root_schema, &DocumentPath::Root, &mut found);
    let mut problems = found.lines.unwrap_or_default();
    let mut seen = BTreeSet::new();
    problems.retain(|problem| seen.insert(problem.clone()));
    problems.truncate(PROBLEM_LIMIT);
    problems
}

/// The parts of a newer document this version knows: every field the schema does not list is
/// left out, so the strict model can hold the rest. Run it only on a document that passed
/// [`lenient_schema_problems`]. Where the schema offers a choice (`anyOf`, `oneOf`), the first
/// choice the value follows decides which fields stay.
pub(super) fn known_parts(document: &Value) -> Value {
    let schema = lenient_schema();
    let checker = SchemaChecker::new(schema);
    checker.keep_known_parts(document, schema)
}

struct SchemaChecker<'schema> {
    root_schema: &'schema Value,
    /// Each schema object's rules, read once per checker (see [`NodeRules`]), by its address.
    rules_cache: RefCell<HashMap<*const Map<String, Value>, Rc<NodeRules<'schema>>>>,
}

/// The rules of one schema object, read from its keywords once. A large document meets the same
/// few hundred schema objects hundreds of thousands of times, and looking each keyword up again
/// every time was most of the check.
struct NodeRules<'schema> {
    /// Where `$ref` leads.
    reference: Option<&'schema Value>,
    type_names: Option<Vec<&'schema str>>,
    constant: Option<&'schema Value>,
    allowed: Option<&'schema [Value]>,
    min_length: Option<u64>,
    pattern: Option<&'schema str>,
    format: Option<&'schema str>,
    /// `minimum` as written (for its message) and as a number.
    minimum: Option<(&'schema Value, f64)>,
    exclusive_minimum: Option<(&'schema Value, f64)>,
    min_items: Option<u64>,
    items: Option<&'schema Value>,
    min_properties: Option<u64>,
    required: Vec<&'schema str>,
    properties: Option<&'schema Map<String, Value>>,
    additional_properties: Option<&'schema Value>,
    property_names: Option<&'schema Value>,
    dependent_schemas: Option<&'schema Map<String, Value>>,
    any_of: Option<&'schema [Value]>,
    one_of: Option<&'schema [Value]>,
}

/// `path` with one more JSON pointer step, escaped as RFC 6901 says.
fn child_path(path: &str, key: &str) -> String {
    format!("{path}/{}", key.replace('~', "~0").replace('/', "~1"))
}

fn problem(path: &str, message: impl AsRef<str>) -> String {
    let path = if path.is_empty() { "/" } else { path };
    format!("{path}: {}", message.as_ref())
}

/// Where a value is in the document. Its JSON pointer is written only for a problem that is
/// kept, so checking a document that follows the schema writes no path at all (a 5,000-table
/// file has hundreds of thousands of fields).
#[derive(Clone, Copy)]
enum DocumentPath<'parent> {
    Root,
    Field(&'parent DocumentPath<'parent>, &'parent str),
    Item(&'parent DocumentPath<'parent>, usize),
}

impl DocumentPath<'_> {
    /// The JSON pointer, `""` for the root.
    fn pointer(&self) -> String {
        match self {
            Self::Root => String::new(),
            Self::Field(parent, key) => child_path(&parent.pointer(), key),
            Self::Item(parent, index) => child_path(&parent.pointer(), &index.to_string()),
        }
    }
}

/// The problems a check finds: each one's line, or only how many when nobody reads them (a
/// choice tried for `anyOf` or `oneOf`, a property name, `is_valid`), so no line is written for
/// nothing.
struct Problems {
    lines: Option<Vec<String>>,
    count: usize,
}

impl Problems {
    fn recording() -> Self {
        Self {
            lines: Some(Vec::new()),
            count: 0,
        }
    }

    fn counting() -> Self {
        Self {
            lines: None,
            count: 0,
        }
    }

    fn is_recording(&self) -> bool {
        self.lines.is_some()
    }

    /// Counts one problem at `path`; writes its line, from `message`, only when recording.
    fn add(&mut self, path: &DocumentPath<'_>, message: impl FnOnce() -> String) {
        self.count += 1;
        if let Some(lines) = &mut self.lines {
            lines.push(problem(&path.pointer(), message()));
        }
    }
}

/// Whether a number is whole, as JavaScript's `Number.isInteger`.
fn is_whole_number(value: &Value) -> bool {
    value.is_i64() || value.is_u64() || value.as_f64().is_some_and(|number| number.fract() == 0.0)
}

/// Equality as JSON Schema defines it, where `5` and `5.0` are the same number.
fn json_values_equal(left: &Value, right: &Value) -> bool {
    match (left, right) {
        (Value::Number(left), Value::Number(right)) => left.as_f64() == right.as_f64(),
        (Value::Array(left), Value::Array(right)) => {
            left.len() == right.len()
                && left
                    .iter()
                    .zip(right)
                    .all(|(left, right)| json_values_equal(left, right))
        }
        (Value::Object(left), Value::Object(right)) => {
            left.len() == right.len()
                && left.iter().all(|(key, left_value)| {
                    right
                        .get(key)
                        .is_some_and(|right_value| json_values_equal(left_value, right_value))
                })
        }
        _ => left == right,
    }
}

fn has_type(value: &Value, type_name: &str) -> bool {
    match type_name {
        "object" => value.is_object(),
        "array" => value.is_array(),
        "string" => value.is_string(),
        "number" => value.is_number(),
        "integer" => value.is_number() && is_whole_number(value),
        "boolean" => value.is_boolean(),
        "null" => value.is_null(),
        _ => false,
    }
}

impl<'schema> SchemaChecker<'schema> {
    fn new(root_schema: &'schema Value) -> Self {
        Self {
            root_schema,
            rules_cache: RefCell::new(HashMap::new()),
        }
    }

    /// The rules of a schema object, read on its first use.
    fn rules_of(&self, rules: &'schema Map<String, Value>) -> Rc<NodeRules<'schema>> {
        let address = std::ptr::from_ref(rules);
        if let Some(node_rules) = self.rules_cache.borrow().get(&address) {
            return Rc::clone(node_rules);
        }
        let number_rule = |keyword: &str| {
            rules
                .get(keyword)
                .and_then(|argument| Some((argument, argument.as_f64()?)))
        };
        let node_rules = Rc::new(NodeRules {
            reference: rules
                .get("$ref")
                .and_then(Value::as_str)
                .map(|reference| self.resolve_reference(reference)),
            type_names: rules.get("type").map(|expected_type| match expected_type {
                Value::String(type_name) => vec![type_name.as_str()],
                Value::Array(type_names) => type_names.iter().filter_map(Value::as_str).collect(),
                _ => Vec::new(),
            }),
            constant: rules.get("const"),
            allowed: rules
                .get("enum")
                .and_then(Value::as_array)
                .map(Vec::as_slice),
            min_length: rules.get("minLength").and_then(Value::as_u64),
            pattern: rules.get("pattern").and_then(Value::as_str),
            format: rules.get("format").and_then(Value::as_str),
            minimum: number_rule("minimum"),
            exclusive_minimum: number_rule("exclusiveMinimum"),
            min_items: rules.get("minItems").and_then(Value::as_u64),
            items: rules.get("items"),
            min_properties: rules.get("minProperties").and_then(Value::as_u64),
            required: rules
                .get("required")
                .and_then(Value::as_array)
                .into_iter()
                .flatten()
                .filter_map(Value::as_str)
                .collect(),
            properties: rules.get("properties").and_then(Value::as_object),
            additional_properties: rules.get("additionalProperties"),
            property_names: rules.get("propertyNames"),
            dependent_schemas: rules.get("dependentSchemas").and_then(Value::as_object),
            any_of: rules
                .get("anyOf")
                .and_then(Value::as_array)
                .map(Vec::as_slice),
            one_of: rules
                .get("oneOf")
                .and_then(Value::as_array)
                .map(Vec::as_slice),
        });
        self.rules_cache
            .borrow_mut()
            .insert(address, Rc::clone(&node_rules));
        node_rules
    }

    fn resolve_reference(&self, reference: &str) -> &'schema Value {
        reference
            .strip_prefix('#')
            .and_then(|pointer| self.root_schema.pointer(pointer))
            .unwrap_or(&Value::Bool(false))
    }

    fn is_valid(&self, value: &Value, schema: &'schema Value) -> bool {
        let mut problems = Problems::counting();
        self.check(value, schema, &DocumentPath::Root, &mut problems);
        problems.count == 0
    }

    /// Adds one problem with `value` (at `path`) against `schema` to `problems` for each rule it
    /// breaks.
    fn check(
        &self,
        value: &Value,
        schema: &'schema Value,
        path: &DocumentPath<'_>,
        problems: &mut Problems,
    ) {
        let rules = match schema {
            Value::Bool(true) => return,
            Value::Object(rules) => self.rules_of(rules),
            _ => {
                problems.add(path, || "boolean schema is false".to_string());
                return;
            }
        };
        if let Some(referenced_schema) = rules.reference {
            self.check(value, referenced_schema, path, problems);
        }
        if let Some(type_names) = &rules.type_names
            && !type_names
                .iter()
                .any(|type_name| has_type(value, type_name))
        {
            problems.add(path, || format!("must be {}", type_names.join(",")));
            return;
        }
        if let Some(constant) = rules.constant
            && !json_values_equal(value, constant)
        {
            problems.add(path, || "must be equal to constant".to_string());
        }
        if let Some(allowed) = rules.allowed
            && !allowed
                .iter()
                .any(|allowed| json_values_equal(value, allowed))
        {
            problems.add(path, || {
                "must be equal to one of the allowed values".to_string()
            });
        }
        match value {
            Value::String(text) => check_string(text, &rules, path, problems),
            Value::Number(_) => check_number(value, &rules, path, problems),
            Value::Array(items) => self.check_array(items, &rules, path, problems),
            Value::Object(fields) => self.check_object(fields, &rules, path, problems),
            Value::Bool(_) | Value::Null => {}
        }
        if let Some(dependent_schemas) = rules.dependent_schemas
            && let Value::Object(fields) = value
        {
            for (key, dependent_schema) in dependent_schemas {
                if fields.contains_key(key) {
                    self.check(value, dependent_schema, path, problems);
                }
            }
        }
        if let Some(choices) = rules.any_of {
            self.check_choices(value, choices, path, problems, ChoiceRule::AnyOf);
        }
        if let Some(choices) = rules.one_of {
            self.check_choices(value, choices, path, problems, ChoiceRule::OneOf);
        }
    }

    /// Tries every choice without writing a line; only when the choices fail, and the caller
    /// records, are they checked again to write their lines, in the same order.
    fn check_choices(
        &self,
        value: &Value,
        choices: &'schema [Value],
        path: &DocumentPath<'_>,
        problems: &mut Problems,
        rule: ChoiceRule,
    ) {
        let matching_choice_count = choices
            .iter()
            .filter(|choice| self.is_valid(value, choice))
            .count();
        match (rule, matching_choice_count) {
            (ChoiceRule::AnyOf, 0) => {
                self.record_choice_problems(value, choices, path, problems);
                problems.add(path, || "must match a schema in anyOf".to_string());
            }
            (ChoiceRule::OneOf, 0) => {
                self.record_choice_problems(value, choices, path, problems);
                problems.add(path, || {
                    "must match exactly one schema in oneOf".to_string()
                });
            }
            (ChoiceRule::OneOf, 2..) => {
                problems.add(path, || {
                    "must match exactly one schema in oneOf".to_string()
                });
            }
            _ => {}
        }
    }

    /// Every choice's problems, when `problems` records lines.
    fn record_choice_problems(
        &self,
        value: &Value,
        choices: &'schema [Value],
        path: &DocumentPath<'_>,
        problems: &mut Problems,
    ) {
        if !problems.is_recording() {
            return;
        }
        for choice in choices {
            self.check(value, choice, path, problems);
        }
    }

    fn check_array(
        &self,
        items: &[Value],
        rules: &NodeRules<'schema>,
        path: &DocumentPath<'_>,
        problems: &mut Problems,
    ) {
        if let Some(minimum_count) = rules.min_items
            && (items.len() as u64) < minimum_count
        {
            problems.add(path, || {
                format!("must NOT have fewer than {minimum_count} items")
            });
        }
        if let Some(item_schema) = rules.items {
            for (index, item) in items.iter().enumerate() {
                self.check(
                    item,
                    item_schema,
                    &DocumentPath::Item(path, index),
                    problems,
                );
            }
        }
    }

    fn check_object(
        &self,
        fields: &Map<String, Value>,
        rules: &NodeRules<'schema>,
        path: &DocumentPath<'_>,
        problems: &mut Problems,
    ) {
        if let Some(minimum_count) = rules.min_properties
            && (fields.len() as u64) < minimum_count
        {
            problems.add(path, || {
                format!("must NOT have fewer than {minimum_count} properties")
            });
        }
        for required_key in &rules.required {
            if !fields.contains_key(*required_key) {
                problems.add(path, || {
                    format!("must have required property '{required_key}'")
                });
            }
        }
        for (key, field_value) in fields {
            if let Some(key_schema) = rules.property_names
                && !self.is_valid(&Value::String(key.clone()), key_schema)
            {
                problems.add(path, || format!("property name '{key}' is invalid"));
            }
            let field_path = DocumentPath::Field(path, key);
            if let Some(field_schema) = rules
                .properties
                .and_then(|known_fields| known_fields.get(key))
            {
                self.check(field_value, field_schema, &field_path, problems);
            } else if rules.additional_properties == Some(&Value::Bool(false)) {
                problems.add(path, || {
                    format!("must NOT have additional properties ({key})")
                });
            } else if let Some(additional_field_schema) = rules.additional_properties {
                self.check(field_value, additional_field_schema, &field_path, problems);
            }
        }
    }

    /// `value` without the fields `schema` does not list (see [`known_parts`]).
    fn keep_known_parts(&self, value: &Value, schema: &'schema Value) -> Value {
        let Value::Object(rules) = schema else {
            return value.clone();
        };
        if let Some(reference) = rules.get("$ref").and_then(Value::as_str) {
            return self.keep_known_parts(value, self.resolve_reference(reference));
        }
        for choice_keyword in ["anyOf", "oneOf"] {
            if let Some(choices) = rules.get(choice_keyword).and_then(Value::as_array) {
                return match choices.iter().find(|choice| self.is_valid(value, choice)) {
                    Some(choice) => self.keep_known_parts(value, choice),
                    None => value.clone(),
                };
            }
        }
        match value {
            Value::Array(items) => match rules.get("items") {
                Some(item_schema) => Value::Array(
                    items
                        .iter()
                        .map(|item| self.keep_known_parts(item, item_schema))
                        .collect(),
                ),
                None => value.clone(),
            },
            Value::Object(fields) => {
                let known_fields = rules.get("properties").and_then(Value::as_object);
                let additional_field_schema = rules.get("additionalProperties");
                let mut kept_fields = Map::new();
                for (key, field_value) in fields {
                    let field_schema = known_fields
                        .and_then(|known_fields| known_fields.get(key))
                        .or(additional_field_schema);
                    if let Some(field_schema) = field_schema {
                        kept_fields.insert(
                            key.clone(),
                            self.keep_known_parts(field_value, field_schema),
                        );
                    }
                }
                Value::Object(kept_fields)
            }
            _ => value.clone(),
        }
    }
}

#[derive(Clone, Copy)]
enum ChoiceRule {
    AnyOf,
    OneOf,
}

fn check_string(
    text: &str,
    rules: &NodeRules<'_>,
    path: &DocumentPath<'_>,
    problems: &mut Problems,
) {
    if let Some(minimum_length) = rules.min_length
        && (text.chars().count() as u64) < minimum_length
    {
        problems.add(path, || {
            format!("must NOT have fewer than {minimum_length} characters")
        });
    }
    if let Some(pattern) = rules.pattern
        && matches_pattern(pattern, text) != Some(true)
    {
        problems.add(path, || format!("must match pattern \"{pattern}\""));
    }
    if let Some(format) = rules.format
        && has_format(format, text) != Some(true)
    {
        problems.add(path, || format!("must match format \"{format}\""));
    }
}

fn check_number(
    value: &Value,
    rules: &NodeRules<'_>,
    path: &DocumentPath<'_>,
    problems: &mut Problems,
) {
    let Some(number) = value.as_f64() else {
        return;
    };
    if let Some((written_minimum, minimum)) = rules.minimum
        && number < minimum
    {
        problems.add(path, || format!("must be >= {written_minimum}"));
    }
    if let Some((written_minimum, exclusive_minimum)) = rules.exclusive_minimum
        && number <= exclusive_minimum
    {
        problems.add(path, || format!("must be > {written_minimum}"));
    }
}

#[cfg(test)]
mod tests {
    use serde_json::Value;

    use super::super::string_formats::{DATE_TIME_FORMAT, HEX_COLOR_PATTERN};
    use super::{SCHEMA_TEXT, child_path, strict_schema};

    const PUBLISHED_SCHEMA_TEXT: &str =
        include_str!("../../../../packages/file-format/schema/dbtablesketch.schema.json");

    /// Where the compiled-in schema says something else than the published one: any difference
    /// but a `description` text that is left out.
    fn schema_differences(
        published: &Value,
        compiled: &Value,
        pointer: &str,
        differences: &mut Vec<String>,
    ) {
        match (published, compiled) {
            (Value::Object(published_fields), Value::Object(compiled_fields)) => {
                for (name, published_value) in published_fields {
                    let field_pointer = child_path(pointer, name);
                    match compiled_fields.get(name) {
                        Some(compiled_value) => schema_differences(
                            published_value,
                            compiled_value,
                            &field_pointer,
                            differences,
                        ),
                        None if name == "description" && published_value.is_string() => {}
                        None => differences.push(format!("{field_pointer}: left out")),
                    }
                }
                for name in compiled_fields.keys() {
                    if !published_fields.contains_key(name) {
                        differences.push(format!("{}: added", child_path(pointer, name)));
                    }
                }
            }
            (Value::Array(published_items), Value::Array(compiled_items))
                if published_items.len() == compiled_items.len() =>
            {
                for (index, (published_item, compiled_item)) in
                    published_items.iter().zip(compiled_items).enumerate()
                {
                    let item_pointer = child_path(pointer, &index.to_string());
                    schema_differences(published_item, compiled_item, &item_pointer, differences);
                }
            }
            _ if published == compiled => {}
            _ => differences.push(format!("{pointer}: {published} became {compiled}")),
        }
    }

    #[test]
    fn the_compiled_in_schema_means_the_same_as_the_published_one() {
        let published: Value = serde_json::from_str(PUBLISHED_SCHEMA_TEXT).expect("valid JSON");
        let mut differences = Vec::new();
        schema_differences(&published, strict_schema(), "", &mut differences);
        assert_eq!(differences, Vec::<String>::new());
        assert!(!SCHEMA_TEXT.contains('\n'));
        assert!(SCHEMA_TEXT.len() < PUBLISHED_SCHEMA_TEXT.len());
    }

    /// Every keyword this checker understands. Annotations (`$schema`, `$id`, `title`,
    /// `description`) and `$defs` hold no rule.
    const SUPPORTED_KEYWORDS: &[&str] = &[
        "$schema",
        "$id",
        "$defs",
        "$ref",
        "title",
        "description",
        "type",
        "const",
        "enum",
        "properties",
        "required",
        "additionalProperties",
        "propertyNames",
        "dependentSchemas",
        "minProperties",
        "items",
        "minItems",
        "minLength",
        "pattern",
        "format",
        "minimum",
        "exclusiveMinimum",
        "anyOf",
        "oneOf",
    ];

    /// Every place in `schema` this checker does not cover: a keyword it does not know, a
    /// pattern or format it cannot check, a `$ref` that leads nowhere, or an object that lists
    /// its fields but allows others (the lenient read would keep unknown fields of it).
    fn unchecked_schema_parts(
        schema: &Value,
        pointer: &str,
        is_inside_dependent_schema: bool,
        unchecked_parts: &mut Vec<String>,
    ) {
        let Value::Object(rules) = schema else {
            return;
        };
        for (keyword, argument) in rules {
            let keyword_pointer = child_path(pointer, keyword);
            if !SUPPORTED_KEYWORDS.contains(&keyword.as_str()) {
                unchecked_parts.push(format!("{keyword_pointer}: unknown keyword"));
                continue;
            }
            match keyword.as_str() {
                "pattern" if argument.as_str() != Some(HEX_COLOR_PATTERN) => {
                    unchecked_parts.push(format!("{keyword_pointer}: unknown pattern {argument}"));
                }
                "format" if argument.as_str() != Some(DATE_TIME_FORMAT) => {
                    unchecked_parts.push(format!("{keyword_pointer}: unknown format {argument}"));
                }
                "$ref" => {
                    let target = argument
                        .as_str()
                        .and_then(|reference| reference.strip_prefix('#'))
                        .and_then(|target_pointer| strict_schema().pointer(target_pointer));
                    if target.is_none() {
                        unchecked_parts.push(format!("{keyword_pointer}: leads nowhere"));
                    }
                }
                "$defs" | "properties" | "dependentSchemas" => {
                    for (name, subschema) in argument.as_object().into_iter().flatten() {
                        unchecked_schema_parts(
                            subschema,
                            &child_path(&keyword_pointer, name),
                            is_inside_dependent_schema || keyword == "dependentSchemas",
                            unchecked_parts,
                        );
                    }
                }
                "anyOf" | "oneOf" => {
                    for (index, subschema) in argument.as_array().into_iter().flatten().enumerate()
                    {
                        unchecked_schema_parts(
                            subschema,
                            &child_path(&keyword_pointer, &index.to_string()),
                            is_inside_dependent_schema,
                            unchecked_parts,
                        );
                    }
                }
                "items" | "additionalProperties" | "propertyNames" => {
                    unchecked_schema_parts(
                        argument,
                        &keyword_pointer,
                        is_inside_dependent_schema,
                        unchecked_parts,
                    );
                }
                _ => {}
            }
        }
        let is_closed = rules.get("additionalProperties") == Some(&Value::Bool(false));
        if rules.contains_key("properties") && !is_closed && !is_inside_dependent_schema {
            unchecked_parts.push(format!("{pointer}: lists properties but allows others"));
        }
    }

    // AC: CR-03.2
    #[test]
    fn the_checker_covers_every_keyword_the_schema_uses() {
        let mut unchecked_parts = Vec::new();
        unchecked_schema_parts(strict_schema(), "", false, &mut unchecked_parts);
        assert_eq!(unchecked_parts, Vec::<String>::new());
    }

    #[test]
    fn the_guard_finds_a_keyword_the_checker_does_not_know() {
        let schema = serde_json::json!({
            "properties": {
                "name": { "type": "string", "maxLength": 10, "pattern": "^a$" }
            },
            "additionalProperties": false
        });
        let mut unchecked_parts = Vec::new();
        unchecked_schema_parts(&schema, "", false, &mut unchecked_parts);
        assert_eq!(
            unchecked_parts,
            [
                "/properties/name/maxLength: unknown keyword",
                "/properties/name/pattern: unknown pattern \"^a$\"",
            ]
        );
    }
}
