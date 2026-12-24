//! A typed view of the syntax tree: one small struct per kind of node, with what it holds by
//! name. In broken code any part can be missing, so every accessor gives an `Option` or a list.

use std::borrow::Cow;

use rowan::TextRange;

use super::literals::{expression_value, name_value, number_value, string_value};
use super::syntax_kind::SyntaxKind;
use super::syntax_tree::{ElementView, NodeView, SyntaxNode, TokenView};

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
pub trait SyntaxView<'tree>: Sized {
    /// The view of `node` when it is of this kind.
    fn cast(node: NodeView<'tree>) -> Option<Self>;

    /// The node itself.
    fn syntax(&self) -> NodeView<'tree>;

    /// Where the node stands, without the comments and spaces around it.
    fn range(&self) -> TextRange {
        visible_range(self.syntax())
    }
}

/// A node with a name of its own.
pub trait NamedSyntax<'tree>: SyntaxView<'tree> {
    /// The first name directly in the node.
    fn name(&self) -> Option<NameSyntax<'tree>> {
        child(self.syntax())
    }

    /// The keyword of a block and its name, when it has one.
    fn header_range(&self) -> TextRange {
        let keyword = visible_tokens(self.syntax()).next();
        let keyword_range = keyword.map_or_else(|| self.range(), |token| token.range);
        self.name()
            .map_or(keyword_range, |name| keyword_range.cover(name.range()))
    }
}

/// A node that can have `[...]` with settings.
pub trait SyntaxWithSettings<'tree>: SyntaxView<'tree> {
    /// The settings, in order.
    fn settings(&self) -> Vec<SettingSyntax<'tree>> {
        self.syntax()
            .children()
            .filter(|node| node.kind() == SyntaxKind::Settings)
            .flat_map(NodeView::children)
            .filter_map(SettingSyntax::cast)
            .collect()
    }
}

/// Defines a view per line, with the traits it has besides `SyntaxView`.
macro_rules! syntax_views {
    ($($(#[$documentation:meta])* $view:ident => $kind:ident $(: $($extra:ident),+)?;)+) => {$(
        $(#[$documentation])*
        #[derive(Clone, Copy, Debug)]
        pub struct $view<'tree>(NodeView<'tree>);

        impl<'tree> SyntaxView<'tree> for $view<'tree> {
            fn cast(node: NodeView<'tree>) -> Option<Self> {
                (node.kind() == SyntaxKind::$kind).then_some(Self(node))
            }

            fn syntax(&self) -> NodeView<'tree> {
                self.0
            }
        }

        $($(impl<'tree> $extra<'tree> for $view<'tree> {})+)?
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
    /// A name, dotted or not.
    NameSyntax => Name;
    /// What a setting, property or note gives.
    ValueSyntax => Value;
}

/// One setting between the commas of `[...]`.
#[derive(Clone, Debug)]
pub struct SettingSyntax<'tree> {
    node: NodeView<'tree>,
    /// Read once, since each setting is looked for by its name.
    name: Cow<'tree, str>,
}

impl<'tree> SyntaxView<'tree> for SettingSyntax<'tree> {
    fn cast(node: NodeView<'tree>) -> Option<Self> {
        (node.kind() == SyntaxKind::Setting).then(|| Self {
            node,
            name: setting_name(node),
        })
    }

    fn syntax(&self) -> NodeView<'tree> {
        self.node
    }
}

/// The words of a setting's name in lower case, with one space between them.
fn setting_name(setting: NodeView<'_>) -> Cow<'_, str> {
    let mut words = setting
        .children()
        .filter(|node| node.kind() == SyntaxKind::SettingName)
        .flat_map(visible_tokens)
        .filter(|token| is_name(token.kind))
        .peekable();
    let Some(first_word) = words.next() else {
        return Cow::Borrowed("");
    };
    // Most names are one word in small letters, which the text has already.
    let is_lower_case = first_word
        .text
        .bytes()
        .all(|byte| byte.is_ascii_lowercase());
    if is_lower_case && words.peek().is_none() {
        return Cow::Borrowed(first_word.text);
    }
    let lower_case_words: Vec<String> = std::iter::once(first_word)
        .chain(words)
        .filter_map(|token| name_value(&token))
        .map(|word| word.to_lowercase())
        .collect();
    Cow::Owned(lower_case_words.join(" "))
}

/// The first child of `node` that is a `View`.
fn child<'tree, View: SyntaxView<'tree>>(node: NodeView<'tree>) -> Option<View> {
    node.children().find_map(View::cast)
}

/// The braces of a block with what is between them.
pub fn body_of(node: NodeView<'_>) -> Option<NodeView<'_>> {
    node.children()
        .find(|child| child.kind() == SyntaxKind::Body)
}

/// The `[...]` of a node.
pub fn settings_of(node: NodeView<'_>) -> Option<NodeView<'_>> {
    node.children()
        .find(|child| child.kind() == SyntaxKind::Settings)
}

/// The lines of a block's body that are `View`s.
fn body_lines<'tree, View: SyntaxView<'tree>>(
    node: NodeView<'tree>,
) -> impl Iterator<Item = View> + use<'tree, View> {
    node.children()
        .filter(|child| child.kind() == SyntaxKind::Body)
        .flat_map(NodeView::children)
        .filter_map(View::cast)
}

/// The tokens directly in `node`, without spaces, line ends and comments.
fn visible_tokens(node: NodeView<'_>) -> impl Iterator<Item = TokenView<'_>> {
    node.tokens().filter(|token| !is_hidden(token.kind))
}

/// Where `node` stands without the spaces, line ends and comments at its start and end; the whole
/// node when it holds nothing else.
pub fn visible_range(node: NodeView) -> TextRange {
    let mut visible_ranges = node
        .all_tokens()
        .filter(|token| !is_hidden(token.kind))
        .map(|token| token.range);
    let Some(first) = visible_ranges.next() else {
        return node.text_range();
    };
    visible_ranges
        .last()
        .map_or(first, |last| first.cover(last))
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

/// Whether a token of this kind is a name or a part of one.
fn is_name(kind: SyntaxKind) -> bool {
    matches!(kind, SyntaxKind::Identifier | SyntaxKind::QuotedIdentifier)
}

/// The blocks at the top of a text that are `View`s.
pub fn blocks_at_the_top<'tree, View: SyntaxView<'tree>>(
    root: &'tree SyntaxNode,
) -> impl Iterator<Item = View> + use<'tree, View> {
    NodeView::new(root).children().filter_map(View::cast)
}

/// What a note says, after its colon or in its braces.
fn note_value(note: NodeView) -> Option<ValueSyntax> {
    child::<ValueSyntax>(note).or_else(|| body_lines(note).next())
}

fn expression_in(node: NodeView) -> Option<String> {
    visible_tokens(node).find_map(|token| expression_value(&token))
}

impl<'tree> TableSyntax<'tree> {
    /// The short name after `as`.
    pub fn alias(&self) -> Option<NameSyntax<'tree>> {
        child::<AliasSyntax>(self.syntax())?.name()
    }

    /// The columns, in order.
    pub fn columns(&self) -> impl Iterator<Item = ColumnSyntax<'tree>> + use<'tree> {
        body_lines(self.syntax())
    }

    /// The notes in the body, in order.
    pub fn notes(&self) -> impl Iterator<Item = NoteSyntax<'tree>> + use<'tree> {
        body_lines(self.syntax())
    }

    /// The `indexes` blocks, in order.
    pub fn index_blocks(&self) -> impl Iterator<Item = IndexesBlockSyntax<'tree>> + use<'tree> {
        body_lines(self.syntax())
    }

    /// The `checks` blocks, in order.
    pub fn check_blocks(&self) -> impl Iterator<Item = ChecksBlockSyntax<'tree>> + use<'tree> {
        body_lines(self.syntax())
    }

    /// The lines of every `indexes` block, in order.
    pub fn indexes(&self) -> impl Iterator<Item = IndexSyntax<'tree>> + use<'tree> {
        body_lines::<IndexesBlockSyntax>(self.syntax())
            .flat_map(|block| body_lines(block.syntax()).collect::<Vec<_>>())
    }

    /// The lines of every `checks` block, in order.
    pub fn checks(&self) -> impl Iterator<Item = CheckSyntax<'tree>> + use<'tree> {
        body_lines::<ChecksBlockSyntax>(self.syntax())
            .flat_map(|block| body_lines(block.syntax()).collect::<Vec<_>>())
    }

    /// The records in the body, in order.
    pub fn records(&self) -> impl Iterator<Item = RecordsSyntax<'tree>> + use<'tree> {
        body_lines(self.syntax())
    }
}

impl<'tree> ColumnSyntax<'tree> {
    /// The column's type.
    pub fn column_type(&self) -> Option<ColumnTypeSyntax<'tree>> {
        child(self.syntax())
    }
}

impl<'tree> ColumnTypeSyntax<'tree> {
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
            .flat_map(NodeView::all_tokens)
            .map(|token| match token.kind {
                SyntaxKind::LineComment | SyntaxKind::BlockComment => " ",
                _ => token.text,
            })
            .collect()
    }
}

impl<'tree> IndexSyntax<'tree> {
    /// The columns and expressions, in order.
    pub fn parts(&self) -> impl Iterator<Item = IndexPartSyntax<'tree>> + use<'tree> {
        self.syntax().children().filter_map(IndexPartSyntax::cast)
    }
}

impl<'tree> IndexPartSyntax<'tree> {
    /// The SQL between backticks, when the part is an expression.
    pub fn expression(&self) -> Option<String> {
        expression_in(self.syntax())
    }
}

impl<'tree> CheckSyntax<'tree> {
    /// The SQL between backticks.
    pub fn expression(&self) -> Option<String> {
        expression_in(self.syntax())
    }
}

impl<'tree> EnumSyntax<'tree> {
    /// The values, in order.
    pub fn values(&self) -> impl Iterator<Item = EnumValueSyntax<'tree>> + use<'tree> {
        body_lines(self.syntax())
    }
}

impl<'tree> NoteSyntax<'tree> {
    /// Where the note's text is written, after its colon or in its braces.
    pub fn value(&self) -> Option<ValueSyntax<'tree>> {
        note_value(self.syntax())
    }

    /// The note's text.
    pub fn text(&self) -> Option<String> {
        self.value()?.text()
    }
}

impl<'tree> StickyNoteSyntax<'tree> {
    /// Where the note's text is written, after its colon or in its braces.
    pub fn value(&self) -> Option<ValueSyntax<'tree>> {
        note_value(self.syntax())
    }

    /// The note's text.
    pub fn text(&self) -> Option<String> {
        self.value()?.text()
    }
}

impl<'tree> ProjectSyntax<'tree> {
    /// The notes in the body, in order.
    pub fn notes(&self) -> impl Iterator<Item = NoteSyntax<'tree>> + use<'tree> {
        body_lines(self.syntax())
    }

    /// The other lines, in order.
    pub fn properties(&self) -> impl Iterator<Item = PropertySyntax<'tree>> + use<'tree> {
        body_lines(self.syntax())
    }
}

impl<'tree> PropertySyntax<'tree> {
    /// What stands after the colon.
    pub fn value(&self) -> Option<ValueSyntax<'tree>> {
        child(self.syntax())
    }
}

impl<'tree> TableGroupSyntax<'tree> {
    /// The notes in the body, in order.
    pub fn notes(&self) -> impl Iterator<Item = NoteSyntax<'tree>> + use<'tree> {
        body_lines(self.syntax())
    }

    /// The tables, in order.
    pub fn members(&self) -> impl Iterator<Item = GroupMemberSyntax<'tree>> + use<'tree> {
        body_lines(self.syntax())
    }
}

impl<'tree> RelationshipSyntax<'tree> {
    /// The line after the colon, or those in the braces.
    pub fn lines(&self) -> impl Iterator<Item = RelationshipLineSyntax<'tree>> + use<'tree> {
        child(self.syntax())
            .into_iter()
            .chain(body_lines(self.syntax()))
    }
}

impl<'tree> RelationshipLineSyntax<'tree> {
    fn endpoints(&self) -> impl Iterator<Item = EndpointSyntax<'tree>> + use<'tree> {
        self.syntax().children().filter_map(EndpointSyntax::cast)
    }

    /// The side before the operator.
    pub fn left_side(&self) -> Option<EndpointSyntax<'tree>> {
        self.endpoints().next()
    }

    /// The signs between the sides.
    pub fn operator(&self) -> Option<RelationshipOperatorSyntax<'tree>> {
        child(self.syntax())
    }

    /// The side after the operator.
    pub fn right_side(&self) -> Option<EndpointSyntax<'tree>> {
        self.endpoints().nth(1)
    }
}

impl<'tree> EndpointSyntax<'tree> {
    /// Whether the columns stand in parentheses after the table's name.
    fn has_column_list(&self) -> bool {
        visible_tokens(self.syntax()).any(|token| token.kind == SyntaxKind::LeftParenthesis)
    }

    /// The parts of the table's name, none when only a column is named, and the columns in order.
    pub fn table_and_columns(&self) -> (Vec<WrittenName>, Vec<WrittenName>) {
        let mut names = self.syntax().children().filter_map(NameSyntax::cast);
        let mut table_name = names
            .next()
            .map_or_else(Vec::new, |name| name.written_parts());
        let columns = if self.has_column_list() {
            names.flat_map(|name| name.written_parts()).collect()
        } else {
            table_name.pop().into_iter().collect()
        };
        (table_name, columns)
    }
}

impl<'tree> RelationshipOperatorSyntax<'tree> {
    /// The sign without its question marks.
    pub fn sign(&self) -> Option<SyntaxKind> {
        visible_tokens(self.syntax())
            .map(|token| token.kind)
            .find(|kind| *kind != SyntaxKind::QuestionMark)
    }

    /// Whether a `?` stands before the sign.
    pub fn is_left_optional(&self) -> bool {
        visible_tokens(self.syntax())
            .next()
            .is_some_and(|token| token.kind == SyntaxKind::QuestionMark)
    }

    /// Whether a `?` stands after the sign.
    pub fn is_right_optional(&self) -> bool {
        visible_tokens(self.syntax())
            .last()
            .is_some_and(|token| token.kind == SyntaxKind::QuestionMark)
    }
}

impl<'tree> RecordsSyntax<'tree> {
    /// The list of columns in the header.
    pub fn columns(&self) -> Option<RecordColumnsSyntax<'tree>> {
        child(self.syntax())
    }

    /// The columns of the header; `None` when it has no list of them.
    pub fn column_names(&self) -> Option<Vec<WrittenName>> {
        let columns: RecordColumnsSyntax = child(self.syntax())?;
        let names = columns.syntax().children().filter_map(NameSyntax::cast);
        Some(names.flat_map(|name| name.written_parts()).collect())
    }

    /// The rows, in order.
    pub fn rows(&self) -> impl Iterator<Item = RecordRowSyntax<'tree>> + use<'tree> {
        body_lines(self.syntax())
    }
}

impl<'tree> RecordRowSyntax<'tree> {
    /// The values between the commas, `None` where there is nothing.
    pub fn values(&self) -> Vec<Option<ValueSyntax<'tree>>> {
        let mut values = Vec::new();
        let mut current_value = None;
        for element in self.syntax().elements() {
            match element {
                ElementView::Token(token) if token.kind == SyntaxKind::Comma => {
                    values.push(current_value.take());
                }
                ElementView::Node(node) => {
                    current_value = ValueSyntax::cast(node).or(current_value);
                }
                ElementView::Token(_) => {}
            }
        }
        values.push(current_value);
        values
    }
}

impl<'tree> SettingSyntax<'tree> {
    /// The setting's words in lower case, with one space between them (`not null`).
    pub fn name(&self) -> &str {
        &self.name
    }

    /// Whether a colon follows the name, also one without a value.
    pub fn has_colon(&self) -> bool {
        visible_tokens(self.syntax()).any(|token| token.kind == SyntaxKind::Colon)
    }

    /// What stands after the colon.
    pub fn value(&self) -> Option<ValueSyntax<'tree>> {
        child(self.syntax())
    }
}

impl<'tree> NameSyntax<'tree> {
    /// The parts between the dots, with their places.
    pub fn written_parts(&self) -> Vec<WrittenName> {
        visible_tokens(self.syntax())
            .filter_map(|token| {
                Some(WrittenName {
                    text: name_value(&token)?,
                    range: token.range,
                })
            })
            .collect()
    }

    /// The parts between the dots, without their quotes.
    pub fn parts(&self) -> Vec<String> {
        let tokens = visible_tokens(self.syntax());
        tokens.filter_map(|token| name_value(&token)).collect()
    }

    /// The name when it has only one part.
    pub fn single_part(&self) -> Option<String> {
        let mut parts = visible_tokens(self.syntax()).filter(|token| is_name(token.kind));
        let only_part = parts.next()?;
        if parts.next().is_some() {
            return None;
        }
        name_value(&only_part)
    }

    /// The parts in double quotes, the only ones that can be empty.
    pub fn quoted_parts(&self) -> impl Iterator<Item = WrittenName> + use<'tree> {
        visible_tokens(self.syntax())
            .filter(|token| token.kind == SyntaxKind::QuotedIdentifier)
            .filter_map(|token| {
                Some(WrittenName {
                    text: name_value(&token)?,
                    range: token.range,
                })
            })
    }

    /// Whether the name is one part in double quotes.
    pub fn is_quoted(&self) -> bool {
        let mut tokens = visible_tokens(self.syntax());
        tokens
            .next()
            .is_some_and(|token| token.kind == SyntaxKind::QuotedIdentifier)
            && tokens.next().is_none()
    }
}

impl<'tree> ValueSyntax<'tree> {
    fn first_token(&self) -> Option<TokenView<'tree>> {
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
            .map(|token| token.text)
            .collect();
        number_value(&text)
    }

    /// Whether the value is written as a number, also one that is too large.
    pub fn is_written_as_number(&self) -> bool {
        visible_tokens(self.syntax()).any(|token| token.kind == SyntaxKind::Number)
    }

    /// The dotted name (`Status.active`).
    pub fn dotted_name(&self) -> Option<NameSyntax<'tree>> {
        child(self.syntax())
    }

    /// The operator and the other side, when the value is that of a `ref` setting.
    pub fn relationship(
        &self,
    ) -> Option<(RelationshipOperatorSyntax<'tree>, EndpointSyntax<'tree>)> {
        Some((child(self.syntax())?, child(self.syntax())?))
    }

    /// The bare words, with one space between them (`set null`).
    pub fn words(&self) -> Option<String> {
        if self.first_token()?.kind != SyntaxKind::Identifier {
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
        let is_color = token.kind == SyntaxKind::HexColor && matches!(token.text.len(), 4 | 7);
        is_color.then(|| token.text.to_owned())
    }
}
