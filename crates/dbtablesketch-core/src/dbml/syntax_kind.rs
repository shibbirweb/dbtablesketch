//! The kinds of tokens and nodes in the DBML syntax tree. The tokens carry the lexer's rules
//! (`logos`); `lexer.rs` says where they come from.

use logos::Logos;

use super::lexer::{
    UnterminatedText, read_block_comment, read_expression, read_line_comment,
    read_multi_line_string, read_quoted_identifier, read_single_quoted_string,
};

/// What a token or a node of the syntax tree is: the tokens first, then the nodes. A new kind
/// goes into `ALL_KINDS` too, at the same place.
#[derive(Logos, Clone, Copy, Debug, PartialEq, Eq, PartialOrd, Ord, Hash)]
#[logos(error = UnterminatedText)]
#[repr(u16)]
pub enum SyntaxKind {
    /// Spaces, tabs and carriage returns.
    #[regex(r"[ \t\r]+")]
    Whitespace,
    /// One `\n`: comments and recovery go by line, so each line end is its own token.
    #[token("\n")]
    Newline,
    /// `// ...` up to the line's end.
    #[token("//", read_line_comment)]
    LineComment,
    /// `/* ... */`, which does not nest.
    #[token("/*", read_block_comment)]
    BlockComment,
    /// A bare name or a keyword: DBML keywords are valid names too, so the grammar tells them
    /// apart. It may start with digits when it has a letter or `_` (`2fa`).
    #[regex(r"[0-9]*[\p{L}\p{M}_][\p{L}\p{M}_0-9]*")]
    Identifier,
    /// `"..."` on one line.
    #[token("\"", read_quoted_identifier)]
    QuotedIdentifier,
    /// `'...'` on one line.
    #[token("'", read_single_quoted_string)]
    SingleQuotedString,
    /// `'''...'''`, over any number of lines.
    #[token("'''", read_multi_line_string)]
    MultiLineString,
    /// `` `...` ``, over any number of lines.
    #[token("`", read_expression)]
    Expression,
    /// Digits with an optional fraction and exponent; a sign before it is a token of its own.
    /// It wins over `Identifier` where both match (`1e5`).
    #[regex(r"[0-9]+(\.[0-9]+)?([eE][+-]?[0-9]+)?", priority = 100)]
    Number,
    /// `#` and hex digits, however many.
    #[regex(r"#[0-9A-Fa-f]+")]
    HexColor,
    /// `{`
    #[token("{")]
    LeftBrace,
    /// `}`
    #[token("}")]
    RightBrace,
    /// `[`
    #[token("[")]
    LeftBracket,
    /// `]`
    #[token("]")]
    RightBracket,
    /// `(`
    #[token("(")]
    LeftParenthesis,
    /// `)`
    #[token(")")]
    RightParenthesis,
    /// `,`
    #[token(",")]
    Comma,
    /// `:`
    #[token(":")]
    Colon,
    /// `.`
    #[token(".")]
    Dot,
    /// `<`
    #[token("<")]
    LessThan,
    /// `>`
    #[token(">")]
    GreaterThan,
    /// `<>`
    #[token("<>")]
    ManyToMany,
    /// `-`
    #[token("-")]
    Minus,
    /// `+`
    #[token("+")]
    Plus,
    /// `?`
    #[token("?")]
    QuestionMark,
    /// `~`, which puts a table partial into a table.
    #[token("~")]
    Tilde,
    /// `@`
    #[token("@")]
    At,
    /// A string, quoted name, expression or block comment without its end.
    Unterminated,
    /// One character that DBML does not use, kept so that nothing is lost.
    #[regex(r"(?s).", priority = 0)]
    Unknown,
    /// The whole text.
    Root,
    /// `Project shop { ... }`
    Project,
    /// `Table users { ... }`
    Table,
    /// `Enum order_status { ... }`
    Enum,
    /// `Ref: ...` or `Ref { ... }`
    Relationship,
    /// `TableGroup billing { ... }`
    TableGroup,
    /// `Note reminder { ... }` at the top of the text.
    StickyNote,
    /// `Records users(id) { ... }`, or `records (id) { ... }` in a table.
    Records,
    /// A construct the app does not read yet (`TablePartial`, `DiagramView`, `Dep`, `use` and the
    /// like, and a front matter), kept as its tokens.
    LaterBlock,
    /// The braces of a block and all between them.
    Body,
    /// `as U` after a table's name.
    Alias,
    /// A column's line: its name, type and settings.
    Column,
    /// A column's type with its arguments and array suffixes.
    ColumnType,
    /// `(12, 2)` after a type's name.
    TypeArguments,
    /// `[]` or `[3]` after a type.
    ArraySuffix,
    /// `indexes { ... }`
    IndexesBlock,
    /// An index's line: one part or a list of them, and settings.
    Index,
    /// A column or an expression of an index, with its own settings when it is in a list.
    IndexPart,
    /// `checks { ... }`
    ChecksBlock,
    /// A check's line: an expression and settings.
    Check,
    /// An enum value's line: its name and settings.
    EnumValue,
    /// A table's name in a table group.
    GroupMember,
    /// `Note: '...'` or `Note { '...' }` in a block.
    Note,
    /// Any other `name: value` line of a block (`database_type: 'PostgreSQL'`).
    Property,
    /// `~name` in a table.
    PartialInjection,
    /// `(id, name)` in the header of records.
    RecordColumns,
    /// One line of values in records.
    RecordRow,
    /// Two endpoints, the operator between them and settings.
    RelationshipLine,
    /// One side of a relationship: `users.id` or `users.(id, name)`.
    Endpoint,
    /// `<`, `>`, `-` or `<>` with an optional `?` on each side.
    RelationshipOperator,
    /// A name, dotted or not; its parts are its name tokens.
    Name,
    /// `[...]` with settings between commas.
    Settings,
    /// One setting: a name of one or more words, often with a value after a colon.
    Setting,
    /// The words before a setting's colon.
    SettingName,
    /// What a setting, property, note or record row gives.
    Value,
    /// Text the grammar cannot read.
    Error,
}

/// Every kind at the position of its own number.
pub(super) const ALL_KINDS: &[SyntaxKind] = &[
    SyntaxKind::Whitespace,
    SyntaxKind::Newline,
    SyntaxKind::LineComment,
    SyntaxKind::BlockComment,
    SyntaxKind::Identifier,
    SyntaxKind::QuotedIdentifier,
    SyntaxKind::SingleQuotedString,
    SyntaxKind::MultiLineString,
    SyntaxKind::Expression,
    SyntaxKind::Number,
    SyntaxKind::HexColor,
    SyntaxKind::LeftBrace,
    SyntaxKind::RightBrace,
    SyntaxKind::LeftBracket,
    SyntaxKind::RightBracket,
    SyntaxKind::LeftParenthesis,
    SyntaxKind::RightParenthesis,
    SyntaxKind::Comma,
    SyntaxKind::Colon,
    SyntaxKind::Dot,
    SyntaxKind::LessThan,
    SyntaxKind::GreaterThan,
    SyntaxKind::ManyToMany,
    SyntaxKind::Minus,
    SyntaxKind::Plus,
    SyntaxKind::QuestionMark,
    SyntaxKind::Tilde,
    SyntaxKind::At,
    SyntaxKind::Unterminated,
    SyntaxKind::Unknown,
    SyntaxKind::Root,
    SyntaxKind::Project,
    SyntaxKind::Table,
    SyntaxKind::Enum,
    SyntaxKind::Relationship,
    SyntaxKind::TableGroup,
    SyntaxKind::StickyNote,
    SyntaxKind::Records,
    SyntaxKind::LaterBlock,
    SyntaxKind::Body,
    SyntaxKind::Alias,
    SyntaxKind::Column,
    SyntaxKind::ColumnType,
    SyntaxKind::TypeArguments,
    SyntaxKind::ArraySuffix,
    SyntaxKind::IndexesBlock,
    SyntaxKind::Index,
    SyntaxKind::IndexPart,
    SyntaxKind::ChecksBlock,
    SyntaxKind::Check,
    SyntaxKind::EnumValue,
    SyntaxKind::GroupMember,
    SyntaxKind::Note,
    SyntaxKind::Property,
    SyntaxKind::PartialInjection,
    SyntaxKind::RecordColumns,
    SyntaxKind::RecordRow,
    SyntaxKind::RelationshipLine,
    SyntaxKind::Endpoint,
    SyntaxKind::RelationshipOperator,
    SyntaxKind::Name,
    SyntaxKind::Settings,
    SyntaxKind::Setting,
    SyntaxKind::SettingName,
    SyntaxKind::Value,
    SyntaxKind::Error,
];

impl SyntaxKind {
    /// The kind with this number, or `Unknown` when there is none.
    pub fn from_raw(raw: u16) -> SyntaxKind {
        ALL_KINDS
            .get(usize::from(raw))
            .copied()
            .unwrap_or(SyntaxKind::Unknown)
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn every_kind_is_at_the_position_of_its_number() {
        for (position, kind) in ALL_KINDS.iter().enumerate() {
            assert_eq!(*kind as usize, position, "{kind:?}");
            assert_eq!(SyntaxKind::from_raw(*kind as u16), *kind);
        }
        assert_eq!(ALL_KINDS.last(), Some(&SyntaxKind::Error));
    }

    #[test]
    fn a_number_without_a_kind_is_unknown() {
        assert_eq!(
            SyntaxKind::from_raw(SyntaxKind::Error as u16 + 1),
            SyntaxKind::Unknown
        );
        assert_eq!(SyntaxKind::from_raw(u16::MAX), SyntaxKind::Unknown);
    }
}
