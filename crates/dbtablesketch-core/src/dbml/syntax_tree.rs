//! The lossless syntax tree (`rowan`): its text is the source, whatever the source holds.

use rowan::{GreenNodeData, Language, NodeOrToken, TextRange, TextSize};

use super::syntax_kind::SyntaxKind;

/// Ties `rowan`'s tree to DBML's kinds.
#[derive(Clone, Copy, Debug, PartialEq, Eq, PartialOrd, Ord, Hash)]
pub enum DbmlLanguage {}

impl Language for DbmlLanguage {
    type Kind = SyntaxKind;

    fn kind_from_raw(raw: rowan::SyntaxKind) -> SyntaxKind {
        SyntaxKind::from_raw(raw.0)
    }

    fn kind_to_raw(kind: SyntaxKind) -> rowan::SyntaxKind {
        rowan::SyntaxKind(kind as u16)
    }
}

/// A node of the tree.
pub type SyntaxNode = rowan::SyntaxNode<DbmlLanguage>;

/// A node of the tree for reading only: which part of it, and where that starts. A `SyntaxNode`
/// takes an allocation for every node it steps on, which counts in a text with half a million of
/// them; this one takes none, but knows no parent.
#[derive(Clone, Copy, Debug)]
pub struct NodeView<'tree> {
    green: &'tree GreenNodeData,
    start: TextSize,
}

/// A token of a `NodeView`.
#[derive(Clone, Copy, Debug)]
pub struct TokenView<'tree> {
    /// Its kind.
    pub kind: SyntaxKind,
    /// Its text as written.
    pub text: &'tree str,
    /// Where it stands.
    pub range: TextRange,
}

/// What stands directly in a `NodeView`.
pub type ElementView<'tree> = NodeOrToken<NodeView<'tree>, TokenView<'tree>>;

impl<'tree> NodeView<'tree> {
    /// The view of a node of the tree.
    pub fn new(node: &'tree SyntaxNode) -> Self {
        Self {
            green: node.green(),
            start: node.text_range().start(),
        }
    }

    /// The node's kind.
    pub fn kind(self) -> SyntaxKind {
        SyntaxKind::from_raw(self.green.kind().0)
    }

    /// Where the node stands, with the comments and spaces in it.
    pub fn text_range(self) -> TextRange {
        TextRange::at(self.start, self.green.text_len())
    }

    /// The nodes and tokens directly in the node, in order.
    pub fn elements(self) -> impl Iterator<Item = ElementView<'tree>> {
        let mut end = self.start;
        self.green.children().map(move |element| {
            let range = TextRange::at(end, element.text_len());
            end = range.end();
            match element {
                NodeOrToken::Node(green) => NodeOrToken::Node(NodeView {
                    green,
                    start: range.start(),
                }),
                NodeOrToken::Token(token) => NodeOrToken::Token(TokenView {
                    kind: SyntaxKind::from_raw(token.kind().0),
                    text: token.text(),
                    range,
                }),
            }
        })
    }

    /// The nodes directly in the node, in order.
    pub fn children(self) -> impl Iterator<Item = NodeView<'tree>> {
        self.elements().filter_map(NodeOrToken::into_node)
    }

    /// The tokens directly in the node, in order.
    pub fn tokens(self) -> impl Iterator<Item = TokenView<'tree>> {
        self.elements().filter_map(NodeOrToken::into_token)
    }

    /// Every token in the node and in the nodes in it, in order.
    pub fn all_tokens(self) -> impl Iterator<Item = TokenView<'tree>> {
        let mut open_nodes = vec![self.elements()];
        std::iter::from_fn(move || {
            loop {
                match open_nodes.last_mut()?.next() {
                    Some(NodeOrToken::Token(token)) => return Some(token),
                    Some(NodeOrToken::Node(node)) => open_nodes.push(node.elements()),
                    None => {
                        open_nodes.pop();
                    }
                }
            }
        })
    }

    /// The node's text.
    pub fn text(self) -> String {
        self.green.to_string()
    }
}
