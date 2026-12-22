//! The lossless syntax tree (`rowan`): its text is the source, whatever the source holds.

use rowan::{GreenNodeBuilder, Language};

use super::lexer::lex;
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
/// A token of the tree.
pub type SyntaxToken = rowan::SyntaxToken<DbmlLanguage>;
/// A node or a token of the tree.
pub type SyntaxElement = rowan::SyntaxElement<DbmlLanguage>;

/// A `Root` that holds every token of `source` side by side, until the grammar gives them nodes.
pub(super) fn tree_of_tokens(source: &str) -> SyntaxNode {
    let mut builder = GreenNodeBuilder::new();
    builder.start_node(DbmlLanguage::kind_to_raw(SyntaxKind::Root));
    for token in lex(source) {
        builder.token(DbmlLanguage::kind_to_raw(token.kind), token.text);
    }
    builder.finish_node();
    SyntaxNode::new_root(builder.finish())
}
