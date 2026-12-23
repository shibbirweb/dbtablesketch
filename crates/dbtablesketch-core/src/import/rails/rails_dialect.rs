//! The dialect a Rails `schema.rb` is read as (IM-10.7; `rails-dialect.ts` in the TypeScript core).
//! Rails writes the same calls for every database, so only what one adapter alone writes shows
//! which one made the file.

use super::rails_options::{name_of, value_in};
use super::rails_types::is_postgresql_type;
use super::ruby_calls::{RubyCall, RubyValue};
use crate::model::Dialect;

/// Words of MySQL's table options, which Rails keeps in `options:` (`mysql/schema_dumper.rb`).
const MYSQL_TABLE_OPTIONS: [&str; 3] = ["ENGINE=", "CHARSET=", "ROW_FORMAT="];

/// The names a call has where a type can stand.
fn type_names_of(call: &RubyCall) -> [Option<&str>; 4] {
    let takes_type = matches!(call.name.as_str(), "column" | "primary_key");
    let written_type = call.arguments.get(1).filter(|_| takes_type);
    let id = match value_in(&call.options, "id") {
        Some(RubyValue::Pairs { pairs }) => value_in(pairs, "type"),
        id => id,
    };
    [
        Some(&call.name),
        written_type.and_then(name_of),
        value_in(&call.options, "type").and_then(name_of),
        id.and_then(name_of),
    ]
}

/// Whether a column or key has a type of PostgreSQL alone, or is an array, which only it has.
fn has_postgresql_type(call: &RubyCall) -> bool {
    value_in(&call.options, "array") == Some(&RubyValue::Boolean { value: true })
        || type_names_of(call)
            .into_iter()
            .flatten()
            .any(is_postgresql_type)
}

fn has_mysql_options(call: &RubyCall) -> bool {
    let option = |key| value_in(&call.options, key).and_then(name_of);
    let written = option("options")
        .unwrap_or_default()
        .to_uppercase()
        .replace(' ', "");
    option("charset").is_some()
        || MYSQL_TABLE_OPTIONS
            .iter()
            .any(|word| written.contains(word))
}

/// The chosen dialect, or the one the calls show, or the diagram's, or PostgreSQL.
pub fn rails_dialect_of(
    calls: &[RubyCall],
    chosen: Option<Dialect>,
    diagram_dialect: Option<Dialect>,
) -> Dialect {
    if let Some(chosen) = chosen {
        return chosen;
    }
    let is_postgresql = calls.iter().any(|call| match call.name.as_str() {
        "enable_extension" | "create_enum" => true,
        "create_table" => {
            let block = call.block.as_ref();
            has_postgresql_type(call)
                || block.is_some_and(|block| block.calls.iter().any(has_postgresql_type))
        }
        _ => false,
    });
    if is_postgresql {
        return Dialect::Postgresql;
    }
    let is_mysql = calls
        .iter()
        .any(|call| call.name == "create_table" && has_mysql_options(call));
    match diagram_dialect {
        Some(Dialect::Mariadb) if is_mysql => Dialect::Mariadb,
        _ if is_mysql => Dialect::Mysql,
        Some(dialect) => dialect,
        None => Dialect::Postgresql,
    }
}
