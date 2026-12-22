//! The lossless syntax tree (`rowan`): its text is the source, whatever the source holds.

use rowan::Language;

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
