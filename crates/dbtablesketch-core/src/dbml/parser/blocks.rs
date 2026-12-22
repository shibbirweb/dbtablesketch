//! The blocks at the top of a text, their headers and their bodies.

use std::ops::Range;

use super::super::syntax_kind::SyntaxKind;
use super::{Parser, ProblemKind};

/// The blocks a text can have at the top, by the word they start with.
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub(super) enum BlockKeyword {
    Project,
    Table,
    Enum,
    Relationship,
    TableGroup,
    Note,
    Records,
    /// `Dep`, which the app does not read yet; it can stand without a name, as `Ref` can.
    Dependency,
    /// Any other block the app does not read yet.
    Later,
}

const BLOCK_KEYWORDS: &[(&str, BlockKeyword)] = &[
    ("Project", BlockKeyword::Project),
    ("Table", BlockKeyword::Table),
    ("Enum", BlockKeyword::Enum),
    ("Ref", BlockKeyword::Relationship),
    ("TableGroup", BlockKeyword::TableGroup),
    ("Note", BlockKeyword::Note),
    ("Records", BlockKeyword::Records),
    ("Dep", BlockKeyword::Dependency),
    ("Dependency", BlockKeyword::Dependency),
    ("TablePartial", BlockKeyword::Later),
    ("DiagramView", BlockKeyword::Later),
    ("Metadata", BlockKeyword::Later),
    ("use", BlockKeyword::Later),
    ("reuse", BlockKeyword::Later),
    ("import", BlockKeyword::Later),
];

/// The names of the blocks as DBML writes them, without the words that import other files.
pub fn block_names() -> impl Iterator<Item = &'static str> {
    BLOCK_KEYWORDS
        .iter()
        .map(|(keyword, _)| *keyword)
        .filter(|keyword| keyword.starts_with(|first: char| first.is_ascii_uppercase()))
}

impl Parser<'_> {
    /// The block the current word starts at the top of a text.
    pub(super) fn block_keyword(&self) -> Option<BlockKeyword> {
        let word = self.word()?;
        BLOCK_KEYWORDS
            .iter()
            .find(|(keyword, _)| keyword.eq_ignore_ascii_case(word))
            .map(|(_, block_keyword)| *block_keyword)
    }

    /// Whether the line that starts here is the header of a block at the top, so a body that is
    /// still open lacks its `}`. A column can be named like a keyword, so the line needs what
    /// only a header has.
    fn at_block_header(&self) -> bool {
        if self.at_named_block_header() {
            return true;
        }
        let can_be_nameless = matches!(
            self.block_keyword(),
            Some(BlockKeyword::Relationship | BlockKeyword::Dependency)
        );
        can_be_nameless
            && self.is_first_on_line()
            && matches!(
                self.nth_on_line(1 + self.name_length_at(1)),
                Some(SyntaxKind::Colon | SyntaxKind::LeftBrace)
            )
    }

    /// Whether a line starts here with a block's keyword and a name, and opens a brace.
    pub(super) fn at_named_block_header(&self) -> bool {
        self.is_first_on_line()
            && self.block_keyword().is_some()
            && self.name_length_at(1) > 0
            && (2..)
                .map_while(|distance| self.nth_on_line(distance))
                .any(|kind| kind == SyntaxKind::LeftBrace)
    }

    pub(super) fn read_blocks(&mut self) {
        if self.at_front_matter() {
            self.read_front_matter();
        }
        while !self.at_end() {
            match self.block_keyword() {
                Some(BlockKeyword::Project) => self.read_project(),
                Some(BlockKeyword::Table) => self.read_table(),
                Some(BlockKeyword::Enum) => self.read_enum(),
                Some(BlockKeyword::Relationship) => self.read_relationship(),
                Some(BlockKeyword::TableGroup) => self.read_table_group(),
                Some(BlockKeyword::Note) => self.read_sticky_note(),
                Some(BlockKeyword::Records) => self.read_records_at_the_top(),
                Some(BlockKeyword::Dependency | BlockKeyword::Later) => self.read_later_block(),
                None if self.at(SyntaxKind::RightBrace) => {
                    self.report(
                        ProblemKind::UnmatchedClosingBrace,
                        self.position..self.position + 1,
                    );
                    self.line_node(SyntaxKind::Error, Self::read_token);
                }
                None if self.is_first_on_line() => {
                    self.read_error_block(ProblemKind::UnknownBlock);
                }
                None => self.read_error_line(ProblemKind::UnexpectedText),
            }
        }
    }

    fn read_project(&mut self) {
        self.line_node(SyntaxKind::Project, |parser| {
            let start = parser.position;
            parser.read_token();
            if !parser.is_line_read() {
                parser.read_name();
            }
            let header = start..parser.position;
            parser.read_header_settings();
            parser.read_block_body(header, Self::read_project_line);
        });
    }

    fn read_table(&mut self) {
        self.line_node(SyntaxKind::Table, |parser| {
            let header = parser.read_keyword_and_name();
            if !parser.is_line_read() && parser.at_word("as") {
                parser.node(SyntaxKind::Alias, |parser| {
                    let alias_start = parser.position;
                    parser.read_token();
                    if parser.is_line_read() || !parser.read_single_name() {
                        parser.report(ProblemKind::MissingName, alias_start..parser.position);
                    }
                });
            }
            parser.read_header_settings();
            parser.read_block_body(header, Self::read_table_line);
        });
    }

    fn read_enum(&mut self) {
        self.line_node(SyntaxKind::Enum, |parser| {
            let header = parser.read_keyword_and_name();
            parser.read_header_settings();
            parser.read_block_body(header, Self::read_enum_line);
        });
    }

    fn read_table_group(&mut self) {
        self.line_node(SyntaxKind::TableGroup, |parser| {
            let header = parser.read_keyword_and_name();
            parser.read_header_settings();
            parser.read_block_body(header, Self::read_table_group_line);
        });
    }

    fn read_sticky_note(&mut self) {
        self.line_node(SyntaxKind::StickyNote, |parser| {
            let header = parser.read_keyword_and_name();
            parser.read_header_settings();
            if !parser.is_line_read() && parser.at(SyntaxKind::Colon) {
                parser.read_token();
                parser.read_note_text(header);
            } else {
                parser.read_note_body(header);
            }
        });
    }

    fn read_records_at_the_top(&mut self) {
        self.line_node(SyntaxKind::Records, |parser| {
            let header = parser.read_keyword_and_name();
            parser.read_records_after_name(header);
        });
    }

    fn read_relationship(&mut self) {
        self.line_node(SyntaxKind::Relationship, |parser| {
            let start = parser.position;
            parser.read_token();
            if !parser.is_line_read() {
                parser.read_name();
            }
            let header = start..parser.position;
            parser.read_header_settings();
            if parser.at(SyntaxKind::LeftBrace) {
                parser.read_body(header, Self::read_relationship_line);
            } else if !parser.is_line_read() && parser.at(SyntaxKind::Colon) {
                parser.read_token();
                if parser.is_line_read() || !parser.at_name() {
                    parser.report(ProblemKind::MissingEndpoint, start..parser.position);
                } else {
                    parser.node(SyntaxKind::RelationshipLine, Self::read_relationship_sides);
                }
            } else {
                parser.report(ProblemKind::MissingRelationship, header);
            }
        });
    }

    /// Reads a block's keyword and the name it has to have, and gives where they stand.
    fn read_keyword_and_name(&mut self) -> Range<usize> {
        let start = self.position;
        self.read_token();
        if self.is_line_read() || !self.read_name() {
            self.report(ProblemKind::MissingName, start..self.position);
        }
        start..self.position
    }

    /// Reads the settings between a header's name and its brace, when it has some.
    pub(super) fn read_header_settings(&mut self) {
        if self.at(SyntaxKind::LeftBracket) {
            self.read_settings();
        }
    }

    /// Reads the rest of a header and the body, a line at a time with `read_line`. Without the
    /// `{` the lines after the header are still the block's, unless they are another block's.
    pub(super) fn read_block_body(
        &mut self,
        header: Range<usize>,
        read_line: impl FnMut(&mut Self),
    ) {
        if !self.at(SyntaxKind::LeftBrace) && !self.is_line_read() {
            self.report_line(ProblemKind::UnexpectedText);
            self.node(SyntaxKind::Error, |parser| {
                while !parser.is_line_read()
                    && !matches!(
                        parser.nth(0),
                        Some(SyntaxKind::LeftBrace | SyntaxKind::RightBrace)
                    )
                {
                    parser.read_token();
                }
            });
        }
        if !self.at(SyntaxKind::LeftBrace) {
            self.report(ProblemKind::MissingOpeningBrace, header.clone());
            let starts_other_block =
                self.at_block_header() || self.block_keyword() == Some(BlockKeyword::Later);
            if self.at_end() || starts_other_block {
                return;
            }
        }
        self.read_body(header, read_line);
    }

    /// Reads a body from its `{` through its `}`, a line at a time with `read_line`. `header` is
    /// what to point at when the `}` is missing.
    pub(super) fn read_body(&mut self, header: Range<usize>, mut read_line: impl FnMut(&mut Self)) {
        self.node(SyntaxKind::Body, |parser| {
            if parser.at(SyntaxKind::LeftBrace) {
                parser.read_token();
            }
            loop {
                if parser.at(SyntaxKind::RightBrace) {
                    parser.read_token();
                    return;
                }
                if parser.at_end() || parser.at_block_header() {
                    parser.report(ProblemKind::MissingClosingBrace, header);
                    parser.take_rest_of_line();
                    return;
                }
                let line_start = parser.position;
                read_line(parser);
                if parser.position == line_start {
                    parser.read_error_line(ProblemKind::UnreadableLine);
                } else if !parser.is_line_read() && !parser.at(SyntaxKind::RightBrace) {
                    parser.read_error_line(ProblemKind::UnexpectedText);
                }
            }
        });
    }

    /// Reads a construct the app does not know yet: its line, and its braces when it opens some.
    fn read_later_block(&mut self) {
        self.line_node(SyntaxKind::LaterBlock, |parser| {
            let start = parser.position;
            parser.read_token();
            while !parser.is_line_read() && !parser.at(SyntaxKind::LeftBrace) {
                if parser.at(SyntaxKind::LeftBracket) {
                    parser.read_settings();
                } else {
                    parser.read_token();
                }
            }
            if parser.at(SyntaxKind::LeftBrace) {
                let header = start..parser.position;
                if !parser.read_braces() {
                    parser.report(ProblemKind::MissingClosingBrace, header);
                    return;
                }
            }
            while !parser.is_line_read() {
                parser.read_token();
            }
        });
    }

    /// Whether `---` stands alone on a line `distance` tokens after this one.
    fn is_front_matter_fence(&self, distance: usize) -> bool {
        self.visible(distance)
            .is_some_and(|token| token.is_first_on_line)
            && (distance..distance + 3).all(|place| self.nth(place) == Some(SyntaxKind::Minus))
            && self.nth_is_joined(distance)
            && self.nth_is_joined(distance + 1)
            && self
                .visible(distance + 3)
                .is_none_or(|token| token.is_first_on_line)
    }

    /// Whether the text starts with a front matter that has its closing `---`.
    fn at_front_matter(&self) -> bool {
        self.position == 0
            && self.is_front_matter_fence(0)
            && (3..self.visible_tokens.len()).any(|distance| self.is_front_matter_fence(distance))
    }

    fn read_front_matter(&mut self) {
        self.line_node(SyntaxKind::LaterBlock, |parser| {
            for _ in 0..3 {
                parser.read_token_as_it_is();
            }
            while !parser.at_end() && !parser.is_front_matter_fence(0) {
                parser.read_token_as_it_is();
            }
            for _ in 0..3 {
                parser.read_token_as_it_is();
            }
        });
    }
}
