//! The lines in a block's body. Each of these reads one line, or nothing when it cannot start
//! one there; the body then takes what is left of the line as an error.

use std::ops::Range;

use super::super::syntax_kind::SyntaxKind;
use super::{Parser, ProblemKind};

impl Parser<'_> {
    pub(super) fn read_project_line(&mut self) {
        if self.at_note() {
            self.read_note();
        } else if self.at_name() && self.nth_on_line(1) == Some(SyntaxKind::Colon) {
            self.read_property();
        }
    }

    pub(super) fn read_table_line(&mut self) {
        let opens_brace = self.nth(1) == Some(SyntaxKind::LeftBrace);
        let starts_records = matches!(
            self.nth_on_line(1),
            Some(SyntaxKind::LeftParenthesis | SyntaxKind::LeftBracket)
        );
        if self.at(SyntaxKind::Tilde) {
            self.read_partial_injection();
        } else if self.at_note() {
            self.read_note();
        } else if opens_brace && self.at_word("indexes") {
            self.read_nested_block(SyntaxKind::IndexesBlock, Self::read_index);
        } else if opens_brace && self.at_word("checks") {
            self.read_nested_block(SyntaxKind::ChecksBlock, Self::read_check);
        } else if (opens_brace || starts_records) && self.at_word("records") {
            self.line_node(SyntaxKind::Records, |parser| {
                let start = parser.position;
                parser.read_token();
                parser.read_records_after_name(start..start + 1);
            });
        } else if !self.at_name() {
            // No line of a table starts so.
        } else if self.nth_on_line(1) == Some(SyntaxKind::Colon) {
            self.read_property();
        } else if self.nth_on_line(1) == Some(SyntaxKind::LeftBrace) {
            self.read_error_block(ProblemKind::UnreadableLine);
        } else {
            self.read_column();
        }
    }

    pub(super) fn read_enum_line(&mut self) {
        if self.at_name() {
            self.line_node(SyntaxKind::EnumValue, |parser| {
                parser.read_single_name();
                parser.read_line_settings();
            });
        }
    }

    pub(super) fn read_table_group_line(&mut self) {
        if self.at_note() {
            self.read_note();
        } else if self.at_name() && self.nth_on_line(1) == Some(SyntaxKind::Colon) {
            self.read_property();
        } else if self.at_name() {
            self.line_node(SyntaxKind::GroupMember, |parser| {
                parser.read_name();
            });
        }
    }

    pub(super) fn read_relationship_line(&mut self) {
        if self.at_name() {
            self.line_node(SyntaxKind::RelationshipLine, Self::read_relationship_sides);
        }
    }

    /// Reads `posts.user_id > users.id [delete: cascade]`, from its first name on.
    pub(super) fn read_relationship_sides(&mut self) {
        let start = self.position;
        self.read_endpoint();
        let operator_start = self.position;
        if self.is_line_read() || !self.read_relationship_operator() {
            self.report(
                ProblemKind::MissingRelationshipOperator,
                start..operator_start,
            );
            return;
        }
        if self.is_line_read() || !self.read_endpoint() {
            self.report(ProblemKind::MissingEndpoint, start..self.position);
            return;
        }
        self.read_line_settings();
    }

    fn read_partial_injection(&mut self) {
        self.line_node(SyntaxKind::PartialInjection, |parser| {
            let start = parser.position;
            parser.read_token();
            if parser.is_line_read() || !parser.read_name() {
                parser.report(ProblemKind::MissingName, start..parser.position);
            }
        });
    }

    /// Reads `indexes { ... }` or `checks { ... }`.
    fn read_nested_block(&mut self, kind: SyntaxKind, read_line: fn(&mut Self)) {
        self.line_node(kind, |parser| {
            let start = parser.position;
            parser.read_token();
            parser.read_body(start..start + 1, read_line);
        });
    }

    fn read_column(&mut self) {
        self.line_node(SyntaxKind::Column, |parser| {
            let start = parser.position;
            parser.read_single_name();
            if !parser.is_line_read() && parser.at_name() {
                parser.read_column_type();
            } else if parser.is_line_read()
                || matches!(
                    parser.nth(0),
                    Some(SyntaxKind::LeftBracket | SyntaxKind::RightBrace)
                )
            {
                parser.report(ProblemKind::MissingColumnType, start..parser.position);
            }
            parser.read_line_settings();
        });
    }

    fn read_column_type(&mut self) {
        self.node(SyntaxKind::ColumnType, |parser| {
            parser.read_name();
            if !parser.is_line_read() && parser.at(SyntaxKind::LeftParenthesis) {
                parser.read_type_arguments();
            }
            while let Some(length) = parser.array_suffix_length() {
                parser.node(SyntaxKind::ArraySuffix, |parser| {
                    for _ in 0..length {
                        parser.read_token();
                    }
                });
            }
        });
    }

    /// How many tokens the array suffix here has (`[]`, `[3]`), if there is one.
    fn array_suffix_length(&self) -> Option<usize> {
        if self.is_line_read() || !self.at(SyntaxKind::LeftBracket) {
            return None;
        }
        match (self.nth_on_line(1), self.nth_on_line(2)) {
            (Some(SyntaxKind::RightBracket), _) => Some(2),
            (Some(SyntaxKind::Number), Some(SyntaxKind::RightBracket)) => Some(3),
            _ => None,
        }
    }

    /// Reads from the current `(` through its `)`, whatever is between them. Without a `)` on the
    /// line the arguments end before the settings.
    fn read_type_arguments(&mut self) {
        let closing_distance = self.closing_parenthesis_distance();
        self.node(SyntaxKind::TypeArguments, |parser| {
            let start = parser.position;
            if let Some(distance) = closing_distance {
                for _ in 0..=distance {
                    parser.read_token();
                }
                return;
            }
            parser.read_token();
            while !parser.is_line_read()
                && !matches!(
                    parser.nth(0),
                    Some(SyntaxKind::LeftBracket | SyntaxKind::RightBrace)
                )
            {
                parser.read_token();
            }
            parser.report(ProblemKind::MissingClosingParenthesis, start..start + 1);
        });
    }

    /// How far the `)` of the current `(` is, if it is on the same line.
    fn closing_parenthesis_distance(&self) -> Option<usize> {
        let mut open_count = 0_usize;
        for distance in 0.. {
            match self.nth_on_line(distance)? {
                SyntaxKind::LeftParenthesis => open_count += 1,
                SyntaxKind::RightParenthesis => {
                    open_count = open_count.saturating_sub(1);
                    if open_count == 0 {
                        return Some(distance);
                    }
                }
                _ => {}
            }
        }
        None
    }

    fn read_index(&mut self) {
        if self.at(SyntaxKind::LeftParenthesis) {
            self.line_node(SyntaxKind::Index, |parser| {
                parser.read_list(
                    SyntaxKind::RightParenthesis,
                    ProblemKind::MissingClosingParenthesis,
                    |parser| parser.read_index_part(Self::read_line_settings),
                );
                parser.read_line_settings();
            });
        } else if self.at_name() || self.at(SyntaxKind::Expression) {
            self.line_node(SyntaxKind::Index, |parser| {
                parser.read_index_part(|_| {});
                parser.read_line_settings();
            });
        }
    }

    /// Reads a column's name or an expression, then its settings with `read_part_settings`.
    fn read_index_part(&mut self, read_part_settings: fn(&mut Self)) -> bool {
        let is_expression = self.at(SyntaxKind::Expression);
        if !is_expression && !self.at_name() {
            return false;
        }
        self.node(SyntaxKind::IndexPart, |parser| {
            if is_expression {
                parser.read_token();
            } else {
                parser.read_name();
            }
            read_part_settings(parser);
        });
        true
    }

    fn read_check(&mut self) {
        if self.at(SyntaxKind::Expression) {
            self.line_node(SyntaxKind::Check, |parser| {
                parser.read_token();
                parser.read_line_settings();
            });
        }
    }

    /// Reads what follows `records` and, at the top, the table's name.
    pub(super) fn read_records_after_name(&mut self, header: Range<usize>) {
        if !self.is_line_read() && self.at(SyntaxKind::LeftParenthesis) {
            self.node(SyntaxKind::RecordColumns, |parser| {
                parser.read_list(
                    SyntaxKind::RightParenthesis,
                    ProblemKind::MissingClosingParenthesis,
                    Self::read_single_name,
                );
            });
        }
        self.read_header_settings();
        self.read_block_body(header, Self::read_record_row);
    }

    /// Reads values between commas up to the line's end; between two commas there can be none.
    fn read_record_row(&mut self) {
        if !self.at(SyntaxKind::Comma) && !self.at_value() {
            return;
        }
        self.line_node(SyntaxKind::RecordRow, |parser| {
            loop {
                let is_comma = parser.at(SyntaxKind::Comma);
                if is_comma {
                    parser.read_token();
                } else if !parser.read_value() {
                    return;
                }
                let has_more = is_comma || parser.at(SyntaxKind::Comma);
                if parser.is_line_read() || !has_more {
                    return;
                }
            }
        });
    }

    // Notes and properties.

    /// Whether a note starts here, and not a column or a table named `note`.
    fn at_note(&self) -> bool {
        self.at_word("note")
            && (self.nth_on_line(1) == Some(SyntaxKind::Colon)
                || self.nth(1) == Some(SyntaxKind::LeftBrace))
    }

    fn read_note(&mut self) {
        self.line_node(SyntaxKind::Note, |parser| {
            let header = parser.position..parser.position + 1;
            parser.read_token();
            if parser.at(SyntaxKind::Colon) {
                parser.read_token();
                parser.read_note_text(header);
            } else {
                parser.read_note_body(header);
            }
        });
    }

    /// Reads a note's text after its colon, also from the next line.
    pub(super) fn read_note_text(&mut self, header: Range<usize>) {
        if self.at_text() {
            self.read_value();
        } else {
            self.report(ProblemKind::MissingNoteText, header);
        }
    }

    /// Reads `{ '...' }`, which holds one text.
    pub(super) fn read_note_body(&mut self, header: Range<usize>) {
        let mut has_text = false;
        self.read_block_body(header.clone(), |parser| {
            if !has_text && parser.at_text() {
                parser.read_value();
                has_text = true;
            }
        });
        if !has_text {
            self.report(ProblemKind::MissingNoteText, header);
        }
    }

    fn read_property(&mut self) {
        self.line_node(SyntaxKind::Property, |parser| {
            let start = parser.position;
            parser.read_single_name();
            parser.read_token();
            if (parser.is_line_read() && !parser.at_text()) || !parser.read_value() {
                parser.report(ProblemKind::MissingValue, start..parser.position);
            }
        });
    }
}
