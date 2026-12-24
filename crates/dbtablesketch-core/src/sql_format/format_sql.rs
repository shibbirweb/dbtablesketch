//! The formatter: the text cut into parts (`tokens.rs`), each statement laid out (`layout.rs`)
//! and written with the parts apart as the options say.

use std::borrow::Cow;

use serde_json::{Map, json};

use super::layout::{Gap, Indentation, lay_out};
use super::options::{SqlFormatCase, SqlFormatIndent, SqlFormatOptions, SqlFormatSemicolon};
use super::sql_format_request::SqlToFormat;
use super::tokens::{FormatToken, ScriptPart, TokenKind, TokenProblem, read_script};
use super::word_kinds::{classify_words, is_routine};
use crate::import::sql::{SqlFlavor, flavor_of_dialect};
use crate::model::Dialect;
use crate::protocol::{CoreFailure, ErrorCode};
use crate::sqlite_reserved_words::holds_word;

/// Formats SQL: the same tokens in the same order, but for white space and the case of the words
/// the options name (TL-01.4). Text that cannot be cut into tokens is a `parse_error` with its
/// line and column (TL-01.5).
pub fn format_sql(request: &SqlToFormat) -> Result<String, CoreFailure> {
    let flavor = flavor_of_dialect(request.dialect);
    let parts =
        read_script(&request.text, flavor).map_err(|problem| failure_at(&request.text, problem))?;
    let mut writer = ScriptWriter {
        dialect: request.dialect,
        flavor,
        options: &request.options,
        output: String::with_capacity(request.text.len() + request.text.len() / 4),
        before: None,
    };
    for part in parts {
        writer.write_part(part);
    }
    if !writer.output.is_empty() {
        writer.output.push('\n');
    }
    Ok(writer.output)
}

/// The failure at a place in the text; the column counts characters from 1.
fn failure_at(text: &str, problem: TokenProblem) -> CoreFailure {
    let before = &text[..problem.offset];
    let line = before.matches('\n').count() + 1;
    let line_start = before.rfind('\n').map_or(0, |line_break| line_break + 1);
    let column = before[line_start..].chars().count() + 1;
    CoreFailure::with_details(
        ErrorCode::ParseError,
        format!("Line {line}, column {column}: {}", problem.message),
        Map::from_iter([
            ("line".to_string(), json!(line)),
            ("column".to_string(), json!(column)),
        ]),
    )
}

/// The part written last, as the next one's distance from it asks.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
enum PartBefore {
    Statement {
        /// Whether a delimiter ends it.
        is_ended: bool,
        /// Whether it is `IF`, `BEGIN` or `END`, which the next statement belongs to.
        is_control: bool,
    },
    ClientLine,
    Other,
}

struct ScriptWriter<'options> {
    dialect: Dialect,
    flavor: SqlFlavor,
    options: &'options SqlFormatOptions,
    output: String,
    before: Option<PartBefore>,
}

impl ScriptWriter<'_> {
    fn write_part(&mut self, part: ScriptPart<'_>) {
        match part {
            ScriptPart::CopyData(data) => {
                self.output.push_str(data);
                self.before = Some(PartBefore::Other);
            }
            ScriptPart::BatchEnd(line) => {
                if self.before.is_some() {
                    self.output.push('\n');
                }
                self.output.push_str(line);
                self.before = Some(PartBefore::Other);
            }
            ScriptPart::ClientLine(line) => {
                if self.before == Some(PartBefore::ClientLine) {
                    self.output.push('\n');
                } else {
                    self.part_from_the_last();
                }
                self.output.push_str(line);
                self.before = Some(PartBefore::ClientLine);
            }
            ScriptPart::Statement(tokens) => self.write_statement(tokens),
        }
    }

    /// Ends the last part's line and leaves the blank lines after it.
    fn part_from_the_last(&mut self) {
        if self.before.is_some() {
            for _ in 0..=self.options.blank_lines {
                self.output.push('\n');
            }
        }
    }

    fn write_statement(&mut self, mut tokens: Vec<FormatToken<'_>>) {
        if self.before.is_some() {
            let trailing = trailing_comment_count(&tokens);
            for comment in tokens.drain(..trailing) {
                self.output.push(' ');
                self.output.push_str(comment.text);
            }
        }
        let is_routine = is_routine(&tokens);
        if is_routine {
            self.write_one_statement(&mut tokens, true);
            return;
        }
        // A `;` the scan did not take for a delimiter ends a statement all the same.
        let mut rest = tokens;
        while !rest.is_empty() {
            let end = rest
                .iter()
                .position(|token| token.kind == TokenKind::Symbol && token.text == ";")
                .map_or(rest.len(), |place| place + 1);
            let mut following = rest.split_off(end);
            if let Some(last) = rest.last_mut()
                && last.kind == TokenKind::Symbol
                && last.text == ";"
            {
                last.kind = TokenKind::Delimiter;
            }
            self.write_one_statement(&mut rest, false);
            let trailing = trailing_comment_count(&following);
            for comment in following.drain(..trailing) {
                self.output.push(' ');
                self.output.push_str(comment.text);
            }
            rest = following;
        }
    }

    fn write_one_statement(&mut self, tokens: &mut Vec<FormatToken<'_>>, is_routine: bool) {
        let delimiter = tokens.pop_if(|token| token.kind == TokenKind::Delimiter);
        // Such a token is for the client program when it starts a line.
        let stays_on_line = self.before.is_some()
            && tokens.first().is_some_and(|first| {
                !first.has_line_break_before()
                    && (matches!(first.text, "\\" | ":")
                        || first.is_word("go")
                        || first.is_word("delimiter"))
            });
        let first_word = tokens.iter().find(|token| token.kind.is_code());
        let is_control = self.flavor == SqlFlavor::SqlServer
            && delimiter.is_none()
            && first_word.is_some_and(|word| holds_word("if else begin end", word.text));
        match self.before {
            _ if stays_on_line => self.output.push(' '),
            Some(PartBefore::Statement {
                is_ended: false,
                is_control: is_control_before,
            }) if is_control || is_control_before => self.output.push('\n'),
            _ => self.part_from_the_last(),
        }
        classify_words(tokens, self.dialect, is_routine);
        if is_routine {
            self.write_as_laid_out(tokens);
        } else {
            let gaps = lay_out(tokens, self.options, self.flavor == SqlFlavor::SqlServer);
            for (index, (token, gap)) in tokens.iter().zip(gaps).enumerate() {
                if index > 0 {
                    self.write_gap(gap);
                }
                self.write_token(token);
            }
        }
        if let Some(delimiter) = delimiter {
            self.write_delimiter(&delimiter, tokens.last());
        }
        self.before = Some(PartBefore::Statement {
            is_ended: delimiter.is_some(),
            is_control,
        });
    }

    /// Writes a routine with its own line breaks and indentation: its body holds statements the
    /// layout has no rules for.
    fn write_as_laid_out(&mut self, tokens: &[FormatToken<'_>]) {
        for (index, token) in tokens.iter().enumerate() {
            if index > 0 {
                let space = token.space_before;
                match space.rfind('\n') {
                    Some(last_break) => {
                        let breaks = space.matches('\n').count();
                        self.output.extend(std::iter::repeat_n('\n', breaks));
                        self.output.push_str(&space[last_break + 1..]);
                    }
                    None => self.output.push_str(space),
                }
            }
            self.write_token(token);
        }
    }

    fn write_delimiter(&mut self, delimiter: &FormatToken<'_>, last: Option<&FormatToken<'_>>) {
        let follows_line_comment = last.is_some_and(|last| last.kind == TokenKind::LineComment);
        // A line of `GO` alone would end a batch.
        let is_own_line = self.options.semicolon == SqlFormatSemicolon::OwnLine
            && !(self.flavor == SqlFlavor::SqlServer
                && last.is_some_and(|last| last.is_word("go")));
        if last.is_some() && (follows_line_comment || is_own_line) {
            self.output.push('\n');
        } else if last.is_some() && delimiter.text != ";" && delimiter.has_space_before() {
            self.output.push(' ');
        }
        self.output.push_str(delimiter.text);
    }

    fn write_gap(&mut self, gap: Gap) {
        match gap {
            Gap::Spaces(count) => self.output.extend(std::iter::repeat_n(' ', count)),
            Gap::LineBreak(Indentation { levels, columns }) => {
                self.output.push('\n');
                let step = match self.options.indent {
                    SqlFormatIndent::TwoSpaces => "  ",
                    SqlFormatIndent::FourSpaces => "    ",
                    SqlFormatIndent::EightSpaces => "        ",
                    SqlFormatIndent::Tab => "\t",
                };
                self.output.extend(std::iter::repeat_n(step, levels));
                self.output.extend(std::iter::repeat_n(' ', columns));
            }
        }
    }

    fn write_token(&mut self, token: &FormatToken<'_>) {
        let case = match token.kind {
            TokenKind::Keyword => self.options.keyword_case,
            TokenKind::DataType => self.options.type_case,
            TokenKind::Function => self.options.function_case,
            TokenKind::Identifier => self.options.identifier_case,
            _ => SqlFormatCase::AsWritten,
        };
        self.output.push_str(&in_case(token.text, case));
    }
}

/// How many comments at the start of a statement stand at the end of the line before it.
fn trailing_comment_count(tokens: &[FormatToken<'_>]) -> usize {
    let mut count = 0;
    while let Some(token) = tokens.get(count) {
        let ends_line = token.kind == TokenKind::LineComment
            || tokens
                .get(count + 1)
                .is_none_or(FormatToken::has_line_break_before);
        if !token.kind.is_comment() || token.has_line_break_before() {
            break;
        }
        count += 1;
        if ends_line {
            return count;
        }
    }
    0
}

/// The word in another case. A word with other letters than A to Z stays as written: their
/// capitals are not the same everywhere.
fn in_case(word: &str, case: SqlFormatCase) -> Cow<'_, str> {
    match case {
        SqlFormatCase::Upper if word.is_ascii() => Cow::Owned(word.to_ascii_uppercase()),
        SqlFormatCase::Lower if word.is_ascii() => Cow::Owned(word.to_ascii_lowercase()),
        _ => Cow::Borrowed(word),
    }
}
