//! What stands inside a line: names, lists, settings, values and a relationship's parts.

use super::super::syntax_kind::SyntaxKind;
use super::{Parser, ProblemKind};

/// The settings without a value that count as one alone on a line, in a list that may never
/// close: as a column's line each would lack its type or have none a database knows.
const FLAG_SETTINGS: &[&str] = &[
    "pk",
    "primary key",
    "null",
    "not null",
    "unique",
    "increment",
];

fn is_name(kind: Option<SyntaxKind>) -> bool {
    matches!(
        kind,
        Some(SyntaxKind::Identifier | SyntaxKind::QuotedIdentifier)
    )
}

impl Parser<'_> {
    // Names.

    pub(super) fn at_name(&self) -> bool {
        is_name(self.nth(0))
    }

    /// How many tokens the dotted name has that starts `distance` after the current token, on
    /// its line; 0 when there is none.
    pub(super) fn name_length_at(&self, distance: usize) -> usize {
        if !is_name(self.nth_on_line(distance)) {
            return 0;
        }
        let mut length = 1;
        while self.nth_on_line(distance + length) == Some(SyntaxKind::Dot)
            && is_name(self.nth_on_line(distance + length + 1))
        {
            length += 2;
        }
        length
    }

    /// Reads a dotted name; false when none starts here. A dot before a `(` is left alone, for
    /// the columns of an endpoint.
    pub(super) fn read_name(&mut self) -> bool {
        let length = self.name_length_at(0);
        if length == 0 {
            return false;
        }
        let has_loose_dot = self.nth_on_line(length) == Some(SyntaxKind::Dot)
            && self.nth_on_line(length + 1) != Some(SyntaxKind::LeftParenthesis);
        self.node(SyntaxKind::Name, |parser| {
            let start = parser.position;
            for _ in 0..length {
                parser.read_token();
            }
            if has_loose_dot {
                parser.read_token();
                parser.report(ProblemKind::MissingName, start..parser.position);
            }
        });
        true
    }

    /// Reads a name of one part; false when none starts here.
    pub(super) fn read_single_name(&mut self) -> bool {
        if !self.at_name() {
            return false;
        }
        self.node(SyntaxKind::Name, Self::read_token);
        true
    }

    // Lists.

    /// Reads a list from its opening bracket through `closing`, over any number of lines.
    /// `read_item` gives false when no item starts at the current token. A list without its end
    /// stops where a line starts with something that is no item, and before any brace.
    pub(super) fn read_list(
        &mut self,
        closing: SyntaxKind,
        missing_closing: ProblemKind,
        read_item: impl Fn(&mut Self) -> bool,
    ) {
        let opening = self.position;
        self.read_token();
        let mut can_read_item = true;
        loop {
            if self.at(closing) {
                self.read_token();
                return;
            }
            if self.at(SyntaxKind::Comma) {
                self.read_token();
                can_read_item = true;
                continue;
            }
            let is_at_brace = matches!(
                self.nth(0),
                Some(SyntaxKind::LeftBrace | SyntaxKind::RightBrace)
            );
            let starts_other_block = self.at_named_block_header();
            if !is_at_brace && !starts_other_block && can_read_item && read_item(self) {
                can_read_item = false;
                continue;
            }
            if is_at_brace || starts_other_block || self.is_line_read() {
                self.report(missing_closing, opening..opening + 1);
                return;
            }
            self.read_error_in_list(closing);
            can_read_item = false;
        }
    }

    /// Reads the text up to the next comma or the list's end into an `Error` node.
    fn read_error_in_list(&mut self, closing: SyntaxKind) {
        let is_error_end = |parser: &Self| {
            parser.is_line_read()
                || parser.at(closing)
                || matches!(
                    parser.nth(0),
                    Some(SyntaxKind::Comma | SyntaxKind::LeftBrace | SyntaxKind::RightBrace)
                )
        };
        if !self.at(SyntaxKind::Unterminated) {
            self.report(
                ProblemKind::UnexpectedText,
                self.position..self.position + 1,
            );
        }
        self.node(SyntaxKind::Error, |parser| {
            parser.read_token();
            while !is_error_end(parser) {
                parser.read_token();
            }
        });
    }

    // Settings.

    /// Reads the settings after something on the same line, when there are some.
    pub(super) fn read_line_settings(&mut self) {
        if !self.is_line_read() && self.at(SyntaxKind::LeftBracket) {
            self.read_settings();
        }
    }

    pub(super) fn read_settings(&mut self) {
        self.node(SyntaxKind::Settings, |parser| {
            parser.read_list(
                SyntaxKind::RightBracket,
                ProblemKind::MissingClosingBracket,
                Self::read_setting,
            );
        });
    }

    /// Whether the line that starts here goes on with the settings: after its words comes a
    /// colon, a comma or the list's end, or it holds only a setting everybody knows (`pk`).
    /// Otherwise it is the block's next line.
    fn line_starts_setting(&self) -> bool {
        let word_count = (0..)
            .take_while(|distance| is_name(self.nth_on_line(*distance)))
            .count();
        let is_followed_as_setting = matches!(
            self.nth(word_count),
            Some(SyntaxKind::Colon | SyntaxKind::Comma | SyntaxKind::RightBracket)
        );
        is_followed_as_setting || self.line_is_flag_setting(word_count)
    }

    /// Whether the `word_count` words here are a setting without a value and end the line or the
    /// block.
    fn line_is_flag_setting(&self, word_count: usize) -> bool {
        let ends_after_words = matches!(
            self.nth_on_line(word_count),
            None | Some(SyntaxKind::RightBrace)
        );
        ends_after_words
            && FLAG_SETTINGS.iter().any(|flag_setting| {
                let flag_words = flag_setting.split(' ');
                flag_words.clone().count() == word_count
                    && flag_words.enumerate().all(|(distance, flag_word)| {
                        self.nth_word(distance)
                            .is_some_and(|word| word.eq_ignore_ascii_case(flag_word))
                    })
            })
    }

    fn read_setting(&mut self) -> bool {
        if !self.at_name() || (self.is_first_on_line() && !self.line_starts_setting()) {
            return false;
        }
        self.node(SyntaxKind::Setting, |parser| {
            let start = parser.position;
            let is_dependency = parser.at_word("dep");
            parser.node(SyntaxKind::SettingName, Self::read_words);
            if parser.is_line_read() || !parser.at(SyntaxKind::Colon) {
                return;
            }
            parser.read_token();
            let has_value = if parser.is_line_read() && !parser.at_value() {
                false
            } else if is_dependency {
                parser.read_dependency_value()
            } else {
                parser.read_value() || parser.read_relationship_value()
            };
            if !has_value {
                parser.report(ProblemKind::MissingValue, start..parser.position);
            }
        });
        true
    }

    /// Reads names up to one that is on another line or something else, at least one.
    fn read_words(&mut self) {
        self.read_token();
        while !self.is_line_read() && self.at_name() {
            self.read_token();
        }
    }

    // Values.

    /// Whether a string starts here, also one without its end.
    pub(super) fn at_text(&self) -> bool {
        matches!(
            self.nth(0),
            Some(
                SyntaxKind::SingleQuotedString
                    | SyntaxKind::MultiLineString
                    | SyntaxKind::QuotedIdentifier
                    | SyntaxKind::Unterminated
            )
        )
    }

    /// How many tokens the number here has with its signs, if there is one.
    fn number_length(&self) -> Option<usize> {
        let sign_count = (0..)
            .take_while(|distance| {
                matches!(
                    self.nth_on_line(*distance),
                    Some(SyntaxKind::Plus | SyntaxKind::Minus)
                )
            })
            .count();
        (self.nth_on_line(sign_count) == Some(SyntaxKind::Number)).then_some(sign_count + 1)
    }

    /// Whether `read_value` would read something.
    pub(super) fn at_value(&self) -> bool {
        self.at_text()
            || self.at_name()
            || matches!(
                self.nth(0),
                Some(SyntaxKind::Expression | SyntaxKind::HexColor)
            )
            || self.number_length().is_some()
    }

    /// Reads a string, an expression, a color, a number, a dotted name or words (`set null`);
    /// false when none starts here.
    pub(super) fn read_value(&mut self) -> bool {
        if !self.at_value() {
            return false;
        }
        self.node(SyntaxKind::Value, |parser| {
            if let Some(length) = parser.number_length() {
                for _ in 0..length {
                    parser.read_token();
                }
            } else if parser.at_name() && parser.nth_on_line(1) == Some(SyntaxKind::Dot) {
                parser.read_name();
            } else if parser.at(SyntaxKind::Identifier) {
                parser.read_words();
            } else {
                parser.read_token();
            }
        });
        true
    }

    /// Reads the value of a `ref` setting: `> users.id`.
    fn read_relationship_value(&mut self) -> bool {
        if self.relationship_operator_length().is_none() {
            return false;
        }
        self.node(SyntaxKind::Value, |parser| {
            let start = parser.position;
            parser.read_relationship_operator();
            if parser.is_line_read() || !parser.read_endpoint() {
                parser.report(ProblemKind::MissingEndpoint, start..parser.position);
            }
        });
        true
    }

    /// Reads the value of a `dep` setting, which the app does not use yet: `-> orders.id` or
    /// `<- orders`.
    fn read_dependency_value(&mut self) -> bool {
        let is_arrow = matches!(
            (self.nth(0), self.nth(1)),
            (Some(SyntaxKind::Minus), Some(SyntaxKind::GreaterThan))
                | (Some(SyntaxKind::LessThan), Some(SyntaxKind::Minus))
        ) && self.nth_is_joined(0);
        if !is_arrow {
            return self.read_value();
        }
        self.node(SyntaxKind::Value, |parser| {
            let start = parser.position;
            parser.node(SyntaxKind::RelationshipOperator, |parser| {
                parser.read_token();
                parser.read_token();
            });
            if parser.is_line_read() || !parser.read_endpoint() {
                parser.report(ProblemKind::MissingEndpoint, start..parser.position);
            }
        });
        true
    }

    // Relationships.

    /// How many tokens the operator here has, if there is one. Its signs stand side by side, so
    /// `? >` is none and the `?` in `> ?users.id` is not part of it.
    fn relationship_operator_length(&self) -> Option<usize> {
        let has_first_mark = self.nth(0) == Some(SyntaxKind::QuestionMark) && self.nth_is_joined(0);
        let sign_distance = usize::from(has_first_mark);
        let is_sign = matches!(
            self.nth(sign_distance),
            Some(
                SyntaxKind::LessThan
                    | SyntaxKind::GreaterThan
                    | SyntaxKind::Minus
                    | SyntaxKind::ManyToMany
            )
        );
        let has_second_mark = self.nth_is_joined(sign_distance)
            && self.nth(sign_distance + 1) == Some(SyntaxKind::QuestionMark);
        is_sign.then_some(sign_distance + 1 + usize::from(has_second_mark))
    }

    /// Reads an operator; false when none starts here.
    pub(super) fn read_relationship_operator(&mut self) -> bool {
        let Some(length) = self.relationship_operator_length() else {
            return false;
        };
        self.node(SyntaxKind::RelationshipOperator, |parser| {
            for _ in 0..length {
                parser.read_token();
            }
        });
        true
    }

    /// Reads `posts.user_id` or `posts.(user_id, country)`; false when no name starts here.
    pub(super) fn read_endpoint(&mut self) -> bool {
        if !self.at_name() {
            return false;
        }
        self.node(SyntaxKind::Endpoint, |parser| {
            parser.read_name();
            let has_column_list = !parser.is_line_read()
                && parser.at(SyntaxKind::Dot)
                && parser.nth_on_line(1) == Some(SyntaxKind::LeftParenthesis);
            if has_column_list {
                parser.read_token();
                parser.read_list(
                    SyntaxKind::RightParenthesis,
                    ProblemKind::MissingClosingParenthesis,
                    Self::read_single_name,
                );
            }
        });
        true
    }
}
