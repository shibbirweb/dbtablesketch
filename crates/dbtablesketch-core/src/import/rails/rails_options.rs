//! The options of a call in a Rails `schema.rb` (`null: false, limit: 50`), read by name
//! (`rails-options.ts` in the TypeScript core). What nobody asked for, and what has a value that
//! cannot be read, is left out with a line in the import log (IM-10.3).

use super::ruby_calls::{RubyPair, RubyValue};
use crate::import::sql::column_definition::javascript_number;
use crate::import::sql::schema_builder::SqlSchemaBuilder;

/// The text of a name, written as a text or a symbol.
pub fn name_of(value: &RubyValue) -> Option<&str> {
    match value {
        RubyValue::Text { value } | RubyValue::Symbol { value } => Some(value),
        _ => None,
    }
}

/// One name or a list of them; `None` for anything else, and for an empty list.
pub fn names_of(value: &RubyValue) -> Option<Vec<String>> {
    match value {
        RubyValue::List { values } if values.is_empty() => None,
        RubyValue::List { values } => values
            .iter()
            .map(|listed| name_of(listed).map(str::to_string))
            .collect(),
        _ => name_of(value).map(|name| vec![name.to_string()]),
    }
}

/// The last value of the key, as Ruby has it when a key is written twice.
pub fn value_in<'pairs>(pairs: &'pairs [RubyPair], key: &str) -> Option<&'pairs RubyValue> {
    pairs
        .iter()
        .rev()
        .find(|pair| pair.key == key)
        .map(|pair| &pair.value)
}

/// The options of one call; each read marks its key as asked for.
#[derive(Debug)]
pub struct RailsOptions<'pairs> {
    pairs: &'pairs [RubyPair],
    /// What the options are of, such as `Column users.email`.
    owner: String,
    line: u64,
    asked_for: Vec<&'static str>,
}

impl<'pairs> RailsOptions<'pairs> {
    pub fn new(pairs: &'pairs [RubyPair], owner: String, line: u64) -> Self {
        Self {
            pairs,
            owner,
            line,
            asked_for: Vec::new(),
        }
    }

    pub fn has(&self, key: &str) -> bool {
        value_in(self.pairs, key).is_some()
    }

    /// The value as written, `nil` included.
    pub fn value_of(&mut self, key: &'static str) -> Option<&'pairs RubyValue> {
        self.asked_for.push(key);
        value_in(self.pairs, key)
    }

    /// Reads a value with `read`; `None` for none, for `nil` and, with a line in the log, for
    /// others.
    fn read<Read>(
        &mut self,
        key: &'static str,
        builder: &mut SqlSchemaBuilder,
        read: impl FnOnce(&'pairs RubyValue) -> Option<Read>,
    ) -> Option<Read> {
        let value = self.value_of(key)?;
        if *value == RubyValue::Nil {
            return None;
        }
        let found = read(value);
        if found.is_none() {
            self.warn_not_understood(key, builder);
        }
        found
    }

    /// A whole number from 0.
    pub fn number_of(&mut self, key: &'static str, builder: &mut SqlSchemaBuilder) -> Option<f64> {
        self.read(key, builder, |value| match value {
            RubyValue::Number { value } => {
                let digits = value.replace('_', "");
                let is_whole =
                    !digits.is_empty() && digits.bytes().all(|byte| byte.is_ascii_digit());
                is_whole.then(|| javascript_number(&digits))
            }
            _ => None,
        })
    }

    pub fn boolean_of(
        &mut self,
        key: &'static str,
        builder: &mut SqlSchemaBuilder,
    ) -> Option<bool> {
        self.read(key, builder, |value| match value {
            RubyValue::Boolean { value } => Some(*value),
            _ => None,
        })
    }

    pub fn name_of(
        &mut self,
        key: &'static str,
        builder: &mut SqlSchemaBuilder,
    ) -> Option<&'pairs str> {
        self.read(key, builder, name_of)
    }

    pub fn names_of(
        &mut self,
        key: &'static str,
        builder: &mut SqlSchemaBuilder,
    ) -> Option<Vec<String>> {
        self.read(key, builder, names_of)
    }

    /// An option that is off, on, or on with options of its own (`index: { unique: true }`).
    pub fn switch_of(
        &mut self,
        key: &'static str,
        builder: &mut SqlSchemaBuilder,
    ) -> Option<&'pairs [RubyPair]> {
        self.read(key, builder, |value| match value {
            RubyValue::Pairs { pairs } => Some(Some(pairs.as_slice())),
            RubyValue::Boolean { value } => Some(value.then_some(&[][..])),
            _ => None,
        })
        .flatten()
    }

    pub fn warn(&self, message: &str, builder: &mut SqlSchemaBuilder) {
        builder.warn(self.line, format!("{}: {message}", self.owner));
    }

    /// Lists the options a diagram has no place for and that change what the owner does.
    pub fn warn_about_not_kept(&mut self, keys: &[&'static str], builder: &mut SqlSchemaBuilder) {
        for key in keys {
            let value = self.value_of(key);
            let is_off = matches!(
                value,
                None | Some(RubyValue::Nil | RubyValue::Boolean { value: false })
            );
            if !is_off {
                self.warn(&format!("{key} is not kept"), builder);
            }
        }
    }

    pub fn warn_not_understood(&self, key: &str, builder: &mut SqlSchemaBuilder) {
        self.warn(
            &format!("the option {key} was not understood and is left out"),
            builder,
        );
    }

    /// Lists the options nobody asked for; `without_place` are Rails' own that a diagram has no
    /// place for.
    pub fn warn_about_rest(&self, without_place: &[&str], builder: &mut SqlSchemaBuilder) {
        for (position, pair) in self.pairs.iter().enumerate() {
            let key = pair.key.as_str();
            let is_listed = self.pairs[..position]
                .iter()
                .any(|earlier| earlier.key == key);
            if !is_listed && !self.asked_for.contains(&key) && !without_place.contains(&key) {
                self.warn_not_understood(key, builder);
            }
        }
    }
}
