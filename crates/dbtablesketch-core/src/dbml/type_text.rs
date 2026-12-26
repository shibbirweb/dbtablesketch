//! Reads a column's type: its name, params, array dimensions and values, from a bare type
//! (`decimal(12, 2)`, `text[]`) or from a quoted one, which holds a type as SQL writes it
//! (`"numeric(10, 2)[]"`, `"bigint unsigned"`).

use std::collections::HashMap;

use super::literals::{number_value, unescaped_text};
use super::syntax_view::{ColumnTypeSyntax, NamedSyntax};
use crate::model::{ColumnType, Dialect, TypeParameter};
use crate::type_catalog::{TypeAttribute, find_catalog_type, normalized_type_name};

/// How a text writes the quotes inside its strings.
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
enum StringEscapes {
    /// `''` and DBML's backslash escapes.
    Dbml,
    /// Only `''`: the text was in double quotes, so its backslashes are read already.
    Sql,
}

/// One text between the commas of a type's parentheses.
#[derive(Clone, Debug, PartialEq, Eq)]
struct TypeArgument {
    /// The argument as written.
    written: String,
    /// Its text when it is one string.
    string: Option<String>,
}

/// What follows a type's name.
#[derive(Clone, Debug, Default, PartialEq, Eq)]
struct TypeSuffixes {
    arguments: Vec<TypeArgument>,
    array_dims: u32,
    /// Words after the parentheses that belong to the name: `with time zone` in
    /// `timestamp(3) with time zone`.
    name_words: String,
}

/// A column's type as the text writes it, before an enum or the dialect gives it a meaning.
#[derive(Clone, Debug, PartialEq, Eq)]
pub struct WrittenType {
    /// The parts of the name between its dots; one part for a quoted type.
    pub name_parts: Vec<String>,
    /// The whole text of a quoted type that holds more than a name, which can still be the name
    /// of an enum (`"status (old)"`).
    pub quoted_text: Option<String>,
    arguments: Vec<TypeArgument>,
    /// `[]` and `[3]`, each one dimension.
    pub array_dims: u32,
    /// Those of them behind the quotes of a quoted type.
    pub array_dims_after_quotes: u32,
}

/// A type of the dialect's catalog, or a custom one, with what the column takes from it.
#[derive(Clone, Debug, PartialEq)]
pub struct ReadType {
    /// The type.
    pub column_type: ColumnType,
    /// Whether it said `unsigned`.
    pub unsigned: bool,
}

/// How a dialect reads the names of types. A text has few of them many times, so each is looked up
/// once.
pub struct TypeNames {
    dialect: Dialect,
    /// The name each written one means, and whether it said `unsigned`.
    read_names: HashMap<String, (String, bool)>,
}

impl TypeNames {
    /// The names as `dialect` reads them.
    pub fn new(dialect: Dialect) -> Self {
        Self {
            dialect,
            read_names: HashMap::new(),
        }
    }

    /// The dialect the names are read for.
    pub fn dialect(&self) -> Dialect {
        self.dialect
    }

    /// A name the catalog knows in lower case, any other as it is written, and whether it said
    /// `unsigned`.
    fn read(&mut self, written_name: String) -> (String, bool) {
        if let Some(read_name) = self.read_names.get(&written_name) {
            return read_name.clone();
        }
        let (name, unsigned) = match name_before_unsigned(&written_name, self.dialect) {
            Some(name) => (name, true),
            None => (written_name.clone(), false),
        };
        let name = if find_catalog_type(self.dialect, &name).is_some() {
            normalized_type_name(&name)
        } else {
            name
        };
        self.read_names
            .insert(written_name, (name.clone(), unsigned));
        (name, unsigned)
    }
}

/// The type a node writes; `None` when its name is empty.
pub fn written_type(syntax: &ColumnTypeSyntax) -> Option<WrittenType> {
    let name = syntax.name()?;
    let mut name_parts = name.parts();
    let bare_suffixes = read_suffixes(&syntax.text_after_name(), StringEscapes::Dbml);
    let mut arguments = bare_suffixes.arguments;
    let array_dims_after_quotes = bare_suffixes.array_dims;
    let mut array_dims = array_dims_after_quotes;
    let mut quoted_text = None;
    if name.is_quoted()
        && let Some(text) = name_parts.first().cloned()
        && let Some(suffix_start) = suffix_start(&text)
    {
        let (name_start, suffix_text) = text.split_at(suffix_start);
        let suffixes = read_suffixes(suffix_text, StringEscapes::Sql);
        let type_name = joined_words(&format!("{name_start} {}", suffixes.name_words));
        if !type_name.is_empty() {
            name_parts = vec![type_name];
            array_dims = array_dims.saturating_add(suffixes.array_dims);
            if arguments.is_empty() {
                arguments = suffixes.arguments;
            }
            quoted_text = Some(text);
        }
    }
    if name_parts.last()?.trim().is_empty() {
        return None;
    }
    Some(WrittenType {
        name_parts,
        quoted_text,
        arguments,
        array_dims,
        array_dims_after_quotes,
    })
}

impl WrittenType {
    /// Whether the type has something in parentheses, which an enum never has.
    pub fn has_arguments(&self) -> bool {
        !self.arguments.is_empty()
    }

    /// The type as the dialect of `type_names` reads it.
    pub fn read_for(mut self, type_names: &mut TypeNames) -> ReadType {
        let written_name = match self.name_parts.pop() {
            Some(name) if self.name_parts.is_empty() => name,
            last_part => {
                self.name_parts.extend(last_part);
                self.name_parts.join(".")
            }
        };
        let dialect = type_names.dialect;
        let (name, unsigned) = type_names.read(written_name);
        let has_values = name.eq_ignore_ascii_case("enum") || name.eq_ignore_ascii_case("set");
        let (params, values) = if has_values && !self.arguments.is_empty() {
            let values = self
                .arguments
                .into_iter()
                .map(|argument| argument.string.unwrap_or(argument.written))
                .collect();
            (Vec::new(), Some(values))
        } else {
            let params = self
                .arguments
                .into_iter()
                .enumerate()
                .map(
                    |(position, argument)| match number_value(&argument.written) {
                        Some(number) => TypeParameter::Number(number),
                        None => {
                            let words = find_catalog_type(dialect, &name)
                                .and_then(|known| known.params.get(position))
                                .map_or(&[][..], |param| param.words);
                            TypeParameter::Text(known_word(argument.written, words))
                        }
                    },
                )
                .collect();
            (params, None)
        };
        ReadType {
            column_type: ColumnType::Named {
                name,
                params,
                array_dims: self.array_dims,
                values,
            },
            unsigned,
        }
    }
}

/// The argument in the catalog's letter case when it is one of the parameter's `words`
/// (`nvarchar(MAX)` holds `max`, DB-15.2), else as it is written.
fn known_word(written: String, words: &[&str]) -> String {
    words
        .iter()
        .find(|word| word.eq_ignore_ascii_case(&written))
        .map_or(written, |word| (*word).to_owned())
}

/// The length of the name in quotes of its own at `position`, as `PostgreSQL`'s `"size (old)"`. It
/// starts the text or follows a dot, and has an end; any other quote is a character of the name.
fn quoted_name_length(text: &str, position: usize) -> Option<usize> {
    let (before, rest) = text.split_at_checked(position)?;
    if !(before.is_empty() || before.ends_with('.')) {
        return None;
    }
    let mut characters = rest.strip_prefix('"')?.char_indices().peekable();
    while let Some((offset, character)) = characters.next() {
        if character == '"' && characters.next_if(|(_, next)| *next == '"').is_none() {
            return Some(offset + 2);
        }
    }
    None
}

/// Where the parentheses or brackets after a type's name start; those in a quoted name are its own.
fn suffix_start(text: &str) -> Option<usize> {
    let mut position = 0;
    while let Some(character) = text.get(position..)?.chars().next() {
        if matches!(character, '(' | '[') {
            return Some(position);
        }
        position += quoted_name_length(text, position).unwrap_or(character.len_utf8());
    }
    None
}

/// The words with one space between them; a quoted name keeps its own spaces.
fn joined_words(text: &str) -> String {
    let text = text.trim();
    let mut joined = String::with_capacity(text.len());
    let mut position = 0;
    while let Some(character) = text.get(position..).and_then(|rest| rest.chars().next()) {
        let length = quoted_name_length(text, position).unwrap_or(character.len_utf8());
        if !character.is_whitespace() {
            joined.push_str(text.get(position..position + length).unwrap_or_default());
        } else if !joined.ends_with(' ') {
            joined.push(' ');
        }
        position += length;
    }
    joined
}

/// `bigint` for `BIGINT UNSIGNED`, when the dialect has unsigned types and this is one.
fn name_before_unsigned(type_name: &str, dialect: Dialect) -> Option<String> {
    if !matches!(dialect, Dialect::Mysql | Dialect::Mariadb) {
        return None;
    }
    let (name, last_word) = type_name.trim_end().rsplit_once(char::is_whitespace)?;
    let takes_unsigned = find_catalog_type(dialect, name)?
        .supports
        .contains(&TypeAttribute::Unsigned);
    (takes_unsigned && last_word.eq_ignore_ascii_case("unsigned"))
        .then(|| name.trim_end().to_owned())
}

/// Reads the parentheses, array brackets and words after a type's name.
fn read_suffixes(text: &str, string_escapes: StringEscapes) -> TypeSuffixes {
    let mut suffixes = TypeSuffixes::default();
    let mut rest = text;
    while let Some(first) = rest.chars().next() {
        match first {
            '(' => {
                let (arguments, after_arguments) = read_arguments(rest, string_escapes);
                if suffixes.arguments.is_empty() {
                    suffixes.arguments = arguments;
                }
                rest = after_arguments;
            }
            '[' => {
                suffixes.array_dims = suffixes.array_dims.saturating_add(1);
                rest = rest.split_once(']').map_or("", |(_, after)| after);
            }
            _ => {
                let words_length = rest.find(['(', '[']).unwrap_or(rest.len());
                let (words, after_words) = rest.split_at(words_length);
                suffixes.name_words.push(' ');
                suffixes.name_words.push_str(words);
                rest = after_words;
            }
        }
    }
    suffixes
}

/// Reads from the `(` at the start of `text` through its `)`, or to the end without one, and
/// gives the arguments between the commas and the text after them.
fn read_arguments(text: &str, string_escapes: StringEscapes) -> (Vec<TypeArgument>, &str) {
    let mut arguments = Vec::new();
    let mut open_count = 0_usize;
    let mut argument_start = 1;
    let mut position = 0;
    let mut end = text.len();
    while let Some(character) = text.get(position..).and_then(|rest| rest.chars().next()) {
        match character {
            '\'' | '"' => {
                let string_text = text.get(position..).unwrap_or_default();
                position += string_length(string_text, character, string_escapes);
                continue;
            }
            '(' => open_count += 1,
            ')' => {
                open_count = open_count.saturating_sub(1);
                if open_count == 0 {
                    end = position;
                    break;
                }
            }
            ',' if open_count == 1 => {
                let written = text.get(argument_start..position).unwrap_or_default();
                arguments.push(written);
                argument_start = position + 1;
            }
            _ => {}
        }
        position += character.len_utf8();
    }
    arguments.push(text.get(argument_start..end).unwrap_or_default());
    let arguments = arguments
        .into_iter()
        .map(str::trim)
        .filter(|written| !written.is_empty())
        .map(|written| TypeArgument {
            written: written.to_owned(),
            string: argument_string(written, string_escapes),
        })
        .collect();
    (arguments, text.get(end + 1..).unwrap_or_default())
}

/// The length of the string at the start of `text`, with both quotes; all of it without an end.
fn string_length(text: &str, quote: char, string_escapes: StringEscapes) -> usize {
    let mut characters = text.char_indices().skip(1).peekable();
    while let Some((position, character)) = characters.next() {
        if character == '\\' && string_escapes == StringEscapes::Dbml {
            characters.next();
        } else if character == quote && characters.next_if(|(_, next)| *next == quote).is_none() {
            return position + quote.len_utf8();
        }
    }
    text.len()
}

/// The text of an argument that is one string, with `''` read as one quote.
fn argument_string(written: &str, string_escapes: StringEscapes) -> Option<String> {
    let quote = written
        .chars()
        .next()
        .filter(|first| matches!(first, '\'' | '"'))?;
    if string_length(written, quote, string_escapes) != written.len() {
        return None;
    }
    let inside = written.strip_prefix(quote)?.strip_suffix(quote)?;
    let mut text = String::with_capacity(inside.len());
    let mut characters = inside.chars().peekable();
    while let Some(character) = characters.next() {
        text.push(character);
        if character == '\\' && string_escapes == StringEscapes::Dbml {
            text.extend(characters.next());
        } else if character == quote {
            characters.next_if_eq(&quote);
        }
    }
    Some(match string_escapes {
        StringEscapes::Dbml => unescaped_text(&text),
        StringEscapes::Sql => text,
    })
}
