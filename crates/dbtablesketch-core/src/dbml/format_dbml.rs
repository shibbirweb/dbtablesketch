//! Lays a DBML text out as the writer does (CM-08): two spaces a level, settings and relationships
//! spaced as `write_dbml.rs` writes them and at most one blank line in a row. Only the white space
//! between tokens changes, so every comment, string and name stays as it is written. Lines stay
//! lines: only a brace begins and ends one of its own.
//!
//! A block the app does not read yet keeps the spaces inside its lines, and a front matter all of
//! its text, since the app cannot tell what they mean there.

use rowan::{NodeOrToken, TextRange};

use super::edits::{TextReplacement, line_end_of, replaced};
use super::parser::{ParsedText, parse};
use super::syntax_kind::SyntaxKind;
use super::syntax_tree::{NodeView, TokenView};

/// The spaces of one level, as the writer has them.
const INDENTATION: &str = "  ";

/// What stands between two tokens.
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
enum Gap {
    Nothing,
    Space,
    /// What is written there now.
    AsWritten,
    /// The end of a line, with an empty line after it when the text has one.
    LineEnd {
        can_be_blank: bool,
    },
}

/// The changes that lay `text` out, in text order; none when that would not read as the same text.
/// `parsed` is the text read, without a mistake.
pub fn format_dbml(text: &str, parsed: &ParsedText) -> Vec<TextReplacement> {
    let mut formatter = Formatter {
        text,
        line_end: line_end_of(text),
        replacements: Vec::new(),
        open_brackets: Vec::new(),
        previous: None,
        needs_line: false,
        is_line_started: false,
        type_argument_depth: 0,
    };
    formatter.lay_out(NodeView::new(&parsed.tree));
    formatter.end_text();
    let replacements = formatter.replacements;
    // A line of its own can make a header of what was none (`Table a { ref: x }`).
    let is_same_grammar = replacements.is_empty()
        || parse(&replaced(text, 0..text.len(), &replacements))
            .problems
            .is_empty();
    if is_same_grammar {
        replacements
    } else {
        Vec::new()
    }
}

/// A token that is no white space, with where it stands in the tree.
#[derive(Clone, Copy)]
struct PlacedToken {
    kind: SyntaxKind,
    range: TextRange,
    parent: SyntaxKind,
    /// How many parentheses of a type's arguments are open around it.
    type_argument_depth: usize,
}

struct Formatter<'text> {
    text: &'text str,
    line_end: &'static str,
    replacements: Vec<TextReplacement>,
    /// The braces, brackets and parentheses that are open.
    open_brackets: Vec<SyntaxKind>,
    previous: Option<PlacedToken>,
    /// Whether the next token is the first of a block or of a line in one.
    needs_line: bool,
    /// Whether the line of a block that is being read has a token already, so one more line of it
    /// goes on with it.
    is_line_started: bool,
    type_argument_depth: usize,
}

fn is_comment(kind: SyntaxKind) -> bool {
    matches!(kind, SyntaxKind::LineComment | SyntaxKind::BlockComment)
}

fn is_opening(kind: SyntaxKind) -> bool {
    matches!(
        kind,
        SyntaxKind::LeftBrace | SyntaxKind::LeftBracket | SyntaxKind::LeftParenthesis
    )
}

fn opening_of(kind: SyntaxKind) -> Option<SyntaxKind> {
    match kind {
        SyntaxKind::RightBrace => Some(SyntaxKind::LeftBrace),
        SyntaxKind::RightBracket => Some(SyntaxKind::LeftBracket),
        SyntaxKind::RightParenthesis => Some(SyntaxKind::LeftParenthesis),
        _ => None,
    }
}

/// Whether a block that is not read yet is the front matter, which starts with `---`.
fn is_front_matter(node: NodeView) -> bool {
    let mut tokens = node.tokens().map(|token| token.kind);
    tokens.find(|kind| !is_white_space(*kind) && !is_comment(*kind)) == Some(SyntaxKind::Minus)
}

fn is_white_space(kind: SyntaxKind) -> bool {
    matches!(kind, SyntaxKind::Whitespace | SyntaxKind::Newline)
}

impl Formatter<'_> {
    fn lay_out(&mut self, node: NodeView) {
        let kind = node.kind();
        if kind == SyntaxKind::LaterBlock {
            self.lay_out_later_block(node);
            return;
        }
        let holds_lines = matches!(kind, SyntaxKind::Root | SyntaxKind::Body);
        for element in node.elements() {
            match element {
                NodeOrToken::Token(token) => {
                    self.place(token, kind);
                    self.is_line_started &= !holds_lines;
                }
                NodeOrToken::Node(child) => {
                    if holds_lines {
                        self.needs_line = true;
                        self.is_line_started = false;
                    }
                    self.lay_out(child);
                    if holds_lines {
                        self.needs_line = false;
                        self.is_line_started = false;
                    }
                }
            }
        }
    }

    fn lay_out_later_block(&mut self, node: NodeView) {
        let open_count = self.open_brackets.len();
        let is_kept = is_front_matter(node);
        let mut is_first = true;
        for token in node.all_tokens() {
            if is_kept && !is_first && !is_white_space(token.kind) {
                self.previous = Some(PlacedToken {
                    kind: token.kind,
                    range: token.range,
                    parent: SyntaxKind::LaterBlock,
                    type_argument_depth: 0,
                });
                continue;
            }
            // In it each line starts anew, by its braces alone.
            self.is_line_started = false;
            self.place(token, SyntaxKind::LaterBlock);
            is_first &= is_white_space(token.kind);
        }
        self.open_brackets.truncate(open_count);
    }

    /// Puts the right white space before a token.
    fn place(&mut self, token: TokenView, parent: SyntaxKind) {
        if is_white_space(token.kind) {
            return;
        }
        let TokenView { kind, range, .. } = token;
        // A byte order mark is the very start of a file.
        if self.previous.is_none() && token.text == "\u{feff}" {
            return;
        }
        let is_type_argument = parent == SyntaxKind::TypeArguments;
        if is_type_argument && kind == SyntaxKind::RightParenthesis {
            self.type_argument_depth = self.type_argument_depth.saturating_sub(1);
        }
        let placed = PlacedToken {
            kind,
            range,
            parent,
            type_argument_depth: self.type_argument_depth,
        };
        if let Some(opening) = opening_of(kind) {
            let is_open = self.open_brackets.contains(&opening);
            while is_open && self.open_brackets.pop() != Some(opening) {}
        }
        let written_start = self
            .previous
            .map_or(self.start_of_text(), |previous| previous.range.end().into());
        let written_range = written_start..usize::from(range.start());
        let written = &self.text[written_range.clone()];
        let line_count = written.matches('\n').count();
        let gap = match self.previous {
            None => Gap::Nothing,
            Some(previous) => self.gap(&previous, &placed, line_count > 0),
        };
        let white_space = match gap {
            Gap::Nothing => String::new(),
            Gap::Space => " ".to_owned(),
            Gap::AsWritten => written.to_owned(),
            Gap::LineEnd { can_be_blank } => {
                let is_blank = can_be_blank && line_count > 1;
                let line_ends = self.line_end.repeat(1 + usize::from(is_blank));
                format!("{line_ends}{}", INDENTATION.repeat(self.level_of(kind)))
            }
        };
        self.replace(written_range, white_space);
        if is_opening(kind) {
            self.open_brackets.push(kind);
        }
        if is_type_argument && kind == SyntaxKind::LeftParenthesis {
            self.type_argument_depth += 1;
        }
        self.previous = Some(placed);
        self.needs_line = false;
        self.is_line_started |= !is_comment(kind);
    }

    /// The level of a line that starts with a token of this kind.
    fn level_of(&self, kind: SyntaxKind) -> usize {
        let is_in_list = matches!(
            self.open_brackets.last(),
            Some(SyntaxKind::LeftBracket | SyntaxKind::LeftParenthesis)
        );
        let begins_or_ends = kind == SyntaxKind::LeftBrace || opening_of(kind).is_some();
        let goes_on = self.is_line_started && !is_in_list && !begins_or_ends;
        self.open_brackets.len() + usize::from(goes_on)
    }

    fn gap(&self, previous: &PlacedToken, token: &PlacedToken, has_line_end: bool) -> Gap {
        let is_of_body = token.parent == SyntaxKind::Body;
        let opens_body = is_of_body && token.kind == SyntaxKind::LeftBrace;
        let closes_body = is_of_body && token.kind == SyntaxKind::RightBrace;
        if opens_body && previous.kind != SyntaxKind::LineComment {
            return Gap::Space;
        }
        if self.needs_line || closes_body || has_line_end {
            let is_in_block = matches!(
                self.open_brackets.last(),
                None | Some(SyntaxKind::LeftBrace)
            );
            let is_at_brace = previous.kind == SyntaxKind::LeftBrace
                || matches!(token.kind, SyntaxKind::LeftBrace | SyntaxKind::RightBrace);
            return Gap::LineEnd {
                can_be_blank: is_in_block && !is_at_brace,
            };
        }
        if token.parent == SyntaxKind::LaterBlock {
            return Gap::AsWritten;
        }
        gap_in_line(previous, token)
    }

    fn start_of_text(&self) -> usize {
        self.text.len() - self.text.trim_start_matches('\u{feff}').len()
    }

    /// The text ends with one line end, and is empty when it holds nothing.
    fn end_text(&mut self) {
        let (start, ending) = match self.previous {
            Some(previous) => (previous.range.end().into(), self.line_end),
            None => (self.start_of_text(), ""),
        };
        self.replace(start..self.text.len(), ending.to_owned());
    }

    fn replace(&mut self, range: std::ops::Range<usize>, insert: String) {
        if self.text[range.clone()] != insert {
            self.replacements.push(TextReplacement { range, insert });
        }
    }
}

/// What stands between two tokens of one line, as the writer has it.
fn gap_in_line(previous: &PlacedToken, token: &PlacedToken) -> Gap {
    let are_both = |parent: SyntaxKind| previous.parent == parent && token.parent == parent;
    if are_both(SyntaxKind::TypeArguments) {
        // The spaces in an argument are part of it (`255 CHAR`), those around it are not.
        let is_edge = matches!(
            previous.kind,
            SyntaxKind::Comma | SyntaxKind::LeftParenthesis
        ) || token.kind == SyntaxKind::Comma
            || (token.kind == SyntaxKind::RightParenthesis && token.type_argument_depth == 0);
        // The first parenthesis stands outside of itself.
        let is_nested = previous.type_argument_depth > 1
            || token.type_argument_depth > 1
            || (previous.type_argument_depth == 1 && previous.kind == SyntaxKind::LeftParenthesis);
        if !is_edge || is_nested || is_comment(previous.kind) || is_comment(token.kind) {
            return Gap::AsWritten;
        }
    }
    if is_comment(previous.kind) || is_comment(token.kind) {
        return Gap::Space;
    }
    let is_sign = matches!(previous.kind, SyntaxKind::Plus | SyntaxKind::Minus);
    let stands_close = matches!(
        previous.kind,
        SyntaxKind::Dot | SyntaxKind::LeftBracket | SyntaxKind::LeftParenthesis | SyntaxKind::Tilde
    ) || matches!(
        token.kind,
        SyntaxKind::Dot
            | SyntaxKind::Comma
            | SyntaxKind::Colon
            | SyntaxKind::RightBracket
            | SyntaxKind::RightParenthesis
    ) || are_both(SyntaxKind::RelationshipOperator)
        || (is_sign && are_both(SyntaxKind::Value));
    // What opens behind the word it belongs to: `varchar(`, `int[`, `Records users(`. In a table
    // the columns stand behind the keyword.
    let opens_close = match (token.kind, token.parent) {
        (SyntaxKind::LeftBracket, SyntaxKind::ArraySuffix)
        | (SyntaxKind::LeftParenthesis, SyntaxKind::TypeArguments) => true,
        (SyntaxKind::LeftParenthesis, SyntaxKind::RecordColumns) => {
            previous.parent == SyntaxKind::Name
        }
        _ => false,
    };
    if stands_close || opens_close {
        Gap::Nothing
    } else {
        Gap::Space
    }
}
