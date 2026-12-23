//! The words, texts and marks of a Rails `schema.rb`, read one at a time (`ruby-tokens.ts` in the
//! TypeScript core): comments, texts in every form with their escapes, heredocs, `%w[]` lists,
//! hash keys, symbols and numbers. What a text with `#{...}` says nobody can know without running
//! it, so its value is `None`.
//!
//! The escapes, percent literals and heredocs are the ones of Ruby's own documentation:
//! <https://docs.ruby-lang.org/en/master/syntax/literals_rdoc.html>.

use std::borrow::Cow;

use serde_json::{Map, Value};

use crate::protocol::{CoreFailure, ErrorCode};

/// What a token is.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub(super) enum RubyTokenKind {
    /// A word: `create_table`, `ActiveRecord::Schema`, `do`, `true`, `table_exists?`.
    Name,
    /// A hash key with its colon: `null:` or `"my key":`.
    Key,
    /// `:uuid` or `:"a b"`.
    Symbol,
    /// A number, as written.
    Number,
    /// A text in any form.
    Text,
    /// `%w[a b]`: a list of texts.
    Words,
    /// `%i[a b]`: a list of symbols.
    SymbolWords,
    /// A bracket, an operator or any other character.
    Mark,
    /// The end of a line that does not go on, or a `;`.
    LineEnd,
    /// The end of the input.
    InputEnd,
}

/// One token of the input.
#[derive(Debug, Clone)]
pub(super) struct RubyToken<'text> {
    pub kind: RubyTokenKind,
    /// What the token says, without quotes, colons and escapes; `None` when only running it tells.
    pub value: Option<Cow<'text, str>>,
    /// The words of `Words` and `SymbolWords`.
    pub words: Vec<&'text str>,
    /// Byte offsets in the whole input.
    pub start: usize,
    pub end: usize,
}

/// A token's kind and its text as written: all that is needed of a token already passed.
#[derive(Debug, Clone, Copy)]
pub(super) struct PassedToken<'text> {
    pub kind: RubyTokenKind,
    pub written: &'text str,
}

impl PassedToken<'_> {
    /// Whether it is one of the marks.
    pub fn is_mark_of(self, marks: &[&str]) -> bool {
        self.kind == RubyTokenKind::Mark && marks.contains(&self.written)
    }
}

/// A place in the input: line and column from 1, the column in UTF-16 units, as the editor counts.
#[derive(Debug, Clone, Copy)]
pub(super) struct RubyPlace {
    pub line: u64,
    pub column: u64,
    /// How many blanks the line starts with, up to the place.
    pub indentation: usize,
}

/// Finds the places of offsets that only grow, going over the text once.
#[derive(Debug)]
pub(super) struct RubyPlaceCursor<'text> {
    text: &'text str,
    offset: usize,
    place: RubyPlace,
    is_in_indentation: bool,
}

impl<'text> RubyPlaceCursor<'text> {
    pub fn new(text: &'text str) -> Self {
        Self {
            text,
            offset: 0,
            place: RubyPlace {
                line: 1,
                column: 1,
                indentation: 0,
            },
            is_in_indentation: true,
        }
    }

    pub fn place_of(&mut self, offset: usize) -> RubyPlace {
        if offset > self.offset {
            for character in self.text[self.offset..offset].chars() {
                if character == '\n' {
                    self.place.line += 1;
                    self.place.column = 1;
                    self.place.indentation = 0;
                    self.is_in_indentation = true;
                    continue;
                }
                self.place.column += character.len_utf16() as u64;
                self.is_in_indentation &= character == ' ' || character == '\t';
                if self.is_in_indentation {
                    self.place.indentation += 1;
                }
            }
            self.offset = offset;
        }
        self.place
    }
}

/// Refuses the input (IM-10.7): `problem` says in words what is wrong with `subject`, which is at
/// `offset`.
pub(super) fn ruby_failure(text: &str, offset: usize, subject: &str, problem: &str) -> CoreFailure {
    let RubyPlace { line, column, .. } = RubyPlaceCursor::new(text).place_of(offset);
    let mut details = Map::new();
    details.insert("line".to_owned(), Value::from(line));
    details.insert("column".to_owned(), Value::from(column));
    CoreFailure::with_details(
        ErrorCode::ParseError,
        format!(
            "{subject} at line {line}, column {column} {problem}, so the Rails schema could not be read"
        ),
        details,
    )
}

const LONG_MARKS: [&str; 6] = ["=>", "->", "::", "&.", "&&", "||"];
/// Marks a line can end with; after every other mark it goes on.
const LINE_ENDING_MARKS: [&str; 4] = [")", "]", "}", "|"];
const CLOSING_BRACKETS: [&str; 3] = [")", "]", "}"];

fn is_blank(byte: u8) -> bool {
    matches!(byte, b' ' | b'\t' | b'\r' | 0x0c | 0x0b)
}

fn is_indentation(byte: u8) -> bool {
    matches!(byte, b' ' | b'\t')
}

fn is_name_start(byte: u8) -> bool {
    byte.is_ascii_alphabetic() || byte == b'_' || !byte.is_ascii()
}

fn is_name_part(byte: u8) -> bool {
    is_name_start(byte) || byte.is_ascii_digit()
}

/// How many bytes at the start of `bytes` pass the test.
fn count_while(bytes: &[u8], test: impl Fn(u8) -> bool) -> usize {
    bytes.iter().take_while(|byte| test(**byte)).count()
}

/// The length of the name `bytes` start with, a variable's `@` or `$` included, or 0.
fn name_length(bytes: &[u8]) -> usize {
    let sigil_length = match bytes {
        [b'@', b'@', ..] => 2,
        [b'@' | b'$', ..] => 1,
        _ => 0,
    };
    let word = &bytes[sigil_length..];
    match word.first() {
        Some(first) if is_name_start(*first) => sigil_length + count_while(word, is_name_part),
        _ => 0,
    }
}

/// The length of the number `bytes` start with, its minus included, or 0.
fn number_length(bytes: &[u8]) -> usize {
    let sign_length = usize::from(bytes.first() == Some(&b'-'));
    let digits_length = |from: usize| match bytes.get(from) {
        Some(first) if first.is_ascii_digit() => {
            count_while(&bytes[from..], |byte| byte.is_ascii_digit() || byte == b'_')
        }
        _ => 0,
    };
    if let Some([b'0', b'x' | b'X' | b'b' | b'B' | b'o' | b'O' | b'd' | b'D']) =
        bytes.get(sign_length..sign_length + 2)
    {
        let digits = count_while(&bytes[sign_length + 2..], |byte| {
            byte.is_ascii_hexdigit() || byte == b'_'
        });
        if digits > 0 {
            return sign_length + 2 + digits;
        }
    }
    let whole_length = digits_length(sign_length);
    if whole_length == 0 {
        return 0;
    }
    let mut length = sign_length + whole_length;
    if bytes.get(length) == Some(&b'.') {
        let decimals = digits_length(length + 1);
        if decimals > 0 {
            length += 1 + decimals;
        }
    }
    if let Some(b'e' | b'E') = bytes.get(length) {
        let exponent_sign = usize::from(matches!(bytes.get(length + 1), Some(b'+' | b'-')));
        let exponent = digits_length(length + 1 + exponent_sign);
        if exponent > 0 {
            length += 1 + exponent_sign + exponent;
        }
    }
    length
}

/// A text or the code of a `#{...}` in it, while its end is looked for.
struct OpenText {
    /// The bracket that nests in it, or `None` when it ends as it begins.
    opening: Option<u8>,
    closing: u8,
    is_code: bool,
    is_interpolated: bool,
    nested_count: usize,
}

/// The start of a heredoc: `<<~SQL`.
struct HeredocStart<'text> {
    indentation_mark: Option<u8>,
    closing_word: &'text str,
    /// Whether the word is in single quotes, so nothing in the text is an escape.
    is_raw: bool,
    length: usize,
}

/// Reads the input's tokens in order.
#[derive(Debug)]
pub(super) struct RubyTokenReader<'text> {
    text: &'text str,
    bytes: &'text [u8],
    position: usize,
    previous: Option<PassedToken<'text>>,
    /// Where the line after the current line's heredocs starts, once it has one.
    after_heredocs: usize,
    /// Where the last heredoc read so far ends, its closing word included.
    pub last_heredoc_end: usize,
}

impl<'text> RubyTokenReader<'text> {
    pub fn new(text: &'text str) -> Self {
        let mut reader = Self {
            text,
            bytes: text.as_bytes(),
            position: 0,
            previous: None,
            after_heredocs: 0,
            last_heredoc_end: 0,
        };
        reader.skip_special_lines();
        reader
    }

    /// The next token; an `InputEnd` again and again once the input is read.
    pub fn next_token(&mut self) -> Result<RubyToken<'text>, CoreFailure> {
        let space_start = self.position;
        let token = match self.skip_space() {
            Some(line_end) if !self.line_goes_on() => RubyToken {
                kind: RubyTokenKind::LineEnd,
                value: None,
                words: Vec::new(),
                start: line_end,
                end: line_end,
            },
            _ => self.read_token(self.position > space_start)?,
        };
        self.previous = Some(PassedToken {
            kind: token.kind,
            written: &self.text[token.start..token.end],
        });
        Ok(token)
    }

    fn byte(&self, offset: usize) -> Option<u8> {
        self.bytes.get(offset).copied()
    }

    fn starts_with(&self, offset: usize, expected: &str) -> bool {
        self.bytes
            .get(offset..)
            .is_some_and(|rest| rest.starts_with(expected.as_bytes()))
    }

    /// Passes over blanks, comments and line ends; the offset of the first line end, if any.
    fn skip_space(&mut self) -> Option<usize> {
        let mut first_line_end = None;
        while let Some(byte) = self.byte(self.position) {
            if is_blank(byte) {
                self.position += 1;
            } else if byte == b'\n' {
                first_line_end.get_or_insert(self.position);
                self.start_next_line();
            } else if byte == b'#' {
                self.position = self.line_end_from(self.position);
            } else if byte == b'\\' && self.is_line_end(self.position + 1) {
                self.position = self.line_end_from(self.position);
                self.start_next_line();
            } else {
                break;
            }
        }
        first_line_end
    }

    /// Goes from a line end to the next line, past the heredocs that stand between.
    fn start_next_line(&mut self) {
        self.position = (self.position + 1)
            .max(self.after_heredocs)
            .min(self.bytes.len());
        self.skip_special_lines();
    }

    /// At a line's start: passes over `=begin` comment blocks, and over all that follows
    /// `__END__`.
    fn skip_special_lines(&mut self) {
        while self.starts_with(self.position, "=begin")
            && (self.byte(self.position + 6).is_some_and(is_blank)
                || self.is_line_end(self.position + 6))
        {
            self.position = match self.text[self.position..].find("\n=end") {
                Some(last_line) => {
                    (self.line_end_from(self.position + last_line + 1) + 1).min(self.bytes.len())
                }
                None => self.bytes.len(),
            };
        }
        if self.starts_with(self.position, "__END__") && self.is_line_end(self.position + 7) {
            self.position = self.bytes.len();
        }
    }

    /// Whether a line, or the input, ends at the offset.
    fn is_line_end(&self, offset: usize) -> bool {
        match self.byte(offset) {
            None | Some(b'\n') => true,
            Some(b'\r') => self.byte(offset + 1) == Some(b'\n'),
            _ => false,
        }
    }

    fn line_end_from(&self, offset: usize) -> usize {
        self.text[offset..]
            .find('\n')
            .map_or(self.bytes.len(), |length| offset + length)
    }

    /// Whether the statement goes on after a line end: what stands before or after it says so.
    fn line_goes_on(&self) -> bool {
        match self.previous {
            None => return true,
            Some(previous) => match previous.kind {
                RubyTokenKind::LineEnd | RubyTokenKind::Key => return true,
                RubyTokenKind::Mark if !previous.is_mark_of(&LINE_ENDING_MARKS) => return true,
                _ => {}
            },
        }
        (self.byte(self.position) == Some(b'.') && self.byte(self.position + 1) != Some(b'.'))
            || self.starts_with(self.position, "&.")
    }

    /// Whether a mark that means two things (a minus, a percent sign, a slash) starts a value
    /// here: after a word, only when it stands apart from the word and not from what follows.
    fn starts_value(&self, has_space_before: bool, mark_length: usize) -> bool {
        let Some(previous) = self.previous else {
            return true;
        };
        match previous.kind {
            RubyTokenKind::Name => {
                let after = self.byte(self.position + mark_length);
                has_space_before && !after.is_some_and(|byte| is_blank(byte) || byte == b'\n')
            }
            RubyTokenKind::LineEnd | RubyTokenKind::Key => true,
            RubyTokenKind::Mark => !previous.is_mark_of(&CLOSING_BRACKETS),
            _ => false,
        }
    }

    /// A token from `start` to the position.
    fn token(
        &self,
        kind: RubyTokenKind,
        value: Option<Cow<'text, str>>,
        start: usize,
    ) -> RubyToken<'text> {
        RubyToken {
            kind,
            value,
            words: Vec::new(),
            start,
            end: self.position,
        }
    }

    fn read_token(&mut self, has_space_before: bool) -> Result<RubyToken<'text>, CoreFailure> {
        let start = self.position;
        let Some(byte) = self.byte(start) else {
            return Ok(self.token(RubyTokenKind::InputEnd, None, start));
        };
        if matches!(byte, b'"' | b'\'') {
            let value = self.read_quoted(start)?;
            let kind = if self.passes_key_colon() {
                RubyTokenKind::Key
            } else {
                RubyTokenKind::Text
            };
            return Ok(self.token(kind, value, start));
        }
        let first_word_length = name_length(&self.bytes[start..]);
        if first_word_length > 0 {
            return Ok(self.read_name(first_word_length));
        }
        if byte.is_ascii_digit() || (byte == b'-' && self.starts_value(has_space_before, 1)) {
            let length = number_length(&self.bytes[start..]);
            if length > 0 {
                self.position += length;
                let number = Cow::Borrowed(&self.text[start..self.position]);
                return Ok(self.token(RubyTokenKind::Number, Some(number), start));
            }
        }
        if byte == b':' {
            match self.byte(start + 1) {
                Some(b'"' | b'\'') => {
                    self.position += 1;
                    let value = self.read_quoted(start)?;
                    return Ok(self.token(RubyTokenKind::Symbol, value, start));
                }
                Some(after) if is_name_start(after) => {
                    self.position += 1;
                    self.position += name_length(&self.bytes[self.position..]);
                    self.pass_name_ending();
                    let name = Cow::Borrowed(&self.text[start + 1..self.position]);
                    return Ok(self.token(RubyTokenKind::Symbol, Some(name), start));
                }
                _ => {}
            }
        }
        if byte == b'<'
            && self.starts_value(has_space_before, 2)
            && let Some(heredoc) = self.heredoc_start()
        {
            self.position += heredoc.length;
            let value = self.read_heredoc(start, &heredoc)?;
            return Ok(self.token(RubyTokenKind::Text, value, start));
        }
        if byte == b'%'
            && self.starts_value(has_space_before, 1)
            && let Some((letter, opening)) = self.percent_literal_start()
        {
            self.position += if letter.is_some() { 3 } else { 2 };
            return self.read_percent_literal(start, letter, opening);
        }
        if byte == b'`' || (byte == b'/' && self.starts_value(has_space_before, 1)) {
            self.position += 1;
            self.pass_text(start, None, byte, true)?;
            return Ok(self.token(RubyTokenKind::Text, None, start));
        }
        // Every byte outside ASCII is a name's, so one byte is one character here.
        let mark_length = LONG_MARKS
            .iter()
            .find(|mark| self.starts_with(start, mark))
            .map_or(1, |mark| mark.len());
        self.position += mark_length;
        if byte == b';' {
            return Ok(self.token(RubyTokenKind::LineEnd, None, start));
        }
        let mark = Cow::Borrowed(&self.text[start..self.position]);
        Ok(self.token(RubyTokenKind::Mark, Some(mark), start))
    }

    fn read_name(&mut self, first_word_length: usize) -> RubyToken<'text> {
        let start = self.position;
        self.position += first_word_length;
        while self.starts_with(self.position, "::")
            && self.byte(self.position + 2).is_some_and(is_name_start)
        {
            self.position += 2;
            self.position += name_length(&self.bytes[self.position..]);
        }
        self.pass_name_ending();
        let name = Cow::Borrowed(&self.text[start..self.position]);
        let kind = if self.passes_key_colon() {
            RubyTokenKind::Key
        } else {
            RubyTokenKind::Name
        };
        self.token(kind, Some(name), start)
    }

    /// Passes over the `?` or `!` a method's name can end with; the one of `!=` is an operator's.
    fn pass_name_ending(&mut self) {
        if matches!(self.byte(self.position), Some(b'?' | b'!'))
            && self.byte(self.position + 1) != Some(b'=')
        {
            self.position += 1;
        }
    }

    /// Passes over the colon that makes a word or a text a hash key.
    fn passes_key_colon(&mut self) -> bool {
        let is_key =
            self.byte(self.position) == Some(b':') && self.byte(self.position + 1) != Some(b':');
        if is_key {
            self.position += 1;
        }
        is_key
    }

    /// Reads the text whose quote is at the position; `start` is where its token starts.
    fn read_quoted(&mut self, start: usize) -> Result<Option<Cow<'text, str>>, CoreFailure> {
        let quote = self.bytes[self.position];
        self.position += 1;
        let content = with_plain_line_ends(self.pass_text(start, None, quote, quote == b'"')?);
        Ok(if quote == b'"' {
            double_quoted_value(content)
        } else {
            Some(single_quoted_value(content, quote, quote))
        })
    }

    /// Goes past the closing mark of a text whose content starts at the position, and gives the
    /// content as written. Texts inside a `#{...}` are passed over whole, whatever they hold.
    fn pass_text(
        &mut self,
        start: usize,
        opening: Option<u8>,
        closing: u8,
        is_interpolated: bool,
    ) -> Result<&'text str, CoreFailure> {
        let content_start = self.position;
        let mut open_text = OpenText {
            opening,
            closing,
            is_code: false,
            is_interpolated,
            nested_count: 0,
        };
        let mut outer_texts: Vec<OpenText> = Vec::new();
        while let Some(byte) = self.byte(self.position) {
            self.position += 1;
            if byte == b'\\' && !open_text.is_code {
                self.position += 1;
            } else if byte == open_text.closing {
                if open_text.nested_count > 0 {
                    open_text.nested_count -= 1;
                    continue;
                }
                match outer_texts.pop() {
                    Some(outer_text) => open_text = outer_text,
                    None => return Ok(&self.text[content_start..self.position - 1]),
                }
            } else if Some(byte) == open_text.opening {
                open_text.nested_count += 1;
            } else if open_text.is_code && matches!(byte, b'"' | b'\'' | b'`') {
                let inner_text = OpenText {
                    opening: None,
                    closing: byte,
                    is_code: false,
                    is_interpolated: byte != b'\'',
                    nested_count: 0,
                };
                outer_texts.push(std::mem::replace(&mut open_text, inner_text));
            } else if open_text.is_interpolated
                && byte == b'#'
                && self.byte(self.position) == Some(b'{')
            {
                self.position += 1;
                let code = OpenText {
                    opening: Some(b'{'),
                    closing: b'}',
                    is_code: true,
                    is_interpolated: false,
                    nested_count: 0,
                };
                outer_texts.push(std::mem::replace(&mut open_text, code));
            }
        }
        Err(self.unfinished_text(start))
    }

    fn unfinished_text(&self, start: usize) -> CoreFailure {
        ruby_failure(self.text, start, "The text", "never ends")
    }

    fn heredoc_start(&self) -> Option<HeredocStart<'text>> {
        let rest = self.text[self.position..].strip_prefix("<<")?;
        let indentation_mark = rest
            .bytes()
            .next()
            .filter(|byte| matches!(byte, b'-' | b'~'));
        let mark_length = 2 + usize::from(indentation_mark.is_some());
        let word_start = &self.text[self.position + mark_length..];
        let quote = word_start
            .bytes()
            .next()
            .filter(|byte| matches!(byte, b'"' | b'\''));
        let (closing_word, word_length) = if let Some(quote) = quote {
            let word_length = count_while(&word_start.as_bytes()[1..], |byte| {
                !matches!(byte, b'\r' | b'\n') && byte != quote
            });
            if word_start.as_bytes().get(1 + word_length) != Some(&quote) {
                return None;
            }
            (&word_start[1..=word_length], word_length + 2)
        } else {
            let is_word = word_start.bytes().next().is_some_and(is_name_start);
            let word_length = if is_word {
                name_length(word_start.as_bytes())
            } else {
                0
            };
            (&word_start[..word_length], word_length)
        };
        (!closing_word.is_empty()).then_some(HeredocStart {
            indentation_mark,
            closing_word,
            is_raw: quote == Some(b'\''),
            length: mark_length + word_length,
        })
    }

    fn read_heredoc(
        &mut self,
        start: usize,
        heredoc: &HeredocStart<'text>,
    ) -> Result<Option<Cow<'text, str>>, CoreFailure> {
        let mut line_start = if self.after_heredocs > self.position {
            self.after_heredocs
        } else {
            self.line_end_from(self.position) + 1
        };
        let mut lines: Vec<&str> = Vec::new();
        while line_start < self.bytes.len() {
            let line_end = self.line_end_from(line_start);
            let line = &self.text[line_start..line_end];
            let line = line.strip_suffix('\r').unwrap_or(line);
            let closing_word = if heredoc.indentation_mark.is_some() {
                line.trim_start_matches([' ', '\t'])
            } else {
                line
            };
            if closing_word == heredoc.closing_word {
                self.after_heredocs = line_end + 1;
                self.last_heredoc_end = line_end;
                if heredoc.indentation_mark == Some(b'~') {
                    drop_indentation(&mut lines);
                }
                let mut content = String::new();
                for content_line in lines {
                    content.push_str(content_line);
                    content.push('\n');
                }
                return Ok(if heredoc.is_raw {
                    Some(Cow::Owned(content))
                } else {
                    double_quoted_value(Cow::Owned(content))
                });
            }
            lines.push(line);
            line_start = line_end + 1;
        }
        Err(self.unfinished_text(start))
    }

    /// The letter and the opening mark of a `%q(`, `%w[` or `%(` at the position.
    fn percent_literal_start(&self) -> Option<(Option<u8>, u8)> {
        let after = self.byte(self.position + 1)?;
        let letter = Some(after).filter(|byte| {
            matches!(
                byte,
                b'q' | b'Q' | b'w' | b'W' | b'i' | b'I' | b'r' | b'x' | b's'
            )
        });
        let opening = if letter.is_some() {
            self.byte(self.position + 2)?
        } else {
            after
        };
        let is_opening =
            !is_name_part(opening) && !is_blank(opening) && !matches!(opening, b'\n' | b'=');
        is_opening.then_some((letter, opening))
    }

    /// Reads `%q(...)`, `%w[...]` and their kind, from after their opening mark.
    fn read_percent_literal(
        &mut self,
        start: usize,
        letter: Option<u8>,
        opening: u8,
    ) -> Result<RubyToken<'text>, CoreFailure> {
        let closing_bracket = match opening {
            b'(' => Some(b')'),
            b'[' => Some(b']'),
            b'{' => Some(b'}'),
            b'<' => Some(b'>'),
            _ => None,
        };
        let closing = closing_bracket.unwrap_or(opening);
        let is_interpolated = !matches!(letter, Some(b'q' | b'w' | b'i' | b's'));
        let content = self.pass_text(
            start,
            closing_bracket.map(|_| opening),
            closing,
            is_interpolated,
        )?;
        let (kind, value) = match letter {
            Some(b'q' | b's') => (
                if letter == Some(b'q') {
                    RubyTokenKind::Text
                } else {
                    RubyTokenKind::Symbol
                },
                Some(single_quoted_value(
                    with_plain_line_ends(content),
                    opening,
                    closing,
                )),
            ),
            Some(b'w' | b'W' | b'i' | b'I') => {
                let kind = if matches!(letter, Some(b'w' | b'W')) {
                    RubyTokenKind::Words
                } else {
                    RubyTokenKind::SymbolWords
                };
                // Escapes in a list of words are rare enough to leave them unread.
                if content.contains('\\') || (is_interpolated && content.contains('#')) {
                    (kind, None)
                } else {
                    let mut token = self.token(kind, Some(Cow::Borrowed(content)), start);
                    token.words = content
                        .split(|character| {
                            matches!(character, ' ' | '\t' | '\r' | '\n' | '\u{c}' | '\u{b}')
                        })
                        .filter(|word| !word.is_empty())
                        .collect();
                    return Ok(token);
                }
            }
            None | Some(b'Q') => (
                RubyTokenKind::Text,
                double_quoted_value(with_plain_line_ends(content)),
            ),
            Some(_) => (RubyTokenKind::Text, None),
        };
        Ok(self.token(kind, value, start))
    }
}

/// Ruby reads a Windows line end in a text as a plain one.
fn with_plain_line_ends(content: &str) -> Cow<'_, str> {
    if content.contains('\r') {
        Cow::Owned(content.replace("\r\n", "\n"))
    } else {
        Cow::Borrowed(content)
    }
}

/// The value of a text in single quotes: only its marks and a backslash can be escaped.
fn single_quoted_value(content: Cow<'_, str>, opening: u8, closing: u8) -> Cow<'_, str> {
    if !content.contains('\\') {
        return content;
    }
    let mut value = String::with_capacity(content.len());
    let mut characters = content.chars();
    while let Some(character) = characters.next() {
        if character != '\\' {
            value.push(character);
            continue;
        }
        let Some(escaped) = characters.next() else {
            value.push('\\');
            break;
        };
        if escaped != '\\' && escaped != char::from(opening) && escaped != char::from(closing) {
            value.push('\\');
        }
        value.push(escaped);
    }
    Cow::Owned(value)
}

/// The value of a text in double quotes, or `None` when it holds a `#{...}` or an unreadable
/// escape.
fn double_quoted_value(content: Cow<'_, str>) -> Option<Cow<'_, str>> {
    if !content.contains(['\\', '#']) {
        return Some(content);
    }
    let mut value: Vec<u8> = Vec::with_capacity(content.len());
    let mut rest = content.as_bytes();
    while let Some((byte, after)) = rest.split_first() {
        rest = after;
        match byte {
            b'\\' => rest = read_escape(after, &mut value)?,
            b'#' if starts_interpolation(after) => return None,
            _ => value.push(*byte),
        }
    }
    // Bytes written one by one (`\xC3\xA9`) make letters only together.
    String::from_utf8(value).ok().map(Cow::Owned)
}

/// Whether what follows a `#` makes it a `#{...}`, a `#@name` or a `#$name`.
fn starts_interpolation(after: &[u8]) -> bool {
    after.first() == Some(&b'{')
        || (matches!(after.first(), Some(b'@' | b'$')) && name_length(after) > 0)
}

/// Adds what the escape after a backslash stands for, and gives what follows it; `None` when it
/// cannot be read.
fn read_escape<'content>(after: &'content [u8], value: &mut Vec<u8>) -> Option<&'content [u8]> {
    let (escaped, rest) = after.split_first()?;
    let simple = match escaped {
        b'\n' => return Some(rest),
        b'c' | b'C' | b'M' => return None,
        b'u' => return read_code_points(rest, value),
        b'x' => {
            let length = count_while(&rest[..rest.len().min(2)], |byte| byte.is_ascii_hexdigit());
            value.push(u8::try_from(number_of(&rest[..length], 16)?).ok()?);
            return Some(&rest[length..]);
        }
        b'0'..=b'7' => {
            let length = count_while(&after[..after.len().min(3)], |byte| {
                matches!(byte, b'0'..=b'7')
            });
            value.push(u8::try_from(number_of(&after[..length], 8)? & 0xff).ok()?);
            return Some(&after[length..]);
        }
        b'n' => b'\n',
        b't' => b'\t',
        b'r' => b'\r',
        b's' => b' ',
        b'e' => 0x1b,
        b'a' => 0x07,
        b'b' => 0x08,
        b'f' => 0x0c,
        b'v' => 0x0b,
        other => *other,
    };
    value.push(simple);
    Some(rest)
}

/// Reads `00e9` or `{1f600 41}` after a `\u`.
fn read_code_points<'content>(
    after: &'content [u8],
    value: &mut Vec<u8>,
) -> Option<&'content [u8]> {
    let mut add = |digits: &[u8]| {
        let character = char::from_u32(number_of(digits, 16)?)?;
        value.extend_from_slice(character.encode_utf8(&mut [0; 4]).as_bytes());
        Some(())
    };
    let Some(in_braces) = after.strip_prefix(b"{") else {
        let (digits, rest) = after.split_at_checked(4)?;
        add(digits)?;
        return Some(rest);
    };
    let length = count_while(in_braces, |byte| {
        byte.is_ascii_hexdigit() || is_indentation(byte)
    });
    let (code_points, rest) = in_braces.split_at(length);
    let rest = rest.strip_prefix(b"}")?;
    let mut has_code_point = false;
    for digits in code_points
        .split(|byte| is_indentation(*byte))
        .filter(|digits| !digits.is_empty())
    {
        if digits.len() > 6 {
            return None;
        }
        add(digits)?;
        has_code_point = true;
    }
    has_code_point.then_some(rest)
}

/// The number of at most six digits; `None` without digits.
fn number_of(digits: &[u8], radix: u32) -> Option<u32> {
    if !digits.iter().all(u8::is_ascii_hexdigit) {
        return None;
    }
    u32::from_str_radix(std::str::from_utf8(digits).ok()?, radix).ok()
}

/// How wide a line's start is after one more blank: a tab goes to the next multiple of 8.
fn width_after(width: usize, blank: u8) -> usize {
    if blank == b'\t' {
        (width / 8 + 1) * 8
    } else {
        width + 1
    }
}

/// Takes from the lines of a `<<~` heredoc the blanks every line with words starts with.
fn drop_indentation(lines: &mut [&str]) {
    let shared_width = lines
        .iter()
        .filter_map(|line| {
            let blanks = count_while(line.as_bytes(), is_indentation);
            (blanks < line.len()).then(|| {
                line.as_bytes()[..blanks]
                    .iter()
                    .fold(0, |width, blank| width_after(width, *blank))
            })
        })
        .min()
        .unwrap_or(usize::MAX);
    for line in lines {
        let mut width = 0;
        let dropped = count_while_mut(line.as_bytes(), |byte| {
            if !is_indentation(byte) {
                return false;
            }
            width = width_after(width, byte);
            width <= shared_width
        });
        *line = &line[dropped..];
    }
}

/// How many bytes at the start of `bytes` pass a test that remembers the ones before.
fn count_while_mut(bytes: &[u8], mut test: impl FnMut(u8) -> bool) -> usize {
    bytes.iter().take_while(|byte| test(**byte)).count()
}
