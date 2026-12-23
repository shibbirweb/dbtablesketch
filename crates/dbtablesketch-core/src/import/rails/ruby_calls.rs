//! A Rails `schema.rb` as the list of calls it makes (`ruby-calls.ts` in the TypeScript core):
//! each with its arguments, its block and its lines. A value that is not written out is
//! [`RubyValue::Unknown`] with its source, Ruby that is no plain call (a constant, an `if` with its
//! `end`) is one call named by its first word, and text whose shape cannot be followed is refused
//! with its place (IM-10.7).

use serde::Serialize;

use super::ruby_tokens::{
    PassedToken, RubyPlaceCursor, RubyToken, RubyTokenKind, RubyTokenReader, ruby_failure,
};
use crate::protocol::CoreFailure;

/// A value of a call.
#[derive(Debug, Clone, PartialEq, Eq, Serialize)]
#[serde(tag = "kind", rename_all = "snake_case")]
pub enum RubyValue {
    /// A text in any form.
    Text {
        /// What it says.
        value: String,
    },
    /// `:uuid`.
    Symbol {
        /// Its name.
        value: String,
    },
    /// A number.
    Number {
        /// As written: `1.50` stays `1.50`.
        value: String,
    },
    /// `true` or `false`.
    Boolean {
        /// Which one.
        value: bool,
    },
    /// `nil`.
    Nil,
    /// `[...]`.
    List {
        /// Its values; pairs without braces are its last.
        values: Vec<RubyValue>,
    },
    /// `{ key: value }`.
    Pairs {
        /// In order.
        pairs: Vec<RubyPair>,
    },
    /// `-> { "now()" }`.
    Lambda {
        /// The text it gives.
        text: String,
    },
    /// Anything else.
    Unknown {
        /// As written.
        source: String,
    },
}

/// A value with its key.
#[derive(Debug, Clone, PartialEq, Eq, Serialize)]
pub struct RubyPair {
    /// The key, without colons and quotes.
    pub key: String,
    /// The value.
    pub value: RubyValue,
}

/// The block of a call.
#[derive(Debug, Clone, PartialEq, Eq, Serialize)]
pub struct RubyBlock {
    /// The first name between the `|`, such as `t`.
    pub parameter: Option<String>,
    /// The calls in it.
    pub calls: Vec<RubyCall>,
}

/// One call, or other Ruby named by its first word.
#[derive(Debug, Clone, PartialEq, Eq, Serialize)]
pub struct RubyCall {
    /// The word before the dot.
    pub receiver: Option<String>,
    /// The method's name.
    pub name: String,
    /// The values without a key.
    pub arguments: Vec<RubyValue>,
    /// The values with a key, in order.
    pub options: Vec<RubyPair>,
    /// Its block.
    pub block: Option<RubyBlock>,
    /// The line its first word is on, from 1.
    pub line: u64,
    /// The column of its first word, from 1, in UTF-16 units.
    pub column: u64,
    /// The line it ends on, its block and its heredocs included.
    pub last_line: u64,
}

/// How deep blocks and brackets may stand in each other before the input is refused.
const DEEPEST_NESTING: usize = 100;

/// Words that open something an `end` closes wherever they stand.
const WORDS_WITH_END: [&str; 6] = ["begin", "case", "class", "def", "module", "for"];
/// Words that take an `end` where a value or a statement starts, and none after one.
const CONDITION_WORDS: [&str; 4] = ["if", "unless", "while", "until"];
/// Of all these, the ones whose line can have a `do` that takes no `end` of its own.
const LOOP_WORDS: [&str; 3] = ["while", "until", "for"];
/// Words after which a new value or statement starts.
const WORDS_BEFORE_VALUE: [&str; 8] =
    ["and", "do", "else", "ensure", "not", "or", "return", "then"];
/// Words that follow a finished value or call, so none is an argument; the condition words are
/// others.
const WORDS_AFTER_VALUE: [&str; 6] = ["and", "do", "end", "or", "rescue", "then"];
const CLOSING_MARKS: [&str; 3] = [")", "]", "}"];

/// The bracket that closes `opening`, if it is one that opens.
fn closing_of(opening: &str) -> Option<&'static str> {
    match opening {
        "(" => Some(")"),
        "[" => Some("]"),
        "{" => Some("}"),
        _ => None,
    }
}

/// Something open in Ruby that is not read.
#[derive(Debug, Clone, Copy)]
struct Opening<'text> {
    /// The word or bracket as written.
    written: &'text str,
    start: usize,
    /// What closes it: `end` or a bracket.
    closing: &'static str,
    /// Whether a `do` on its line belongs to it (`while x do`).
    awaits_do: bool,
}

/// Where a value ends, besides at a closing bracket or an `end` that is not its own.
#[derive(Debug, Clone, Copy)]
struct ValueEnd {
    /// In brackets a value goes on over line ends and nothing follows it but a comma.
    is_in_brackets: bool,
    /// Whether `=>` ends it, being a key.
    ends_at_arrow: bool,
}

/// The values of a call or of brackets.
#[derive(Debug, Default)]
struct CallValues {
    arguments: Vec<RubyValue>,
    options: Vec<RubyPair>,
}

/// A call without its place.
struct CallParts {
    receiver: Option<String>,
    name: String,
    values: CallValues,
    block: Option<RubyBlock>,
}

/// What the reader looks at next: a token's kind, its text and its place.
#[derive(Debug, Clone, Copy)]
struct UpcomingToken<'text> {
    kind: RubyTokenKind,
    written: &'text str,
    start: usize,
}

impl UpcomingToken<'_> {
    fn is_mark(self, mark: &str) -> bool {
        self.kind == RubyTokenKind::Mark && self.written == mark
    }

    fn is_word(self, word: &str) -> bool {
        self.kind == RubyTokenKind::Name && self.written == word
    }

    fn is_word_of(self, words: &[&str]) -> bool {
        self.kind == RubyTokenKind::Name && words.contains(&self.written)
    }

    fn is_line_end(self) -> bool {
        matches!(self.kind, RubyTokenKind::LineEnd | RubyTokenKind::InputEnd)
    }

    fn is_closing(self) -> bool {
        (self.kind == RubyTokenKind::Mark && CLOSING_MARKS.contains(&self.written))
            || self.is_word("end")
    }

    /// Whether it makes the call before it depend on something.
    fn is_condition(self) -> bool {
        self.is_word_of(&CONDITION_WORDS) || self.is_word("rescue")
    }
}

/// Whether the token can end a value, so an `if` after it is a condition on it.
fn ends_value(token: Option<PassedToken<'_>>) -> bool {
    token.is_some_and(|token| match token.kind {
        RubyTokenKind::Mark => token.is_mark_of(&CLOSING_MARKS),
        RubyTokenKind::Name => !WORDS_BEFORE_VALUE.contains(&token.written),
        RubyTokenKind::Key | RubyTokenKind::LineEnd => false,
        _ => true,
    })
}

/// Reads the calls of the input; fails with `parse_error` (`line` and `column` in its details).
pub fn read_ruby_calls(input: &str) -> Result<Vec<RubyCall>, CoreFailure> {
    RubyCallReader::new(input.strip_prefix('\u{feff}').unwrap_or(input)).read_all()
}

struct RubyCallReader<'text> {
    text: &'text str,
    tokens: RubyTokenReader<'text>,
    /// The next token, once looked at.
    upcoming: Option<RubyToken<'text>>,
    /// The last token taken, line ends included.
    previous: Option<PassedToken<'text>>,
    /// Where the last token taken ends, line ends left out.
    last_end: usize,
    depth: usize,
    starts: RubyPlaceCursor<'text>,
    ends: RubyPlaceCursor<'text>,
    /// The first `do` whose `end` stands further left than its own line: that `end` was meant for
    /// a block around it, so this is the `do` that lacks one.
    misaligned_do: Option<usize>,
}

impl<'text> RubyCallReader<'text> {
    fn new(text: &'text str) -> Self {
        Self {
            text,
            tokens: RubyTokenReader::new(text),
            upcoming: None,
            previous: None,
            last_end: 0,
            depth: 0,
            starts: RubyPlaceCursor::new(text),
            ends: RubyPlaceCursor::new(text),
            misaligned_do: None,
        }
    }

    fn read_all(mut self) -> Result<Vec<RubyCall>, CoreFailure> {
        let calls = self.read_statements()?;
        let after = self.peek()?;
        if after.kind != RubyTokenKind::InputEnd {
            let subject = format!("The `{}`", after.written);
            return Err(ruby_failure(
                self.text,
                after.start,
                &subject,
                "closes nothing",
            ));
        }
        Ok(calls)
    }

    fn peek(&mut self) -> Result<UpcomingToken<'text>, CoreFailure> {
        let token = match self.upcoming.take() {
            Some(token) => token,
            None => self.tokens.next_token()?,
        };
        let upcoming = UpcomingToken {
            kind: token.kind,
            written: &self.text[token.start..token.end],
            start: token.start,
        };
        self.upcoming = Some(token);
        Ok(upcoming)
    }

    fn take(&mut self) -> Result<RubyToken<'text>, CoreFailure> {
        let token = match self.upcoming.take() {
            Some(token) => token,
            None => self.tokens.next_token()?,
        };
        self.previous = Some(PassedToken {
            kind: token.kind,
            written: &self.text[token.start..token.end],
        });
        if !matches!(token.kind, RubyTokenKind::LineEnd | RubyTokenKind::InputEnd) {
            self.last_end = token.end;
        }
        Ok(token)
    }

    /// Takes the next token when it is the mark.
    fn take_mark(&mut self, mark: &str) -> Result<bool, CoreFailure> {
        let is_next = self.peek()?.is_mark(mark);
        if is_next {
            self.take()?;
        }
        Ok(is_next)
    }

    fn skip_line_ends(&mut self) -> Result<(), CoreFailure> {
        while self.peek()?.kind == RubyTokenKind::LineEnd {
            self.take()?;
        }
        Ok(())
    }

    fn check_depth(&self, depth: usize, start: usize) -> Result<(), CoreFailure> {
        if depth > DEEPEST_NESTING {
            let problem = format!("is nested more than {DEEPEST_NESTING} levels deep");
            return Err(ruby_failure(self.text, start, "The code", &problem));
        }
        Ok(())
    }

    fn unclosed(&self, written: &str, start: usize, closing: &str) -> CoreFailure {
        if closing != "end" {
            return ruby_failure(
                self.text,
                start,
                &format!("The `{written}`"),
                "is never closed",
            );
        }
        let (word, word_start) = self
            .misaligned_do
            .map_or((written, start), |misaligned| ("do", misaligned));
        ruby_failure(
            self.text,
            word_start,
            &format!("The `{word}`"),
            "has no `end`",
        )
    }

    /// Reads statements up to the input's end or whatever closes the block around them.
    fn read_statements(&mut self) -> Result<Vec<RubyCall>, CoreFailure> {
        let mut calls = Vec::new();
        loop {
            self.skip_line_ends()?;
            let token = self.peek()?;
            if token.kind == RubyTokenKind::InputEnd || token.is_closing() {
                return Ok(calls);
            }
            calls.push(self.read_statement(token)?);
        }
    }

    fn read_statement(&mut self, first: UpcomingToken<'text>) -> Result<RubyCall, CoreFailure> {
        let place = self.starts.place_of(first.start);
        let mut parts = self.read_call_parts(first, place.indentation)?;
        if parts.is_some() && self.peek()?.is_condition() {
            self.skip_ruby(None, Vec::new())?;
        }
        let after = self.peek()?;
        if !after.is_line_end() && !after.is_closing() {
            parts = None;
        }
        let parts = match parts {
            Some(parts) => parts,
            None => {
                self.skip_ruby(None, Vec::new())?;
                CallParts {
                    receiver: None,
                    name: first.written.to_owned(),
                    values: CallValues::default(),
                    block: None,
                }
            }
        };
        let last_offset = self.last_end.max(self.tokens.last_heredoc_end);
        Ok(RubyCall {
            receiver: parts.receiver,
            name: parts.name,
            arguments: parts.values.arguments,
            options: parts.values.options,
            block: parts.block,
            line: place.line,
            column: place.column,
            last_line: self.ends.place_of(last_offset).line,
        })
    }

    /// Reads a call up to the end of its block; `None` at the first thing no plain call has.
    fn read_call_parts(
        &mut self,
        first: UpcomingToken<'text>,
        indentation: usize,
    ) -> Result<Option<CallParts>, CoreFailure> {
        if first.kind != RubyTokenKind::Name
            || first.is_word_of(&WORDS_WITH_END)
            || first.is_word_of(&CONDITION_WORDS)
            || first.is_word_of(&WORDS_AFTER_VALUE)
            || first.is_word_of(&WORDS_BEFORE_VALUE)
        {
            return Ok(None);
        }
        self.take()?;
        let mut name = first.written;
        let mut receiver = None;
        // The version of `ActiveRecord::Schema[8.1]` says nothing the schema needs.
        let has_index = self.is_adjacent_mark("[")?;
        if has_index {
            self.read_brackets("]")?;
        }
        if self.take_mark(".")? || self.take_mark("&.")? {
            let method = self.peek()?;
            if method.kind != RubyTokenKind::Name {
                return Ok(None);
            }
            self.take()?;
            receiver = Some(first.written.to_owned());
            name = method.written;
        } else if has_index {
            return Ok(None);
        }
        let is_in_parentheses = self.is_adjacent_mark("(")?;
        let values = if is_in_parentheses {
            self.read_brackets(")")?
        } else if self.starts_argument()? {
            self.read_arguments()?
        } else {
            CallValues::default()
        };
        let has_bare_arguments =
            !is_in_parentheses && !(values.arguments.is_empty() && values.options.is_empty());
        let opening = self.peek()?;
        let has_block = opening.is_word("do") || (opening.is_mark("{") && !has_bare_arguments);
        let block = if has_block {
            Some(self.read_block(opening, indentation)?)
        } else {
            None
        };
        Ok(Some(CallParts {
            receiver,
            name: name.to_owned(),
            values,
            block,
        }))
    }

    /// Whether the mark comes next without a space, as an index or a call's parentheses do.
    fn is_adjacent_mark(&mut self, mark: &str) -> Result<bool, CoreFailure> {
        let token = self.peek()?;
        Ok(token.is_mark(mark) && token.start == self.last_end)
    }

    fn starts_argument(&mut self) -> Result<bool, CoreFailure> {
        let token = self.peek()?;
        Ok(match token.kind {
            RubyTokenKind::LineEnd | RubyTokenKind::InputEnd => false,
            RubyTokenKind::Name => {
                !token.is_word_of(&CONDITION_WORDS) && !token.is_word_of(&WORDS_AFTER_VALUE)
            }
            RubyTokenKind::Mark => {
                matches!(token.written, "->" | "(")
                    || (token.is_mark("[") && token.start != self.last_end)
            }
            _ => true,
        })
    }

    /// Reads the block whose `do` or `{` comes next.
    fn read_block(
        &mut self,
        opening: UpcomingToken<'text>,
        indentation: usize,
    ) -> Result<RubyBlock, CoreFailure> {
        self.take()?;
        self.depth += 1;
        self.check_depth(self.depth, opening.start)?;
        let mut parameter = None;
        if !self.take_mark("||")? && self.take_mark("|")? {
            while !self.peek()?.is_line_end() && !self.take_mark("|")? {
                let token = self.take()?;
                if token.kind == RubyTokenKind::Name && parameter.is_none() {
                    parameter = Some(self.text[token.start..token.end].to_owned());
                }
            }
        }
        let calls = self.read_statements()?;
        let closing = self.peek()?;
        let is_do = opening.is_word("do");
        let is_closed = if is_do {
            closing.is_word("end")
        } else {
            closing.is_mark("}")
        };
        if !is_closed {
            let expected = if is_do { "end" } else { "}" };
            return Err(self.unclosed(opening.written, opening.start, expected));
        }
        if is_do && self.starts.place_of(closing.start).indentation < indentation {
            self.misaligned_do.get_or_insert(opening.start);
        }
        self.take()?;
        self.depth -= 1;
        Ok(RubyBlock { parameter, calls })
    }

    /// Reads values between commas up to the end of the statement.
    fn read_arguments(&mut self) -> Result<CallValues, CoreFailure> {
        let mut values = CallValues::default();
        loop {
            self.read_argument(&mut values, false)?;
            if !self.take_mark(",")? {
                return Ok(values);
            }
        }
    }

    /// Reads the brackets that come next, with the values between their commas, up to `closing`.
    fn read_brackets(&mut self, closing: &str) -> Result<CallValues, CoreFailure> {
        let opening = self.peek()?;
        self.take()?;
        self.depth += 1;
        self.check_depth(self.depth, opening.start)?;
        let mut values = CallValues::default();
        self.skip_line_ends()?;
        while !self.take_mark(closing)? {
            self.read_argument(&mut values, true)?;
            self.skip_line_ends()?;
            if self.take_mark(",")? {
                self.skip_line_ends()?;
            } else if !self.peek()?.is_mark(closing) {
                return Err(self.unclosed(opening.written, opening.start, closing));
            }
        }
        self.depth -= 1;
        Ok(values)
    }

    /// Reads one value, or one `key: value` or `:key => value`, into the values.
    fn read_argument(
        &mut self,
        values: &mut CallValues,
        is_in_brackets: bool,
    ) -> Result<(), CoreFailure> {
        let option_end = ValueEnd {
            is_in_brackets,
            ends_at_arrow: false,
        };
        let first = self.peek()?;
        let key = if first.kind == RubyTokenKind::Key {
            match self.take()?.value {
                Some(key) => key.into_owned(),
                None => first.written[..first.written.len() - 1].to_owned(),
            }
        } else {
            let value = self.read_value(ValueEnd {
                is_in_brackets,
                ends_at_arrow: true,
            })?;
            if !self.peek()?.is_mark("=>") {
                values.arguments.push(value);
                return Ok(());
            }
            let key = match value {
                RubyValue::Text { value } | RubyValue::Symbol { value } => value,
                _ => self.source_from(first.start),
            };
            self.take()?;
            key
        };
        let value = self.read_value(option_end)?;
        values.options.push(RubyPair { key, value });
        Ok(())
    }

    /// The source from `start` to the last token taken; empty when none was.
    fn source_from(&self, start: usize) -> String {
        self.text[start..self.last_end.max(start)].to_owned()
    }

    fn read_value(&mut self, end: ValueEnd) -> Result<RubyValue, CoreFailure> {
        let start = self.peek()?.start;
        let mut openings = Vec::new();
        let value = self.read_written_value(&mut openings)?;
        if let Some(value) = value {
            if end.is_in_brackets {
                self.skip_line_ends()?;
            }
            let after = self.peek()?;
            if self.is_value_end(after, end) {
                return Ok(value);
            }
        }
        self.skip_ruby(Some(end), openings)?;
        Ok(RubyValue::Unknown {
            source: self.source_from(start),
        })
    }

    /// Reads a value that is written out; `None` when what comes next is none. Brackets it took
    /// and could not finish are left in `openings`.
    fn read_written_value(
        &mut self,
        openings: &mut Vec<Opening<'text>>,
    ) -> Result<Option<RubyValue>, CoreFailure> {
        let upcoming = self.peek()?;
        match upcoming.kind {
            RubyTokenKind::Text | RubyTokenKind::Symbol | RubyTokenKind::Number => {
                let value = self.take()?.value.map(|value| value.into_owned());
                Ok(value.map(|value| match upcoming.kind {
                    RubyTokenKind::Text => RubyValue::Text { value },
                    RubyTokenKind::Symbol => RubyValue::Symbol { value },
                    _ => RubyValue::Number { value },
                }))
            }
            RubyTokenKind::Words | RubyTokenKind::SymbolWords => {
                let token = self.take()?;
                Ok(token.value.map(|_| RubyValue::List {
                    values: token
                        .words
                        .iter()
                        .map(|word| {
                            let value = (*word).to_owned();
                            if upcoming.kind == RubyTokenKind::Words {
                                RubyValue::Text { value }
                            } else {
                                RubyValue::Symbol { value }
                            }
                        })
                        .collect(),
                }))
            }
            RubyTokenKind::Name => {
                let value = match upcoming.written {
                    "true" => RubyValue::Boolean { value: true },
                    "false" => RubyValue::Boolean { value: false },
                    "nil" => RubyValue::Nil,
                    _ => return Ok(None),
                };
                self.take()?;
                Ok(Some(value))
            }
            RubyTokenKind::Mark => self.read_marked_value(upcoming.written, openings),
            RubyTokenKind::Key | RubyTokenKind::LineEnd | RubyTokenKind::InputEnd => Ok(None),
        }
    }

    /// Reads the lambda, list or pairs that `mark` starts, or the value in its parentheses.
    fn read_marked_value(
        &mut self,
        mark: &str,
        openings: &mut Vec<Opening<'text>>,
    ) -> Result<Option<RubyValue>, CoreFailure> {
        if mark == "->" {
            self.take()?;
            return self.read_lambda(openings);
        }
        let Some(closing) = closing_of(mark) else {
            return Ok(None);
        };
        let CallValues {
            mut arguments,
            options,
        } = self.read_brackets(closing)?;
        Ok(match mark {
            "[" => {
                if !options.is_empty() {
                    arguments.push(RubyValue::Pairs { pairs: options });
                }
                Some(RubyValue::List { values: arguments })
            }
            "{" => arguments
                .is_empty()
                .then_some(RubyValue::Pairs { pairs: options }),
            _ if arguments.len() == 1 && options.is_empty() => arguments.pop(),
            _ => None,
        })
    }

    fn read_lambda(
        &mut self,
        openings: &mut Vec<Opening<'text>>,
    ) -> Result<Option<RubyValue>, CoreFailure> {
        let opening = self.peek()?;
        if !opening.is_mark("{") {
            return Ok(None);
        }
        self.take()?;
        self.open(opening, openings)?;
        self.skip_line_ends()?;
        if self.peek()?.kind != RubyTokenKind::Text {
            return Ok(None);
        }
        let value = self.take()?.value;
        self.skip_line_ends()?;
        let Some(value) = value else {
            return Ok(None);
        };
        if !self.take_mark("}")? {
            return Ok(None);
        }
        openings.pop();
        Ok(Some(RubyValue::Lambda {
            text: value.into_owned(),
        }))
    }

    fn is_value_end(&self, token: UpcomingToken<'text>, end: ValueEnd) -> bool {
        if token.is_mark(",") || token.is_closing() || token.kind == RubyTokenKind::InputEnd {
            return true;
        }
        if token.is_mark("=>") {
            return end.ends_at_arrow;
        }
        if end.is_in_brackets {
            return false;
        }
        token.kind == RubyTokenKind::LineEnd
            || (token.is_word("do")
                && !self
                    .previous
                    .is_some_and(|previous| previous.is_mark_of(&["->"])))
            || (token.is_condition() && ends_value(self.previous))
    }

    fn open(
        &self,
        token: UpcomingToken<'text>,
        openings: &mut Vec<Opening<'text>>,
    ) -> Result<(), CoreFailure> {
        openings.push(Opening {
            written: token.written,
            start: token.start,
            closing: closing_of(token.written).unwrap_or("end"),
            awaits_do: token.is_word_of(&LOOP_WORDS),
        });
        self.check_depth(self.depth + openings.len(), token.start)
    }

    /// Whether the token opens something here, where `openings` are open.
    fn opens(&self, token: UpcomingToken<'text>, openings: &mut [Opening<'text>]) -> bool {
        if token.kind == RubyTokenKind::Mark {
            return closing_of(token.written).is_some();
        }
        if token.kind != RubyTokenKind::Name || self.follows_dot() {
            return false;
        }
        if token.is_word("do")
            && let Some(innermost) = openings.last_mut()
            && innermost.awaits_do
        {
            innermost.awaits_do = false;
            return false;
        }
        token.is_word("do")
            || token.is_word_of(&WORDS_WITH_END)
            || (token.is_word_of(&CONDITION_WORDS) && !ends_value(self.previous))
    }

    fn follows_dot(&self) -> bool {
        self.previous
            .is_some_and(|previous| previous.is_mark_of(&[".", "&."]))
    }

    /// Passes over Ruby that is not read, everything it opens with its end: up to where a value
    /// ends, or to the end of the statement when no `end` is given.
    fn skip_ruby(
        &mut self,
        end: Option<ValueEnd>,
        mut openings: Vec<Opening<'text>>,
    ) -> Result<(), CoreFailure> {
        loop {
            let token = self.peek()?;
            // After a dot, `end` is a method's name.
            let is_method_name = token.kind == RubyTokenKind::Name && self.follows_dot();
            match openings.last_mut() {
                None => {
                    let is_end = match end {
                        None => token.is_line_end() || token.is_closing(),
                        Some(end) => self.is_value_end(token, end),
                    };
                    if is_end && !is_method_name {
                        return Ok(());
                    }
                }
                Some(innermost) => {
                    if token.kind == RubyTokenKind::InputEnd
                        || (token.is_closing()
                            && !is_method_name
                            && token.written != innermost.closing)
                    {
                        let Opening {
                            written,
                            start,
                            closing,
                            ..
                        } = *innermost;
                        return Err(self.unclosed(written, start, closing));
                    }
                    if token.is_closing() && !is_method_name {
                        openings.pop();
                        self.take()?;
                        continue;
                    }
                    if token.kind == RubyTokenKind::LineEnd {
                        innermost.awaits_do = false;
                    }
                }
            }
            if self.opens(token, &mut openings) {
                self.open(token, &mut openings)?;
            }
            self.take()?;
        }
    }
}
