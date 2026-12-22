//! A typed view of the syntax tree: one small struct per kind of node, with what it holds by
//! name. In broken code any part can be missing, so every accessor gives an `Option` or a list.

use rowan::TextRange;

use super::literals::{expression_value, name_value, number_value, string_value};
use super::syntax_kind::SyntaxKind;
use super::syntax_tree::{SyntaxNode, SyntaxToken};

/// A name's text without its quotes, and where it stands.
#[derive(Clone, Debug, PartialEq, Eq)]
pub struct WrittenName {
    /// The name.
    pub text: String,
    /// Its place, with the quotes.
    pub range: TextRange,
}

/// The names joined with dots, as in the text but without quotes.
pub fn dotted_text(parts: &[WrittenName]) -> String {
    let texts: Vec<&str> = parts.iter().map(|part| part.text.as_str()).collect();
    texts.join(".")
}

/// The place of all of `parts`; `None` when there are none.
pub fn range_of_names(parts: &[WrittenName]) -> Option<TextRange> {
    Some(parts.first()?.range.cover(parts.last()?.range))
}

/// A node of one kind.
pub trait SyntaxView: Sized {
    /// The view of `node` when it is of this kind.
    fn cast(node: SyntaxNode) -> Option<Self>;

    /// The node itself.
    fn syntax(&self) -> &SyntaxNode;

    /// Where the node stands, without the comments and spaces around it.
    fn range(&self) -> TextRange {
        visible_range(self.syntax())
    }
}

/// A node with a name of its own.
pub trait NamedSyntax: SyntaxView {
    /// The first name directly in the node.
    fn name(&self) -> Option<NameSyntax> {
        child(self.syntax())
    }

    /// The keyword of a block and its name, when it has one.
    fn header_range(&self) -> TextRange {
        let keyword = visible_tokens(self.syntax()).next();
        let keyword_range = keyword.map_or_else(|| self.range(), |token| token.text_range());
        self.name()
            .map_or(keyword_range, |name| keyword_range.cover(name.range()))
    }
}

/// A node that can have `[...]` with settings.
pub trait SyntaxWithSettings: SyntaxView {
    /// The settings, in order.
    fn settings(&self) -> Vec<SettingSyntax> {
        self.syntax()
            .children()
            .filter(|node| node.kind() == SyntaxKind::Settings)
            .flat_map(|settings| settings.children())
            .filter_map(SettingSyntax::cast)
            .collect()
    }
}

/// Defines a view per line, with the traits it has besides `SyntaxView`.
macro_rules! syntax_views {
    ($($(#[$documentation:meta])* $view:ident => $kind:ident $(: $($extra:ident),+)?;)+) => {$(
        $(#[$documentation])*
        #[derive(Clone, Debug)]
        pub struct $view(SyntaxNode);

        impl SyntaxView for $view {
            fn cast(node: SyntaxNode) -> Option<Self> {
                (node.kind() == SyntaxKind::$kind).then_some(Self(node))
            }

            fn syntax(&self) -> &SyntaxNode {
                &self.0
            }
        }

        $($(impl $extra for $view {})+)?
    )+};
}

syntax_views! {
    /// `Table users { ... }`
    TableSyntax => Table: NamedSyntax, SyntaxWithSettings;
    /// `as U`
    AliasSyntax => Alias: NamedSyntax;
    /// A column's line.
    ColumnSyntax => Column: NamedSyntax, SyntaxWithSettings;
    /// A column's type.
    ColumnTypeSyntax => ColumnType: NamedSyntax;
    /// `indexes { ... }`
    IndexesBlockSyntax => IndexesBlock;
    /// An index's line.
    IndexSyntax => Index: SyntaxWithSettings;
    /// A column or an expression of an index.
    IndexPartSyntax => IndexPart: NamedSyntax, SyntaxWithSettings;
    /// `checks { ... }`
    ChecksBlockSyntax => ChecksBlock;
    /// A check's line.
    CheckSyntax => Check: SyntaxWithSettings;
    /// `Enum order_status { ... }`
    EnumSyntax => Enum: NamedSyntax, SyntaxWithSettings;
    /// An enum value's line.
    EnumValueSyntax => EnumValue: NamedSyntax, SyntaxWithSettings;
    /// `Project shop { ... }`
    ProjectSyntax => Project: NamedSyntax;
    /// Any other `name: value` line of a block.
    PropertySyntax => Property: NamedSyntax;
    /// `Ref: ...` or `Ref { ... }`
    RelationshipSyntax => Relationship: NamedSyntax, SyntaxWithSettings;
    /// Two endpoints with the operator between them.
    RelationshipLineSyntax => RelationshipLine: SyntaxWithSettings;
    /// One side of a relationship: `users.id` or `users.(id, name)`.
    EndpointSyntax => Endpoint;
    /// `<`, `>`, `-` or `<>` with an optional `?` on each side.
    RelationshipOperatorSyntax => RelationshipOperator;
    /// `TableGroup billing { ... }`
    TableGroupSyntax => TableGroup: NamedSyntax, SyntaxWithSettings;
    /// A table's name in a table group.
    GroupMemberSyntax => GroupMember: NamedSyntax;
    /// `Note reminder { ... }` at the top of the text.
    StickyNoteSyntax => StickyNote: NamedSyntax;
    /// `Records users(id) { ... }`, or without a name in a table.
    RecordsSyntax => Records: NamedSyntax;
    /// `(id, name)` in the header of records.
    RecordColumnsSyntax => RecordColumns;
    /// One line of values in records.
    RecordRowSyntax => RecordRow;
    /// `Note: '...'` or `Note { '...' }` in a block.
    NoteSyntax => Note;
    /// One setting between the commas of `[...]`.
    SettingSyntax => Setting;
    /// A name, dotted or not.
    NameSyntax => Name;
    /// What a setting, property or note gives.
    ValueSyntax => Value;
}

/// The first child of `node` that is a `View`.
fn child<View: SyntaxView>(node: &SyntaxNode) -> Option<View> {
    node.children().find_map(View::cast)
}

/// The lines of a block's body that are `View`s.
fn body_lines<View: SyntaxView>(node: &SyntaxNode) -> impl Iterator<Item = View> {
    node.children()
        .filter(|child| child.kind() == SyntaxKind::Body)
        .flat_map(|body| body.children())
        .filter_map(View::cast)
}

/// The tokens directly in `node`, without spaces, line ends and comments.
fn visible_tokens(node: &SyntaxNode) -> impl Iterator<Item = SyntaxToken> {
    node.children_with_tokens()
        .filter_map(|element| element.into_token())
        .filter(|token| !is_hidden(token.kind()))
}

/// Where `node` stands without the spaces, line ends and comments at its start and end; the whole
/// node when it holds nothing else.
pub fn visible_range(node: &SyntaxNode) -> TextRange {
    let is_visible = |token: &SyntaxToken| !is_hidden(token.kind());
    let first = std::iter::successors(node.first_token(), SyntaxToken::next_token).find(is_visible);
    let last = std::iter::successors(node.last_token(), SyntaxToken::prev_token).find(is_visible);
    match (first, last) {
        (Some(first), Some(last)) if first.text_range().start() <= last.text_range().start() => {
            first.text_range().cover(last.text_range())
        }
        _ => node.text_range(),
    }
}

fn is_hidden(kind: SyntaxKind) -> bool {
    matches!(
        kind,
        SyntaxKind::Whitespace
            | SyntaxKind::Newline
            | SyntaxKind::LineComment
            | SyntaxKind::BlockComment
    )
}

/// The blocks at the top of a text that are `View`s.
pub fn blocks_at_the_top<View: SyntaxView>(root: &SyntaxNode) -> impl Iterator<Item = View> {
    root.children().filter_map(View::cast)
}

/// The text of a note, after its colon or in its braces.
fn note_text(note: &SyntaxNode) -> Option<String> {
    child::<ValueSyntax>(note)
        .or_else(|| body_lines(note).next())?
        .text()
}

fn expression_in(node: &SyntaxNode) -> Option<String> {
    visible_tokens(node).find_map(|token| expression_value(&token))
}

impl TableSyntax {
    /// The short name after `as`.
    pub fn alias(&self) -> Option<NameSyntax> {
        child::<AliasSyntax>(self.syntax())?.name()
    }

    /// The columns, in order.
    pub fn columns(&self) -> impl Iterator<Item = ColumnSyntax> {
        body_lines(self.syntax())
    }

    /// The notes in the body, in order.
    pub fn notes(&self) -> impl Iterator<Item = NoteSyntax> {
        body_lines(self.syntax())
    }

    /// The lines of every `indexes` block, in order.
    pub fn indexes(&self) -> impl Iterator<Item = IndexSyntax> {
        body_lines::<IndexesBlockSyntax>(self.syntax())
            .flat_map(|block| body_lines(block.syntax()).collect::<Vec<_>>())
    }

    /// The lines of every `checks` block, in order.
    pub fn checks(&self) -> impl Iterator<Item = CheckSyntax> {
        body_lines::<ChecksBlockSyntax>(self.syntax())
            .flat_map(|block| body_lines(block.syntax()).collect::<Vec<_>>())
    }

    /// The records in the body, in order.
    pub fn records(&self) -> impl Iterator<Item = RecordsSyntax> {
        body_lines(self.syntax())
    }
}

impl ColumnSyntax {
    /// The column's type.
    pub fn column_type(&self) -> Option<ColumnTypeSyntax> {
        child(self.syntax())
    }
}

impl ColumnTypeSyntax {
    /// What follows the type's name, as written but without comments: `(12, 2)[]`.
    pub fn text_after_name(&self) -> String {
        self.syntax()
            .children()
            .filter(|node| {
                matches!(
                    node.kind(),
                    SyntaxKind::TypeArguments | SyntaxKind::ArraySuffix
                )
            })
            .flat_map(|node| node.descendants_with_tokens())
            .filter_map(|element| element.into_token())
            .map(|token| match token.kind() {
                SyntaxKind::LineComment | SyntaxKind::BlockComment => " ".to_owned(),
                _ => token.text().to_owned(),
            })
            .collect()
    }
}

impl IndexSyntax {
    /// The columns and expressions, in order.
    pub fn parts(&self) -> impl Iterator<Item = IndexPartSyntax> {
        self.syntax().children().filter_map(IndexPartSyntax::cast)
    }
}

impl IndexPartSyntax {
    /// The SQL between backticks, when the part is an expression.
    pub fn expression(&self) -> Option<String> {
        expression_in(self.syntax())
    }
}

impl CheckSyntax {
    /// The SQL between backticks.
    pub fn expression(&self) -> Option<String> {
        expression_in(self.syntax())
    }
}

impl EnumSyntax {
    /// The values, in order.
    pub fn values(&self) -> impl Iterator<Item = EnumValueSyntax> {
        body_lines(self.syntax())
    }
}

impl NoteSyntax {
    /// The note's text, after its colon or in its braces.
    pub fn text(&self) -> Option<String> {
        note_text(self.syntax())
    }
}

impl StickyNoteSyntax {
    /// The note's text, after its colon or in its braces.
    pub fn text(&self) -> Option<String> {
        note_text(self.syntax())
    }
}

impl ProjectSyntax {
    /// The notes in the body, in order.
    pub fn notes(&self) -> impl Iterator<Item = NoteSyntax> {
        body_lines(self.syntax())
    }

    /// The other lines, in order.
    pub fn properties(&self) -> impl Iterator<Item = PropertySyntax> {
        body_lines(self.syntax())
    }
}

impl PropertySyntax {
    /// What stands after the colon.
    pub fn value(&self) -> Option<ValueSyntax> {
        child(self.syntax())
    }
}

impl TableGroupSyntax {
    /// The notes in the body, in order.
    pub fn notes(&self) -> impl Iterator<Item = NoteSyntax> {
        body_lines(self.syntax())
    }

    /// The tables, in order.
    pub fn members(&self) -> impl Iterator<Item = GroupMemberSyntax> {
        body_lines(self.syntax())
    }
}

impl RelationshipSyntax {
    /// The line after the colon, or those in the braces.
    pub fn lines(&self) -> impl Iterator<Item = RelationshipLineSyntax> {
        child(self.syntax())
            .into_iter()
            .chain(body_lines(self.syntax()))
    }
}

impl RelationshipLineSyntax {
    fn endpoints(&self) -> impl Iterator<Item = EndpointSyntax> {
        self.syntax().children().filter_map(EndpointSyntax::cast)
    }

    /// The side before the operator.
    pub fn left_side(&self) -> Option<EndpointSyntax> {
        self.endpoints().next()
    }

    /// The signs between the sides.
    pub fn operator(&self) -> Option<RelationshipOperatorSyntax> {
        child(self.syntax())
    }

    /// The side after the operator.
    pub fn right_side(&self) -> Option<EndpointSyntax> {
        self.endpoints().nth(1)
    }
}

impl EndpointSyntax {
    /// Whether the columns stand in parentheses after the table's name.
    fn has_column_list(&self) -> bool {
        visible_tokens(self.syntax()).any(|token| token.kind() == SyntaxKind::LeftParenthesis)
    }

    /// The parts of the first name: the table's, and the column's when there is no list.
    fn first_name_parts(&self) -> Vec<WrittenName> {
        child::<NameSyntax>(self.syntax())
            .map(|name| name.written_parts())
            .unwrap_or_default()
    }

    /// The parts of the table's name; none when only a column is named.
    pub fn table_name_parts(&self) -> Vec<WrittenName> {
        let mut parts = self.first_name_parts();
        if !self.has_column_list() {
            parts.pop();
        }
        parts
    }

    /// The columns, in order.
    pub fn column_names(&self) -> Vec<WrittenName> {
        if self.has_column_list() {
            // The first name is the table's.
            let names = self.syntax().children().filter_map(NameSyntax::cast);
            return names
                .skip(1)
                .flat_map(|name| name.written_parts())
                .collect();
        }
        self.first_name_parts().pop().into_iter().collect()
    }
}

impl RelationshipOperatorSyntax {
    /// The sign without its question marks.
    pub fn sign(&self) -> Option<SyntaxKind> {
        visible_tokens(self.syntax())
            .map(|token| token.kind())
            .find(|kind| *kind != SyntaxKind::QuestionMark)
    }

    /// Whether a `?` stands before the sign.
    pub fn is_left_optional(&self) -> bool {
        visible_tokens(self.syntax())
            .next()
            .is_some_and(|token| token.kind() == SyntaxKind::QuestionMark)
    }

    /// Whether a `?` stands after the sign.
    pub fn is_right_optional(&self) -> bool {
        visible_tokens(self.syntax())
            .last()
            .is_some_and(|token| token.kind() == SyntaxKind::QuestionMark)
    }
}

impl RecordsSyntax {
    /// The columns of the header; `None` when it has no list of them.
    pub fn column_names(&self) -> Option<Vec<WrittenName>> {
        let columns: RecordColumnsSyntax = child(self.syntax())?;
        let names = columns.syntax().children().filter_map(NameSyntax::cast);
        Some(names.flat_map(|name| name.written_parts()).collect())
    }

    /// The rows, in order.
    pub fn rows(&self) -> impl Iterator<Item = RecordRowSyntax> {
        body_lines(self.syntax())
    }
}

impl RecordRowSyntax {
    /// The values between the commas, `None` where there is nothing.
    pub fn values(&self) -> Vec<Option<ValueSyntax>> {
        let mut values = Vec::new();
        let mut current_value = None;
        for element in self.syntax().children_with_tokens() {
            if element.kind() == SyntaxKind::Comma {
                values.push(current_value.take());
            } else if let Some(value) = element.into_node().and_then(ValueSyntax::cast) {
                current_value = Some(value);
            }
        }
        values.push(current_value);
        values
    }
}

impl SettingSyntax {
    /// The setting's words in lower case, with one space between them (`not null`).
    pub fn name(&self) -> String {
        self.syntax()
            .children()
            .filter(|node| node.kind() == SyntaxKind::SettingName)
            .flat_map(|name| visible_tokens(&name).collect::<Vec<_>>())
            .filter_map(|token| name_value(&token))
            .map(|word| word.to_lowercase())
            .collect::<Vec<_>>()
            .join(" ")
    }

    /// Whether a colon follows the name, also one without a value.
    pub fn has_colon(&self) -> bool {
        visible_tokens(self.syntax()).any(|token| token.kind() == SyntaxKind::Colon)
    }

    /// What stands after the colon.
    pub fn value(&self) -> Option<ValueSyntax> {
        child(self.syntax())
    }
}

impl NameSyntax {
    /// The parts between the dots, with their places.
    pub fn written_parts(&self) -> Vec<WrittenName> {
        visible_tokens(self.syntax())
            .filter_map(|token| {
                Some(WrittenName {
                    text: name_value(&token)?,
                    range: token.text_range(),
                })
            })
            .collect()
    }

    /// The parts between the dots, without their quotes.
    pub fn parts(&self) -> Vec<String> {
        self.written_parts()
            .into_iter()
            .map(|part| part.text)
            .collect()
    }

    /// The name when it has only one part.
    pub fn single_part(&self) -> Option<String> {
        let mut parts = self.parts();
        let name = parts.pop()?;
        parts.is_empty().then_some(name)
    }

    /// Whether the name is one part in double quotes.
    pub fn is_quoted(&self) -> bool {
        let mut tokens = visible_tokens(self.syntax());
        tokens
            .next()
            .is_some_and(|token| token.kind() == SyntaxKind::QuotedIdentifier)
            && tokens.next().is_none()
    }
}

impl ValueSyntax {
    fn first_token(&self) -> Option<SyntaxToken> {
        visible_tokens(self.syntax()).next()
    }

    /// The text of a string in any of its forms.
    pub fn text(&self) -> Option<String> {
        string_value(&self.first_token()?)
    }

    /// The SQL between backticks.
    pub fn expression(&self) -> Option<String> {
        expression_in(self.syntax())
    }

    /// The number with its signs.
    pub fn number(&self) -> Option<f64> {
        let text: String = visible_tokens(self.syntax())
            .map(|token| token.text().to_owned())
            .collect();
        number_value(&text)
    }

    /// Whether the value is written as a number, also one that is too large.
    pub fn is_written_as_number(&self) -> bool {
        visible_tokens(self.syntax()).any(|token| token.kind() == SyntaxKind::Number)
    }

    /// The dotted name (`Status.active`).
    pub fn dotted_name(&self) -> Option<NameSyntax> {
        child(self.syntax())
    }

    /// The operator and the other side, when the value is that of a `ref` setting.
    pub fn relationship(&self) -> Option<(RelationshipOperatorSyntax, EndpointSyntax)> {
        Some((child(self.syntax())?, child(self.syntax())?))
    }

    /// The bare words, with one space between them (`set null`).
    pub fn words(&self) -> Option<String> {
        if self.first_token()?.kind() != SyntaxKind::Identifier {
            return None;
        }
        let words: Vec<String> = visible_tokens(self.syntax())
            .filter_map(|token| name_value(&token))
            .collect();
        Some(words.join(" "))
    }

    /// The color, when it has the 3 or 6 digits the file format allows.
    pub fn color(&self) -> Option<String> {
        let token = self.first_token()?;
        let is_color = token.kind() == SyntaxKind::HexColor && matches!(token.text().len(), 4 | 7);
        is_color.then(|| token.text().to_owned())
    }
}
