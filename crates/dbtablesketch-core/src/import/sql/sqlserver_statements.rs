//! The statements only SQL Server has (DB-15.4; `sqlserver-statements.ts` in the TypeScript core):
//! types of the script's own, comments as extended properties, and the words that steer a script
//! (`IF`, `BEGIN`, `PRINT`).

use super::SqlFlavor;
use super::schema_builder::{ScriptType, SqlSchemaBuilder, find_column_position};
use super::sqlserver_columns::{read_sqlserver_column_type, written_type_text};
use super::statement_kinds::StatementKind;
use super::token_reader::{
    QualifiedName, TokenKind, TokenReader, is_symbol_token, is_word_token, kind_of,
    split_at_commas, value_of,
};

/// `CREATE TYPE name FROM type [NOT NULL]`: its columns get the type behind it.
pub struct CreateScriptType;

impl StatementKind for CreateScriptType {
    fn matches(&self, reader: &TokenReader<'_, '_>) -> bool {
        reader.flavor == SqlFlavor::SqlServer
            && reader.is_word(&["CREATE", "TYPE"])
            && reader
                .tokens
                .iter()
                .any(|token| is_word_token(&token.token, "FROM"))
    }

    fn read(&self, reader: &mut TokenReader<'_, '_>, builder: &mut SqlSchemaBuilder, line: u64) {
        reader.accept_words(&["CREATE", "TYPE"]);
        let name = reader.read_qualified_name();
        let read = if reader.accept_words(&["FROM"]) {
            let type_name = name.as_ref().map_or("", |name| &name.name);
            read_sqlserver_column_type(reader, builder, type_name)
        } else {
            None
        };
        let (Some(name), Some(read)) = (name, read) else {
            builder.skip(line, reader.statement_summary());
            return;
        };
        let column_type = read.written.column_type;
        builder.warn(
            line,
            format!(
                "Type {} is not kept; its columns are imported as {}",
                name.name,
                written_type_text(&column_type)
            ),
        );
        let nullable = !reader.is_word(&["NOT", "NULL"]);
        builder.add_script_type(
            &name,
            ScriptType {
                column_type,
                nullable,
            },
        );
    }
}

/// The parameters of `sp_addextendedproperty`, in the order they have without their names.
const EXTENDED_PROPERTY_PARAMETERS: [&str; 8] = [
    "@name",
    "@value",
    "@level0type",
    "@level0name",
    "@level1type",
    "@level1name",
    "@level2type",
    "@level2name",
];

/// The values of [`EXTENDED_PROPERTY_PARAMETERS`], each without its quotes; `NULL` is `None`.
type ExtendedPropertyValues = [Option<String>; EXTENDED_PROPERTY_PARAMETERS.len()];

/// The name of the procedure a statement runs; the reader moves to its parameters.
fn read_procedure_name(reader: &mut TokenReader<'_, '_>) -> Option<String> {
    if !reader.accept_words(&["EXEC"]) {
        reader.accept_words(&["EXECUTE"]);
    }
    reader.read_name_parts().pop()
}

/// The parameters' values. `None` when one is a variable, whose value the script works out.
fn read_extended_property(reader: &mut TokenReader<'_, '_>) -> Option<ExtendedPropertyValues> {
    let mut values = ExtendedPropertyValues::default();
    for (written_position, part) in split_at_commas(reader.rest()).into_iter().enumerate() {
        let is_named = part
            .get(1)
            .is_some_and(|token| is_symbol_token(&token.token, "="));
        let position = if is_named {
            let name = value_of(&part[0].token);
            EXTENDED_PROPERTY_PARAMETERS
                .iter()
                .position(|parameter| name.eq_ignore_ascii_case(parameter))
        } else {
            Some(written_position)
        };
        let token = &part.get(if is_named { 2 } else { 0 })?.token;
        let is_word = kind_of(token) == TokenKind::Word;
        let value = value_of(token);
        if is_word && value.starts_with('@') {
            return None;
        }
        let Some(slot) = position.and_then(|position| values.get_mut(position)) else {
            if is_named {
                // Not a parameter it has: nothing to keep.
                continue;
            }
            return None;
        };
        if !is_word || !value.eq_ignore_ascii_case("NULL") {
            *slot = Some(value.into_owned());
        }
    }
    Some(values)
}

/// `sp_addextendedproperty` with `MS_Description`: the comment of a schema, a table or a column.
pub struct ExtendedProperty;

impl StatementKind for ExtendedProperty {
    fn matches(&self, reader: &TokenReader<'_, '_>) -> bool {
        reader.flavor == SqlFlavor::SqlServer
            && read_procedure_name(&mut reader.clone())
                .is_some_and(|name| name.eq_ignore_ascii_case("sp_addextendedproperty"))
    }

    fn read(&self, reader: &mut TokenReader<'_, '_>, builder: &mut SqlSchemaBuilder, line: u64) {
        read_procedure_name(reader);
        match read_extended_property(reader) {
            Some(values) => set_description(values, builder, line),
            None => builder.skip(line, reader.statement_summary()),
        }
    }
}

/// Sets the comment; other properties, and the comments of objects a diagram does not have (a view,
/// a key), are passed over.
fn set_description(values: ExtendedPropertyValues, builder: &mut SqlSchemaBuilder, line: u64) {
    let [
        property_name,
        comment,
        schema_type,
        schema_name,
        table_type,
        table_name,
        column_type,
        column_name,
    ] = values;
    let is_type = |written: &Option<String>, name: &str| {
        written
            .as_deref()
            .is_some_and(|written| written.eq_ignore_ascii_case(name))
    };
    // Older scripts name the schema as its user.
    if !is_type(&property_name, "MS_Description")
        || !(is_type(&schema_type, "SCHEMA") || is_type(&schema_type, "USER"))
    {
        return;
    }
    let comment = comment.unwrap_or_default();
    let schema_name = schema_name.unwrap_or_default();
    if table_type.is_none() {
        builder.set_schema_comment(&schema_name, comment);
        return;
    }
    let is_column = is_type(&column_type, "COLUMN");
    if !is_type(&table_type, "TABLE") || (column_type.is_some() && !is_column) {
        return;
    }
    let name = QualifiedName {
        schema: Some(schema_name),
        name: table_name.unwrap_or_default(),
    };
    let Some(table_position) = builder.require_table(&name, line, "sp_addextendedproperty") else {
        return;
    };
    let table = &mut builder.table_mut(table_position).table;
    if !is_column {
        table.comment = comment;
        return;
    }
    let column_name = column_name.unwrap_or_default();
    match find_column_position(table, &column_name) {
        Some(position) => table.columns[position].comment = comment,
        None => builder.warn(
            line,
            format!(
                "sp_addextendedproperty names column {}.{column_name}, which does not exist",
                name.name
            ),
        ),
    }
}

/// Words that steer a script or print from it, and permissions: nothing to import or to list.
pub struct ScriptControl;

impl StatementKind for ScriptControl {
    fn matches(&self, reader: &TokenReader<'_, '_>) -> bool {
        reader.flavor == SqlFlavor::SqlServer
            && (reader.is_any_word(&[
                "IF",
                "ELSE",
                "END",
                "PRINT",
                "DECLARE",
                "DENY",
                "RAISERROR",
                "THROW",
                "RETURN",
                "WHILE",
                "WAITFOR",
                "CHECKPOINT",
                "DBCC",
            ]) || reader.is_word(&["ALTER", "AUTHORIZATION"]))
    }

    fn read(&self, _reader: &mut TokenReader<'_, '_>, _builder: &mut SqlSchemaBuilder, _line: u64) {
    }
}
