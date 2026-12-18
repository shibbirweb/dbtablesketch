//! A lossless token layer and tree for DBML with `logos` (the lexer) and `rowan` (the green and
//! red tree): every byte of the source, whitespace and comments included, is a token in the
//! tree, and each brace pair is a node. No DBML grammar beyond that, so this measures what the
//! two libraries cost in size and speed: a floor for a lossless parser of our own.

use logos::Logos;

#[derive(Logos, Clone, Copy, Debug, PartialEq, Eq, PartialOrd, Ord, Hash)]
#[repr(u16)]
enum SyntaxKind {
    #[regex(r"[ \t\r\n]+")]
    Whitespace,
    #[regex(r"//[^\n]*", allow_greedy = true)]
    LineComment,
    #[token("/*", read_block_comment)]
    BlockComment,
    #[regex(r"[A-Za-z_][A-Za-z0-9_]*")]
    Identifier,
    #[regex(r#""([^"\\\n]|\\.)*""#)]
    QuotedIdentifier,
    #[token("'''", read_multi_line_string)]
    MultiLineString,
    #[regex(r"'([^'\\\n]|\\.)*'")]
    SingleQuotedString,
    #[regex(r"`([^`\\]|\\.)*`")]
    Expression,
    #[regex(r"[0-9]+(\.[0-9]+)?([eE][+-]?[0-9]+)?")]
    Number,
    #[regex(r"#[0-9A-Fa-f]+")]
    HexColor,
    #[token("{")]
    LeftBrace,
    #[token("}")]
    RightBrace,
    #[token("[")]
    LeftBracket,
    #[token("]")]
    RightBracket,
    #[token("(")]
    LeftParenthesis,
    #[token(")")]
    RightParenthesis,
    #[token(",")]
    Comma,
    #[token(":")]
    Colon,
    #[token(".")]
    Dot,
    #[token("<>")]
    ManyToMany,
    #[token("<")]
    LessThan,
    #[token(">")]
    GreaterThan,
    #[token("-")]
    Minus,
    #[token("+")]
    Plus,
    #[token("?")]
    QuestionMark,
    /// A byte the lexer does not know; kept in the tree so nothing is lost.
    Unknown,
    /// Node kinds.
    BraceBlock,
    Root,
}

fn read_block_comment(lexer: &mut logos::Lexer<SyntaxKind>) -> bool {
    match lexer.remainder().find("*/") {
        Some(end) => {
            lexer.bump(end + 2);
            true
        }
        None => false,
    }
}

fn read_multi_line_string(lexer: &mut logos::Lexer<SyntaxKind>) -> bool {
    match lexer.remainder().find("'''") {
        Some(end) => {
            lexer.bump(end + 3);
            true
        }
        None => false,
    }
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, PartialOrd, Ord, Hash)]
enum DbmlLanguage {}

impl rowan::Language for DbmlLanguage {
    type Kind = SyntaxKind;

    fn kind_from_raw(raw: rowan::SyntaxKind) -> SyntaxKind {
        assert!(raw.0 <= SyntaxKind::Root as u16);
        // Safe: `SyntaxKind` is `repr(u16)` with consecutive values up to `Root`.
        unsafe { std::mem::transmute::<u16, SyntaxKind>(raw.0) }
    }

    fn kind_to_raw(kind: SyntaxKind) -> rowan::SyntaxKind {
        rowan::SyntaxKind(kind as u16)
    }
}

type SyntaxNode = rowan::SyntaxNode<DbmlLanguage>;

/// Lexes the source into a lossless tree, checks that the tree gives back the source byte for
/// byte, and returns the token and node counts.
pub fn summarize_tokens(source: &str) -> String {
    let mut builder = rowan::GreenNodeBuilder::new();
    builder.start_node(raw_kind(SyntaxKind::Root));
    let mut token_count = 0usize;
    let mut open_blocks = 0usize;
    let mut lexer = SyntaxKind::lexer(source);
    while let Some(lexed) = lexer.next() {
        let kind = lexed.unwrap_or(SyntaxKind::Unknown);
        if kind == SyntaxKind::LeftBrace {
            builder.start_node(raw_kind(SyntaxKind::BraceBlock));
            open_blocks += 1;
        }
        builder.token(raw_kind(kind), lexer.slice());
        token_count += 1;
        if kind == SyntaxKind::RightBrace && open_blocks > 0 {
            builder.finish_node();
            open_blocks -= 1;
        }
    }
    for _ in 0..open_blocks {
        builder.finish_node();
    }
    builder.finish_node();
    let root = SyntaxNode::new_root(builder.finish());
    let is_lossless = root.text() == source;
    let block_count = root
        .descendants()
        .filter(|node| node.kind() == SyntaxKind::BraceBlock)
        .count();
    format!("tokens {token_count} blocks {block_count} lossless {is_lossless}")
}

fn raw_kind(kind: SyntaxKind) -> rowan::SyntaxKind {
    <DbmlLanguage as rowan::Language>::kind_to_raw(kind)
}
