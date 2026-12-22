//! The DBML grammar: a recursive descent parser from the lexer's tokens to the lossless tree.
//! `blocks.rs` reads what stands at the top of a text, `lines.rs` what stands in a block, and
//! `settings.rs` names, lists, settings and values.
//!
//! Three rules hold everywhere:
//! - The tree's text is the source: every token goes into the tree, also the ones no rule wants,
//!   which end up in `Error` nodes.
//! - A mistake costs as little as it can: the rest of its line, or an unknown block with its own
//!   braces. The blocks and lines after it are read as if it was not there.
//! - Lookahead stays on one line and nothing nests deeper than the grammar's own levels, so the
//!   time grows with the text and no text can exhaust the stack.
//!
//! A line here is what stands between two `Newline` tokens: a string or a comment over several
//! lines does not end it.

mod blocks;
mod lines;
mod settings;

use std::ops::Range;

use rowan::{GreenNodeBuilder, Language, TextRange, TextSize};

use super::lexer::{Token, lex};
use super::syntax_kind::SyntaxKind;
use super::syntax_tree::{DbmlLanguage, SyntaxNode};

pub use blocks::block_names;

/// What the parser made of a text.
#[derive(Clone, Debug)]
pub struct ParsedText {
    /// The tree, whose text is the source.
    pub tree: SyntaxNode,
    /// What is wrong, in the order of the text.
    pub problems: Vec<SyntaxProblem>,
}

/// One mistake in a text.
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub struct SyntaxProblem {
    /// The text to point at.
    pub range: TextRange,
    /// What is wrong with it.
    pub kind: ProblemKind,
}

/// What can be wrong with a text's syntax.
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum ProblemKind {
    /// A block without its `}`; the range is the block's keyword and name.
    MissingClosingBrace,
    /// A `[` without its `]`; the range is the `[`.
    MissingClosingBracket,
    /// A `(` without its `)`; the range is the `(`.
    MissingClosingParenthesis,
    /// A block's header without a `{` after it; the range is the header.
    MissingOpeningBrace,
    /// A `Ref` with neither a `:` nor a `{`; the range is its keyword and name.
    MissingRelationship,
    /// No name where one has to be; the range is what stands before the gap.
    MissingName,
    /// A column without a type; the range is its name.
    MissingColumnType,
    /// A setting or property without a value after its colon; the range is its name and colon.
    MissingValue,
    /// A note without a text; the range is its keyword and name.
    MissingNoteText,
    /// A relationship without an operator after its first side; the range is that side.
    MissingRelationshipOperator,
    /// A relationship without its second side; the range is what stands before the gap.
    MissingEndpoint,
    /// A `}` that closes no block.
    UnmatchedClosingBrace,
    /// A string, quoted name, expression or comment without its end.
    UnterminatedText,
    /// Text at the top that starts no block; the range is its first line.
    UnknownBlock,
    /// A line in a block that nothing reads.
    UnreadableLine,
    /// Text after or inside something the grammar did read.
    UnexpectedText,
}

/// Reads a whole DBML text. It always gives a tree, whatever the text holds.
#[allow(dead_code, reason = "code mode and DBML import will call it")]
pub fn parse(source: &str) -> ParsedText {
    let mut parser = Parser::new(source);
    parser.node(SyntaxKind::Root, |parser| {
        parser.read_blocks();
        parser.take_hidden_tokens_until(parser.tokens.len());
    });
    parser.problems.sort_by_key(|problem| problem.range.start());
    ParsedText {
        tree: SyntaxNode::new_root(parser.builder.finish()),
        problems: parser.problems,
    }
}

/// A token the grammar looks at, so no space, line end or comment.
#[derive(Clone, Copy, Debug)]
struct VisibleToken {
    /// Its place among all tokens.
    token_index: usize,
    kind: SyntaxKind,
    range: TextRange,
    /// The number of `Newline` tokens before it.
    line: usize,
    is_first_on_line: bool,
}

/// The last problem, which decides if the next one is news.
#[derive(Clone, Copy, Debug)]
struct ReportedProblem {
    line: usize,
    /// The parser's position when it was reported.
    position: usize,
}

struct Parser<'source> {
    tokens: Vec<Token<'source>>,
    visible_tokens: Vec<VisibleToken>,
    /// The next visible token to read.
    position: usize,
    /// How many of all tokens are in the tree.
    tokens_in_tree: usize,
    builder: GreenNodeBuilder<'static>,
    problems: Vec<SyntaxProblem>,
    last_problem: Option<ReportedProblem>,
}

fn is_comment(kind: SyntaxKind) -> bool {
    matches!(kind, SyntaxKind::LineComment | SyntaxKind::BlockComment)
}

fn visible_tokens(tokens: &[Token<'_>]) -> Vec<VisibleToken> {
    let mut visible_tokens: Vec<VisibleToken> = Vec::new();
    let mut line = 0;
    let mut offset = 0;
    for (token_index, token) in tokens.iter().enumerate() {
        let start = offset;
        offset += token.text.len();
        // Some editors put a byte order mark at the very start of a file.
        let is_byte_order_mark = token_index == 0 && token.text == "\u{feff}";
        match token.kind {
            SyntaxKind::Newline => line += 1,
            SyntaxKind::Whitespace | SyntaxKind::LineComment | SyntaxKind::BlockComment => {}
            _ if is_byte_order_mark => {}
            kind => visible_tokens.push(VisibleToken {
                token_index,
                kind,
                range: TextRange::new(text_size(start), text_size(offset)),
                line,
                is_first_on_line: visible_tokens
                    .last()
                    .is_none_or(|previous| previous.line != line),
            }),
        }
    }
    visible_tokens
}

fn text_size(offset: usize) -> TextSize {
    TextSize::from(u32::try_from(offset).unwrap_or(u32::MAX))
}

impl<'source> Parser<'source> {
    fn new(source: &'source str) -> Self {
        let tokens = lex(source);
        Parser {
            visible_tokens: visible_tokens(&tokens),
            tokens,
            position: 0,
            tokens_in_tree: 0,
            builder: GreenNodeBuilder::new(),
            problems: Vec::new(),
            last_problem: None,
        }
    }

    // Looking at the tokens.

    fn visible(&self, distance: usize) -> Option<&VisibleToken> {
        self.visible_tokens.get(self.position + distance)
    }

    /// The kind of the token `distance` after the current one.
    fn nth(&self, distance: usize) -> Option<SyntaxKind> {
        self.visible(distance).map(|token| token.kind)
    }

    /// Like `nth`, but only on the current token's line.
    fn nth_on_line(&self, distance: usize) -> Option<SyntaxKind> {
        let line = self.visible(0)?.line;
        self.visible(distance)
            .filter(|token| token.line == line)
            .map(|token| token.kind)
    }

    /// Whether nothing stands between the tokens `distance` and `distance + 1` after this one.
    fn nth_is_joined(&self, distance: usize) -> bool {
        match (self.visible(distance), self.visible(distance + 1)) {
            (Some(token), Some(next_token)) => token.range.end() == next_token.range.start(),
            _ => false,
        }
    }

    fn at(&self, kind: SyntaxKind) -> bool {
        self.nth(0) == Some(kind)
    }

    fn at_end(&self) -> bool {
        self.nth(0).is_none()
    }

    /// The current token's text when it is a bare name.
    fn word(&self) -> Option<&'source str> {
        self.nth_word(0)
    }

    /// The text of the token `distance` after the current one when it is a bare name.
    fn nth_word(&self, distance: usize) -> Option<&'source str> {
        self.visible(distance)
            .filter(|token| token.kind == SyntaxKind::Identifier)
            .and_then(|token| self.tokens.get(token.token_index))
            .map(|token| token.text)
    }

    /// Whether the current token is this keyword, in any case.
    fn at_word(&self, keyword: &str) -> bool {
        self.word()
            .is_some_and(|word| word.eq_ignore_ascii_case(keyword))
    }

    fn is_first_on_line(&self) -> bool {
        self.visible(0).is_some_and(|token| token.is_first_on_line)
    }

    /// Whether the line of the token read last holds nothing more.
    fn is_line_read(&self) -> bool {
        self.at_end() || self.is_first_on_line()
    }

    // Building the tree.

    /// Puts all tokens before `end` that are not in the tree yet into the current node.
    fn take_hidden_tokens_until(&mut self, end: usize) {
        while self.tokens_in_tree < end {
            let Some(token) = self.tokens.get(self.tokens_in_tree) else {
                return;
            };
            self.builder
                .token(DbmlLanguage::kind_to_raw(token.kind), token.text);
            self.tokens_in_tree += 1;
        }
    }

    /// The place among all tokens of the next visible one, or the end.
    fn next_token_index(&self) -> usize {
        self.visible(0)
            .map_or(self.tokens.len(), |token| token.token_index)
    }

    /// Reads the current token into the current node, with the hidden ones before it.
    fn read_token(&mut self) {
        let is_unterminated = self.at(SyntaxKind::Unterminated);
        self.read_token_as_it_is();
        if is_unterminated {
            self.report(
                ProblemKind::UnterminatedText,
                self.position.saturating_sub(1)..self.position,
            );
        }
    }

    /// `read_token` for free text, where a lone quote is no mistake.
    fn read_token_as_it_is(&mut self) {
        let Some(token_index) = self.visible(0).map(|token| token.token_index) else {
            return;
        };
        self.take_hidden_tokens_until(token_index + 1);
        self.position += 1;
    }

    /// A node inside a line: it starts at its first token and ends at its last.
    fn node(&mut self, kind: SyntaxKind, read: impl FnOnce(&mut Self)) {
        self.take_hidden_tokens_until(match kind {
            SyntaxKind::Root => 0,
            _ => self.next_token_index(),
        });
        self.builder.start_node(DbmlLanguage::kind_to_raw(kind));
        read(self);
        self.builder.finish_node();
    }

    /// A node on lines of its own: it takes along the comments right above it and what follows
    /// it on its last line, so removing the node removes them too.
    fn line_node(&mut self, kind: SyntaxKind, read: impl FnOnce(&mut Self)) {
        self.take_hidden_tokens_until(self.first_comment_above());
        self.builder.start_node(DbmlLanguage::kind_to_raw(kind));
        read(self);
        self.take_rest_of_line();
        self.builder.finish_node();
    }

    /// The place of the first comment that belongs to the node starting at the current token, or
    /// that token's place. A blank line or text on the comment's own line cuts it off.
    fn first_comment_above(&self) -> usize {
        let node_start = self.next_token_index();
        let hidden_tokens = self
            .tokens
            .get(self.tokens_in_tree..node_start)
            .unwrap_or_default();
        let own_lines_start = if self.tokens_in_tree == 0 {
            0
        } else {
            hidden_tokens
                .iter()
                .position(|token| token.kind == SyntaxKind::Newline)
                .unwrap_or(hidden_tokens.len())
        };
        let mut first_comment = node_start;
        let mut newline_count = 0;
        for (index, token) in hidden_tokens.iter().enumerate().skip(own_lines_start).rev() {
            if token.kind == SyntaxKind::Newline {
                newline_count += 1;
                if newline_count > 1 {
                    break;
                }
            } else if is_comment(token.kind) {
                first_comment = self.tokens_in_tree + index;
                newline_count = 0;
            }
        }
        first_comment
    }

    /// Takes the spaces and comments up to the line's end into the current node. The line end
    /// stays outside, with the carriage return of a Windows one.
    fn take_rest_of_line(&mut self) {
        let hidden_tokens = self
            .tokens
            .get(self.tokens_in_tree..self.next_token_index())
            .unwrap_or_default();
        let mut rest_length = hidden_tokens
            .iter()
            .position(|token| token.kind == SyntaxKind::Newline)
            .unwrap_or(hidden_tokens.len());
        let has_line_end = rest_length < hidden_tokens.len();
        let ends_with_carriage_return = hidden_tokens
            .get(..rest_length)
            .and_then(|rest| rest.last())
            .is_some_and(|token| {
                token.kind == SyntaxKind::Whitespace && token.text.ends_with('\r')
            });
        if has_line_end && ends_with_carriage_return {
            rest_length -= 1;
        }
        self.take_hidden_tokens_until(self.tokens_in_tree + rest_length);
    }

    // Mistakes.

    /// Reports what is wrong with the visible tokens in `tokens`. One mistake is one problem: it
    /// is dropped when it starts on the line of the one before it, or when nothing was read since.
    fn report(&mut self, kind: ProblemKind, tokens: Range<usize>) {
        let Some(first) = self.visible_tokens.get(tokens.start) else {
            return;
        };
        let last = self
            .visible_tokens
            .get(tokens.end.saturating_sub(1).max(tokens.start))
            .unwrap_or(first);
        if let Some(last_problem) = self.last_problem
            && (last_problem.line == first.line || last_problem.position == self.position)
        {
            return;
        }
        self.last_problem = Some(ReportedProblem {
            line: first.line,
            position: self.position,
        });
        self.problems.push(SyntaxProblem {
            range: first.range.cover(last.range),
            kind,
        });
    }

    /// Reports `kind` on the current token and those after it on its line, up to a `{`. When the
    /// first one is unterminated, reading it reports that instead.
    fn report_line(&mut self, kind: ProblemKind) {
        if self.at(SyntaxKind::Unterminated) {
            return;
        }
        let mut length = 1;
        while let Some(next_kind) = self.nth_on_line(length)
            && !matches!(next_kind, SyntaxKind::LeftBrace | SyntaxKind::RightBrace)
        {
            length += 1;
        }
        self.report(kind, self.position..self.position + length);
    }

    /// Reads the rest of the line into an `Error` node, but not a `}` that closes the block
    /// around it.
    fn read_error_line(&mut self, kind: ProblemKind) {
        self.report_line(kind);
        self.line_node(SyntaxKind::Error, |parser| {
            let mut open_brace_count = 0_usize;
            loop {
                match parser.nth(0) {
                    Some(SyntaxKind::LeftBrace) => open_brace_count += 1,
                    Some(SyntaxKind::RightBrace) => {
                        open_brace_count = open_brace_count.saturating_sub(1);
                    }
                    _ => {}
                }
                parser.read_token();
                if parser.is_line_read()
                    || (open_brace_count == 0 && parser.at(SyntaxKind::RightBrace))
                {
                    return;
                }
            }
        });
    }

    /// Reads a block of an unknown kind into an `Error` node: through its braces when it opens
    /// some, else up to the next line that starts a block.
    fn read_error_block(&mut self, kind: ProblemKind) {
        self.report_line(kind);
        self.line_node(SyntaxKind::Error, |parser| {
            loop {
                if parser.at(SyntaxKind::LeftBrace) {
                    parser.read_braces();
                    return;
                }
                parser.read_token();
                let starts_block = parser.is_first_on_line() && parser.block_keyword().is_some();
                if parser.at_end() || starts_block || parser.at(SyntaxKind::RightBrace) {
                    return;
                }
            }
        });
    }

    /// Reads from the current `{` through its `}` without looking at what is between them. Gives
    /// false when the text ends or another block starts first.
    fn read_braces(&mut self) -> bool {
        let mut open_brace_count = 0_usize;
        loop {
            match self.nth(0) {
                Some(SyntaxKind::LeftBrace) => open_brace_count += 1,
                Some(SyntaxKind::RightBrace) => {
                    open_brace_count = open_brace_count.saturating_sub(1);
                }
                _ => {}
            }
            self.read_token();
            if open_brace_count == 0 {
                return true;
            }
            if self.at_end() || self.at_named_block_header() {
                return false;
            }
        }
    }
}
