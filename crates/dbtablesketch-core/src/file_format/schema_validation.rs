//! Checks a parsed document against the file format's JSON Schema
//! (`packages/file-format/schema/dbtablesketch.schema.json`), as `packages/file-format/src/schema.ts`
//! does: a strict check for the current version, and a lenient one for files from a newer
//! version, which allows unknown fields and any `format_version`.
//!
//! The schema is compiled into the crate (`include_str!`, no file is read at run time) and
//! interpreted here for the keywords it uses (`SUPPORTED_KEYWORDS` in the tests). A test fails when
//! the schema starts using a keyword, pattern or format this file does not check, so a schema
//! change cannot slip past the Rust reader. No JSON Schema crate and no regular expression
//! engine are needed.

use std::collections::BTreeSet;
use std::sync::OnceLock;

use serde_json::{Map, Value};

use super::string_formats::{has_format, matches_pattern};

/// The schema text, as published.
const SCHEMA_TEXT: &str =
    include_str!("../../../../packages/file-format/schema/dbtablesketch.schema.json");

/// The most problems one check reports; a broken file can have thousands.
const PROBLEM_LIMIT: usize = 20;

fn strict_schema() -> &'static Value {
    static STRICT_SCHEMA: OnceLock<Value> = OnceLock::new();
    STRICT_SCHEMA.get_or_init(|| {
        serde_json::from_str(SCHEMA_TEXT).expect("the published schema is valid JSON")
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
    let checker = SchemaChecker { root_schema };
    let mut problems = Vec::new();
    checker.check(document, root_schema, "", &mut problems);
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
    let checker = SchemaChecker {
        root_schema: schema,
    };
    checker.keep_known_parts(document, schema)
}

struct SchemaChecker<'schema> {
    root_schema: &'schema Value,
}

/// `path` with one more JSON pointer step, escaped as RFC 6901 says.
fn child_path(path: &str, key: &str) -> String {
    format!("{path}/{}", key.replace('~', "~0").replace('/', "~1"))
}

fn problem(path: &str, message: impl AsRef<str>) -> String {
    let path = if path.is_empty() { "/" } else { path };
    format!("{path}: {}", message.as_ref())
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

impl SchemaChecker<'_> {
    fn resolve_reference(&self, reference: &str) -> &Value {
        reference
            .strip_prefix('#')
            .and_then(|pointer| self.root_schema.pointer(pointer))
            .unwrap_or(&Value::Bool(false))
    }

    fn is_valid(&self, value: &Value, schema: &Value) -> bool {
        let mut problems = Vec::new();
        self.check(value, schema, "", &mut problems);
        problems.is_empty()
    }

    /// Adds one line per problem with `value` (at `path`) against `schema` to `problems`.
    fn check(&self, value: &Value, schema: &Value, path: &str, problems: &mut Vec<String>) {
        let rules = match schema {
            Value::Bool(true) => return,
            Value::Object(rules) => rules,
            _ => {
                problems.push(problem(path, "boolean schema is false"));
                return;
            }
        };
        if let Some(reference) = rules.get("$ref").and_then(Value::as_str) {
            self.check(value, self.resolve_reference(reference), path, problems);
        }
        if let Some(expected_type) = rules.get("type") {
            let type_names: Vec<&str> = match expected_type {
                Value::String(type_name) => vec![type_name.as_str()],
                Value::Array(type_names) => type_names.iter().filter_map(Value::as_str).collect(),
                _ => Vec::new(),
            };
            if !type_names
                .iter()
                .any(|type_name| has_type(value, type_name))
            {
                problems.push(problem(path, format!("must be {}", type_names.join(","))));
                return;
            }
        }
        if let Some(constant) = rules.get("const")
            && !json_values_equal(value, constant)
        {
            problems.push(problem(path, "must be equal to constant"));
        }
        if let Some(allowed) = rules.get("enum").and_then(Value::as_array)
            && !allowed
                .iter()
                .any(|allowed| json_values_equal(value, allowed))
        {
            problems.push(problem(path, "must be equal to one of the allowed values"));
        }
        match value {
            Value::String(text) => check_string(text, rules, path, problems),
            Value::Number(_) => check_number(value, rules, path, problems),
            Value::Array(items) => self.check_array(items, rules, path, problems),
            Value::Object(fields) => self.check_object(fields, rules, path, problems),
            Value::Bool(_) | Value::Null => {}
        }
        if let Some(dependent_schemas) = rules.get("dependentSchemas").and_then(Value::as_object)
            && let Value::Object(fields) = value
        {
            for (key, dependent_schema) in dependent_schemas {
                if fields.contains_key(key) {
                    self.check(value, dependent_schema, path, problems);
                }
            }
        }
        if let Some(choices) = rules.get("anyOf").and_then(Value::as_array) {
            self.check_choices(value, choices, path, problems, ChoiceRule::AnyOf);
        }
        if let Some(choices) = rules.get("oneOf").and_then(Value::as_array) {
            self.check_choices(value, choices, path, problems, ChoiceRule::OneOf);
        }
    }

    fn check_choices(
        &self,
        value: &Value,
        choices: &[Value],
        path: &str,
        problems: &mut Vec<String>,
        rule: ChoiceRule,
    ) {
        let mut choice_problems = Vec::new();
        let mut matching_choice_count = 0;
        for choice in choices {
            let problem_count_before = choice_problems.len();
            self.check(value, choice, path, &mut choice_problems);
            if choice_problems.len() == problem_count_before {
                matching_choice_count += 1;
            }
        }
        match (rule, matching_choice_count) {
            (ChoiceRule::AnyOf, 0) => {
                problems.extend(choice_problems);
                problems.push(problem(path, "must match a schema in anyOf"));
            }
            (ChoiceRule::OneOf, 0) => {
                problems.extend(choice_problems);
                problems.push(problem(path, "must match exactly one schema in oneOf"));
            }
            (ChoiceRule::OneOf, 2..) => {
                problems.push(problem(path, "must match exactly one schema in oneOf"));
            }
            _ => {}
        }
    }

    fn check_array(
        &self,
        items: &[Value],
        rules: &Map<String, Value>,
        path: &str,
        problems: &mut Vec<String>,
    ) {
        if let Some(minimum_count) = rules.get("minItems").and_then(Value::as_u64)
            && (items.len() as u64) < minimum_count
        {
            problems.push(problem(
                path,
                format!("must NOT have fewer than {minimum_count} items"),
            ));
        }
        if let Some(item_schema) = rules.get("items") {
            for (index, item) in items.iter().enumerate() {
                self.check(
                    item,
                    item_schema,
                    &child_path(path, &index.to_string()),
                    problems,
                );
            }
        }
    }

    fn check_object(
        &self,
        fields: &Map<String, Value>,
        rules: &Map<String, Value>,
        path: &str,
        problems: &mut Vec<String>,
    ) {
        if let Some(minimum_count) = rules.get("minProperties").and_then(Value::as_u64)
            && (fields.len() as u64) < minimum_count
        {
            problems.push(problem(
                path,
                format!("must NOT have fewer than {minimum_count} properties"),
            ));
        }
        for required_key in rules
            .get("required")
            .and_then(Value::as_array)
            .into_iter()
            .flatten()
            .filter_map(Value::as_str)
        {
            if !fields.contains_key(required_key) {
                problems.push(problem(
                    path,
                    format!("must have required property '{required_key}'"),
                ));
            }
        }
        let known_fields = rules.get("properties").and_then(Value::as_object);
        let additional_field_schema = rules.get("additionalProperties");
        let key_schema = rules.get("propertyNames");
        for (key, field_value) in fields {
            if let Some(key_schema) = key_schema
                && !self.is_valid(&Value::String(key.clone()), key_schema)
            {
                problems.push(problem(path, format!("property name '{key}' is invalid")));
            }
            let field_path = child_path(path, key);
            if let Some(field_schema) = known_fields.and_then(|known_fields| known_fields.get(key))
            {
                self.check(field_value, field_schema, &field_path, problems);
            } else if additional_field_schema == Some(&Value::Bool(false)) {
                problems.push(problem(
                    path,
                    format!("must NOT have additional properties ({key})"),
                ));
            } else if let Some(additional_field_schema) = additional_field_schema {
                self.check(field_value, additional_field_schema, &field_path, problems);
            }
        }
    }

    /// `value` without the fields `schema` does not list (see [`known_parts`]).
    fn keep_known_parts(&self, value: &Value, schema: &Value) -> Value {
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

fn check_string(text: &str, rules: &Map<String, Value>, path: &str, problems: &mut Vec<String>) {
    if let Some(minimum_length) = rules.get("minLength").and_then(Value::as_u64)
        && (text.chars().count() as u64) < minimum_length
    {
        problems.push(problem(
            path,
            format!("must NOT have fewer than {minimum_length} characters"),
        ));
    }
    if let Some(pattern) = rules.get("pattern").and_then(Value::as_str)
        && matches_pattern(pattern, text) != Some(true)
    {
        problems.push(problem(path, format!("must match pattern \"{pattern}\"")));
    }
    if let Some(format) = rules.get("format").and_then(Value::as_str)
        && has_format(format, text) != Some(true)
    {
        problems.push(problem(path, format!("must match format \"{format}\"")));
    }
}

fn check_number(value: &Value, rules: &Map<String, Value>, path: &str, problems: &mut Vec<String>) {
    let Some(number) = value.as_f64() else {
        return;
    };
    if let Some(minimum) = rules.get("minimum").and_then(Value::as_f64)
        && number < minimum
    {
        problems.push(problem(path, format!("must be >= {}", rules["minimum"])));
    }
    if let Some(exclusive_minimum) = rules.get("exclusiveMinimum").and_then(Value::as_f64)
        && number <= exclusive_minimum
    {
        problems.push(problem(
            path,
            format!("must be > {}", rules["exclusiveMinimum"]),
        ));
    }
}

#[cfg(test)]
mod tests {
    use serde_json::Value;

    use super::super::string_formats::{DATE_TIME_FORMAT, HEX_COLOR_PATTERN};
    use super::{child_path, strict_schema};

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
