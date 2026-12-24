//! Where the lines of a statement break (TL-01.2): clauses at the start of a line, lists one
//! entry to a line, a bracket on one line while it fits the width. The layout goes over the
//! statement's code once with a stack of the open brackets, so a text nested as deeply as it is
//! long cannot overflow it; comments then take their places between the code.

use super::options::{SqlFormatLogicalOperators, SqlFormatOptions, SqlFormatStyle};
use super::spacing::spaces_before;
use super::tokens::{BatchStatement, FormatToken, TokenKind};
use super::word_kinds::opens_table_body;
use crate::import::sql::SqlFlavor;
use crate::sqlite_reserved_words::holds_word;

/// The column a clause's content starts at in the tabular style.
const KEYWORD_COLUMN_WIDTH: usize = 10;

/// The deepest indentation: deeper levels stay at it, so a text of brackets alone does not grow
/// with the square of its length.
const DEEPEST_LEVEL: usize = 40;

/// How far a line is indented: steps of the option, then the columns of tabular keywords.
#[derive(Debug, Clone, Copy, Default, PartialEq, Eq)]
pub struct Indentation {
    /// Steps of the `indent` option.
    pub levels: usize,
    /// Spaces after them.
    pub columns: usize,
}

impl Indentation {
    fn deeper(self) -> Self {
        Self {
            levels: (self.levels + 1).min(DEEPEST_LEVEL),
            ..self
        }
    }

    fn after_keyword_column(self) -> Self {
        Self {
            columns: (self.columns + KEYWORD_COLUMN_WIDTH)
                .min(DEEPEST_LEVEL * KEYWORD_COLUMN_WIDTH),
            ..self
        }
    }
}

/// What is before a token.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum Gap {
    /// So many spaces.
    Spaces(usize),
    /// A line break and the next line's indentation.
    LineBreak(Indentation),
}

/// The gap before each token of a statement, the first one's left out by the caller. The
/// statement's delimiter is not in `tokens`. In SQL Server a word at the start of a
/// line can start a statement or end the batch.
pub fn lay_out(
    tokens: &[FormatToken<'_>],
    options: &SqlFormatOptions,
    flavor: SqlFlavor,
) -> Vec<Gap> {
    let code: Vec<usize> = (0..tokens.len())
        .filter(|index| tokens[*index].kind.is_code())
        .collect();
    let spaces = spaces_before(tokens, &code, options.spaces_around_operators, flavor);
    let mut layout = StatementLayout::new(tokens, &code, &spaces, options);
    layout.place_code();
    let wanted = layout.wanted;
    let mut gaps = place_comments(tokens, &spaces, &wanted);
    if flavor == SqlFlavor::SqlServer {
        keep_statement_whole(tokens, &mut gaps);
    }
    gaps
}

/// What the layout wants before a token of code.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
struct WantedGap {
    gap: Gap,
    /// Where the line goes on when a comment breaks it here.
    continuation: Indentation,
    /// In a bracket that stays on one line, where no comment breaks it.
    is_on_one_line: bool,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
enum FrameKind {
    /// The statement, or brackets with a query in them: clauses break the line.
    Query,
    /// The statement before a query starts in it, or a statement of no clauses.
    Plain,
    /// Brackets that hold a list, a condition or a table's columns.
    List,
    /// A `CASE` over several lines.
    Case,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
enum Clause {
    /// None, or one that stays on its line (`LIMIT 10`).
    Inline,
    /// A list, one entry to a line.
    List,
    /// A condition: `AND` and `OR` break the line.
    Condition,
    /// `FROM` or `UPDATE`: its tables and joins.
    Tables,
    /// `ON` of a join.
    JoinCondition,
}

struct Frame {
    kind: FrameKind,
    /// The indentation of clauses.
    base: Indentation,
    /// The indentation of what clauses hold.
    body: Indentation,
    /// The indentation of the closing bracket or `END`.
    outer: Indentation,
    clause: Clause,
    /// The `BETWEEN`s whose `AND` has not come.
    open_betweens: usize,
}

struct StatementLayout<'statement, 'text> {
    tokens: &'statement [FormatToken<'text>],
    code: &'statement [usize],
    spaces: &'statement [bool],
    options: &'statement SqlFormatOptions,
    /// By place: the place of the bracket or `END` that closes this one.
    closing: Vec<Option<usize>>,
    /// By token: the characters from the first token to the end of this one, on one line.
    line_lengths: Vec<usize>,
    /// By token: how many tokens up to this one cannot have others on their line.
    forced_breaks: Vec<usize>,
    frames: Vec<Frame>,
    /// The indentation new brackets go one step deeper than.
    line: Indentation,
    /// The gap the token before asked for.
    pending: Option<Gap>,
    is_altering_table: bool,
    wanted: Vec<Option<WantedGap>>,
}

impl<'statement, 'text> StatementLayout<'statement, 'text> {
    fn new(
        tokens: &'statement [FormatToken<'text>],
        code: &'statement [usize],
        spaces: &'statement [bool],
        options: &'statement SqlFormatOptions,
    ) -> Self {
        let mut length = 0;
        let mut break_count = 0;
        let mut line_lengths = Vec::with_capacity(tokens.len());
        let mut forced_breaks = Vec::with_capacity(tokens.len());
        for (index, token) in tokens.iter().enumerate() {
            length += token.text.chars().count() + usize::from(spaces[index]);
            line_lengths.push(length);
            if token.kind == TokenKind::LineComment || continues_text(tokens, index) {
                break_count += 1;
            }
            forced_breaks.push(break_count);
        }
        Self {
            tokens,
            code,
            spaces,
            options,
            closing: closing_places(tokens, code),
            line_lengths,
            forced_breaks,
            frames: vec![Frame {
                kind: FrameKind::Plain,
                base: Indentation::default(),
                body: Indentation::default(),
                outer: Indentation::default(),
                clause: Clause::Inline,
                open_betweens: 0,
            }],
            line: Indentation::default(),
            pending: None,
            is_altering_table: false,
            wanted: vec![None; tokens.len()],
        }
    }

    fn token(&self, place: usize) -> Option<&FormatToken<'text>> {
        self.code.get(place).map(|index| &self.tokens[*index])
    }

    fn is_keyword_at(&self, place: usize, words: &str) -> bool {
        self.token(place)
            .is_some_and(|token| token.kind == TokenKind::Keyword && holds_word(words, token.text))
    }

    /// Whether one of the words is here, and is not the first part of a longer name.
    fn is_word_at(&self, place: usize, words: &str) -> bool {
        let is_longer_name = self
            .token(place + 1)
            .is_some_and(|after| after.text == "." && !after.has_space_before());
        !is_longer_name
            && self
                .token(place)
                .is_some_and(|token| token.is_unquoted_word() && holds_word(words, token.text))
    }

    fn is_tabular(&self) -> bool {
        self.options.style == SqlFormatStyle::Tabular
    }

    /// The gap of a token that stays on its line.
    fn gap_on_line(&self, place: usize) -> Gap {
        Gap::Spaces(usize::from(self.spaces[self.code[place]]))
    }

    fn want(&mut self, place: usize, gap: Gap) {
        if let Gap::LineBreak(indentation) = gap {
            self.line = indentation;
        }
        self.wanted[self.code[place]] = Some(WantedGap {
            gap,
            continuation: self.line,
            is_on_one_line: false,
        });
    }

    fn place_code(&mut self) {
        self.is_altering_table = self.is_word_at(0, "alter") && self.is_word_at(1, "table");
        let mut place = 0;
        while place < self.code.len() {
            place = self.place_token(place);
        }
    }

    /// Places the token, and those that stay on its line with it; returns the next place.
    fn place_token(&mut self, place: usize) -> usize {
        let index = self.code[place];
        let kind = self.tokens[index].kind;
        let pending = self.pending.take();
        let touches_the_last = kind == TokenKind::Symbol
            && !self.tokens[index].has_space_before()
            && place > 0
            && !matches!(
                self.tokens[self.code[place - 1]].kind,
                TokenKind::Comma | TokenKind::OpenBracket
            );
        let gap = pending
            .filter(|_| !touches_the_last)
            .unwrap_or_else(|| self.gap_on_line(place));
        if continues_text(self.tokens, index) {
            // Strings apart by a line break are one string; by a space they are an error.
            self.want(place, Gap::LineBreak(self.line));
            return place + 1;
        }
        match kind {
            TokenKind::OpenBracket => return self.place_open_bracket(place, gap),
            TokenKind::CloseBracket => {
                self.place_close_bracket(place, gap);
                return place + 1;
            }
            TokenKind::Comma => {
                self.want(place, Gap::Spaces(0));
                self.pending = self.breaks_at_commas().then(|| self.body_break());
                return place + 1;
            }
            TokenKind::Keyword => {}
            _ => {
                self.want(place, gap);
                return place + 1;
            }
        }
        if let Some(next_place) = self.place_clause(place) {
            return next_place;
        }
        if self.is_keyword_at(place, "case") {
            return self.place_case(place, gap);
        }
        if self.is_keyword_at(place, "and or") && self.place_logical_operator(place) {
            return place + 1;
        }
        let case_gap = self.gap_in_case(place);
        self.want(place, case_gap.unwrap_or(gap));
        if self.is_keyword_at(place, "between") {
            self.frame().open_betweens += 1;
        }
        if self.is_keyword_at(place, "on") && self.frame().clause == Clause::Tables {
            self.frame().clause = Clause::JoinCondition;
        }
        place + 1
    }

    /// The innermost frame; the statement's own is never taken off.
    fn frame(&mut self) -> &mut Frame {
        let last = self.frames.len() - 1;
        &mut self.frames[last]
    }

    fn body_break(&mut self) -> Gap {
        Gap::LineBreak(self.frame().body)
    }

    fn breaks_at_commas(&mut self) -> bool {
        let is_altering_table = self.is_altering_table && self.frames.len() == 1;
        let frame = self.frame();
        match frame.kind {
            FrameKind::List => true,
            FrameKind::Query => matches!(
                frame.clause,
                Clause::List | Clause::Tables | Clause::JoinCondition
            ),
            FrameKind::Plain => is_altering_table && frame.clause == Clause::List,
            FrameKind::Case => false,
        }
    }

    /// Whether everything from `place` to `end` can stand on one line within the width.
    fn fits_on_one_line(&self, place: usize, end: usize) -> bool {
        let (first, last) = (self.code[place], self.code[end]);
        let before_first = usize::from(self.spaces[first]);
        let length_to_first =
            self.line_lengths[first] - self.tokens[first].text.chars().count() - before_first;
        let length = self.line_lengths[last] - length_to_first - before_first;
        self.forced_breaks[last] == self.forced_breaks[first]
            && length <= usize::try_from(self.options.width).unwrap_or(usize::MAX)
    }

    /// Keeps the tokens after `place` up to `end` on its line.
    fn keep_on_one_line(&mut self, place: usize, end: usize) {
        for inner in place + 1..=end {
            self.wanted[self.code[inner]] = Some(WantedGap {
                gap: self.gap_on_line(inner),
                continuation: self.line,
                is_on_one_line: true,
            });
        }
    }

    fn place_open_bracket(&mut self, place: usize, gap: Gap) -> usize {
        self.want(place, gap);
        let Some(end) = self.closing[place] else {
            return place + 1;
        };
        let is_table_body =
            self.frames.len() == 1 && opens_table_body(self.tokens, self.code, place);
        if end == place + 1 || (!is_table_body && self.fits_on_one_line(place, end)) {
            self.keep_on_one_line(place, end);
            return end + 1;
        }
        let outer = self.line;
        let is_query = self.is_keyword_at(place + 1, "select with values insert update delete");
        let base = outer.deeper();
        self.frames.push(Frame {
            kind: if is_query {
                FrameKind::Query
            } else {
                FrameKind::List
            },
            base,
            body: if is_query { self.body_of(base) } else { base },
            outer,
            clause: Clause::Inline,
            open_betweens: 0,
        });
        self.pending = Some(Gap::LineBreak(base));
        place + 1
    }

    fn place_close_bracket(&mut self, place: usize, gap: Gap) {
        // One that nothing opened stays on its line.
        let is_opened = self.closing.get(place) == Some(&Some(place));
        if !is_opened {
            self.want(place, gap);
            return;
        }
        while self.frames.len() > 1 && self.frame().kind == FrameKind::Case {
            self.frames.pop();
        }
        if self.frames.len() > 1
            && let Some(frame) = self.frames.pop()
        {
            self.want(place, Gap::LineBreak(frame.outer));
        }
    }

    fn body_of(&self, base: Indentation) -> Indentation {
        if self.is_tabular() {
            base.after_keyword_column()
        } else {
            base.deeper()
        }
    }

    fn place_case(&mut self, place: usize, gap: Gap) -> usize {
        self.want(place, gap);
        let Some(end) = self.closing[place] else {
            return place + 1;
        };
        if self.fits_on_one_line(place, end) {
            self.keep_on_one_line(place, end);
            return end + 1;
        }
        let outer = self.line;
        self.frames.push(Frame {
            kind: FrameKind::Case,
            base: outer.deeper(),
            body: outer.deeper(),
            outer,
            clause: Clause::Inline,
            open_betweens: 0,
        });
        place + 1
    }

    /// The line breaks before `WHEN`, `ELSE` and `END` of a `CASE` over several lines.
    fn gap_in_case(&mut self, place: usize) -> Option<Gap> {
        if self.frame().kind != FrameKind::Case {
            return None;
        }
        if self.is_keyword_at(place, "when else") {
            return Some(self.body_break());
        }
        if self.is_keyword_at(place, "end") {
            let outer = self.frame().outer;
            self.frames.pop();
            return Some(Gap::LineBreak(outer));
        }
        None
    }

    /// Breaks the line at an `AND` or `OR` between conditions; false for any other.
    fn place_logical_operator(&mut self, place: usize) -> bool {
        let is_tabular = self.is_tabular();
        let is_and = self.is_keyword_at(place, "and");
        let frame = self.frame();
        if is_and && frame.open_betweens > 0 {
            frame.open_betweens -= 1;
            return false;
        }
        let is_clause = match (frame.kind, frame.clause) {
            (FrameKind::List, _) => false,
            (FrameKind::Query, Clause::Condition | Clause::JoinCondition) => true,
            _ => return false,
        };
        let has_keyword_column = is_clause && is_tabular;
        let content = if is_clause && !is_tabular && frame.clause == Clause::JoinCondition {
            frame.body.deeper()
        } else {
            frame.body
        };
        let base = frame.base;
        if self.options.logical_operators == SqlFormatLogicalOperators::Before {
            let gap = self.gap_on_line(place);
            self.want(place, gap);
            self.pending = Some(Gap::LineBreak(content));
        } else if has_keyword_column {
            self.want(place, Gap::LineBreak(base));
            let length = self.tokens[self.code[place]].text.len();
            self.enter_keyword_column(length, content);
        } else {
            self.want(place, Gap::LineBreak(content));
        }
        // What the condition holds goes deeper than the clause, not than this line.
        self.line = if has_keyword_column {
            content
        } else {
            self.line
        };
        true
    }

    /// Puts the next token beside a keyword of the tabular style.
    fn enter_keyword_column(&mut self, keyword_length: usize, content: Indentation) {
        let padding = KEYWORD_COLUMN_WIDTH.saturating_sub(keyword_length).max(1);
        self.pending = Some(Gap::Spaces(padding));
        self.line = content;
    }

    /// Places the keywords of a clause or a join that starts here, and tells what follows it.
    fn place_clause(&mut self, place: usize) -> Option<usize> {
        if self.is_altering_table && self.frames.len() == 1 {
            return self.place_first_table_change(place);
        }
        if self.frame().kind == FrameKind::Plain && self.starts_query(place) {
            self.frame().kind = FrameKind::Query;
            let base = self.frame().base;
            self.frame().body = self.body_of(base);
        }
        if self.frame().kind != FrameKind::Query {
            return None;
        }
        if let Some(length) = self.join_length(place) {
            let frame = self.frame();
            frame.clause = Clause::Tables;
            let (base, body) = (frame.base, frame.body);
            let start = if self.is_tabular() { base } else { body };
            self.place_header(place, length, start);
            if self.is_tabular() {
                self.enter_keyword_column(self.header_length(place, length), body);
            }
            return Some(place + length);
        }
        let (length, clause, has_own_line) = self.clause_at(place)?;
        let frame = self.frame();
        frame.clause = clause;
        frame.open_betweens = 0;
        let (base, body) = (frame.base, frame.body);
        self.place_header(place, length, base);
        if self.is_tabular() {
            self.enter_keyword_column(self.header_length(place, length), body);
        } else if has_own_line {
            self.pending = Some(Gap::LineBreak(body));
        }
        Some(place + length)
    }

    fn place_header(&mut self, place: usize, length: usize, start: Indentation) {
        self.want(place, Gap::LineBreak(start));
        for part in place + 1..place + length {
            let gap = self.gap_on_line(part);
            self.want(part, gap);
        }
    }

    /// The characters of a header on its line.
    fn header_length(&self, place: usize, length: usize) -> usize {
        (place..place + length)
            .map(|part| {
                let space = usize::from(part > place && self.spaces[self.code[part]]);
                self.tokens[self.code[part]].text.chars().count() + space
            })
            .sum()
    }

    /// The first change of an `ALTER TABLE` starts a line, as those after a comma do.
    fn place_first_table_change(&mut self, place: usize) -> Option<usize> {
        if self.frame().clause == Clause::List
            || place < 3
            || !self.is_keyword_at(place, "add drop alter modify change rename")
        {
            return None;
        }
        let body = self.frame().base.deeper();
        self.frame().clause = Clause::List;
        self.frame().body = body;
        self.want(place, Gap::LineBreak(body));
        Some(place + 1)
    }

    /// Whether a query starts at this word of a statement: `CREATE VIEW recent AS SELECT`.
    fn starts_query(&self, place: usize) -> bool {
        if place == 0 {
            return self.is_keyword_at(0, "select insert update delete with replace merge values");
        }
        let is_after_opening = self.is_keyword_at(place - 1, "as explain analyze")
            || self
                .token(place - 1)
                .is_some_and(|before| before.kind == TokenKind::CloseBracket);
        self.is_keyword_at(place, "select")
            && (is_after_opening || self.is_keyword_at(0, "explain"))
            || (self.is_keyword_at(place, "with") && self.is_keyword_at(place - 1, "as"))
    }

    /// How many words the join that starts here has before its table.
    fn join_length(&self, place: usize) -> Option<usize> {
        let is_word_of_join =
            |place: usize| self.is_keyword_at(place, "inner left right full cross natural outer");
        let mut end = place;
        while end < place + 4 && is_word_of_join(end) {
            end += 1;
        }
        let ends_join = self.is_keyword_at(end, "join straight_join")
            || (end > place && self.is_word_at(end, "apply"));
        ends_join.then_some(end + 1 - place)
    }

    /// The clause that starts here: how many words it has, what it holds, and whether that goes
    /// on lines of its own.
    fn clause_at(&self, place: usize) -> Option<(usize, Clause, bool)> {
        let is_first = place == 0
            || self
                .token(place - 1)
                .is_some_and(|before| before.kind == TokenKind::OpenBracket)
            || self.is_keyword_at(place - 1, "as");
        let before = |words: &str| place > 0 && self.is_word_at(place - 1, words);
        let next = |words: &str| self.is_word_at(place + 1, words);
        let word = self.token(place)?.text.to_ascii_lowercase();
        let found = match word.as_str() {
            "select" => (self.select_length(place), Clause::List, true),
            "from" if !before("distinct delete") => (1, Clause::Tables, true),
            "where" | "having" => (1, Clause::Condition, true),
            "group" | "order" if next("by") && !before("within") => (2, Clause::List, true),
            "set" if place > 0 => (1, Clause::List, true),
            "values" if self.starts_rows(place) => (1, Clause::List, true),
            "returning" => (1, Clause::List, true),
            "window" => (1, Clause::List, true),
            "with" if is_first => (1 + usize::from(next("recursive")), Clause::List, true),
            "insert" | "replace" | "merge" if is_first || before("then") => (
                1 + self.words_after(place, "ignore into"),
                Clause::Inline,
                false,
            ),
            "update" if is_first => (1, Clause::Tables, false),
            "delete" if is_first => (1 + usize::from(next("from")), Clause::Tables, false),
            "limit" | "offset" => (1, Clause::Inline, false),
            "fetch" if next("first next") => (2, Clause::Inline, false),
            "union" | "except" | "intersect" => {
                (1 + usize::from(next("all distinct")), Clause::Inline, false)
            }
            "on" if next("conflict") => (2, Clause::Inline, false),
            "on" if next("duplicate") => (4, Clause::Inline, false),
            "when" if next("matched not") => (1, Clause::Inline, false),
            "for" if next("update share") => (2, Clause::Inline, false),
            _ => return None,
        };
        (place + found.0 <= self.code.len()).then_some(found)
    }

    /// `SELECT`, with the `DISTINCT`, `ALL` or `TOP 10` that stays beside it.
    fn select_length(&self, place: usize) -> usize {
        let mut end = place + 1;
        if self.is_word_at(end, "distinct all") {
            end += 1;
        }
        if self.is_word_at(end, "top")
            && self
                .token(end + 1)
                .is_some_and(|count| count.kind == TokenKind::Number)
        {
            end += 2 + self.words_after(end + 1, "percent");
        }
        end - place
    }

    /// How many of the words, in their order, follow the place.
    fn words_after(&self, place: usize, words: &str) -> usize {
        let mut count = 0;
        for word in words.split(' ') {
            if self.is_word_at(place + 1 + count, word) {
                count += 1;
            }
        }
        count
    }

    /// Whether `VALUES` starts rows, and is not MySQL's `VALUES(column)` of an update.
    fn starts_rows(&self, place: usize) -> bool {
        place == 0
            || !self
                .token(place - 1)
                .is_some_and(|before| matches!(before.kind, TokenKind::Operator | TokenKind::Comma))
    }
}

/// For each place, where the bracket or `CASE` there is closed; a closing bracket that closes one
/// has its own place.
fn closing_places(tokens: &[FormatToken<'_>], code: &[usize]) -> Vec<Option<usize>> {
    let mut closing = vec![None; code.len()];
    let mut open: Vec<usize> = Vec::new();
    for (place, index) in code.iter().enumerate() {
        let token = &tokens[*index];
        let is_keyword = token.kind == TokenKind::Keyword;
        if token.kind == TokenKind::OpenBracket || (is_keyword && token.is_word("case")) {
            open.push(place);
        } else if token.kind == TokenKind::CloseBracket {
            while let Some(opened) = open.pop() {
                if tokens[code[opened]].kind == TokenKind::OpenBracket {
                    closing[opened] = Some(place);
                    closing[place] = Some(place);
                    break;
                }
            }
        } else if is_keyword
            && token.is_word("end")
            && let Some(opened) = open.last().copied()
            && tokens[code[opened]].kind != TokenKind::OpenBracket
        {
            closing[opened] = Some(place);
            open.pop();
        }
    }
    closing
}

/// Whether the token is a string that goes on with the one on the line before it.
fn continues_text(tokens: &[FormatToken<'_>], index: usize) -> bool {
    tokens[index].kind == TokenKind::Text
        && tokens[index].has_line_break_before()
        && index > 0
        && tokens[index - 1].kind == TokenKind::Text
}

/// Gives every token its gap: the code the wanted ones, and the comments and markers between the
/// code their own. A comment on a line of its own keeps one, one at the end of a line stays there.
fn place_comments(
    tokens: &[FormatToken<'_>],
    spaces: &[bool],
    wanted: &[Option<WantedGap>],
) -> Vec<Gap> {
    let mut gaps = vec![Gap::Spaces(0); tokens.len()];
    let mut start = 0;
    while start < tokens.len() {
        // The comments from `start`, and the code after them.
        let end = (start..tokens.len())
            .find(|index| tokens[*index].kind.is_code())
            .unwrap_or(tokens.len());
        let after = wanted.get(end).copied().flatten();
        let continuation = after.map_or(Indentation::default(), |after| match after.gap {
            Gap::LineBreak(indentation) => indentation,
            Gap::Spaces(_) => after.continuation,
        });
        let is_on_one_line = after.is_some_and(|after| after.is_on_one_line);
        let mut wanted_break = match after.map(|after| after.gap) {
            Some(Gap::LineBreak(indentation)) => Some(indentation),
            _ => None,
        };
        let mut must_break = false;
        for index in start..end {
            let token = &tokens[index];
            let has_break_after = token.kind == TokenKind::LineComment
                || tokens
                    .get(index + 1)
                    .is_none_or(FormatToken::has_line_break_before);
            let on_line = Gap::Spaces(usize::from(spaces[index]));
            let is_marker = !token.kind.is_comment();
            gaps[index] = if must_break {
                wanted_break = None;
                Gap::LineBreak(continuation)
            } else if is_on_one_line || token.kind == TokenKind::VersionedCommentEnd {
                on_line
            } else if !is_marker && token.has_line_break_before() {
                wanted_break = None;
                Gap::LineBreak(continuation)
            } else if !is_marker && has_break_after {
                Gap::Spaces(1)
            } else if let Some(indentation) = wanted_break.take() {
                Gap::LineBreak(indentation)
            } else {
                on_line
            };
            must_break = token.kind == TokenKind::LineComment
                || (!is_on_one_line && !is_marker && has_break_after);
        }
        if end < tokens.len() {
            gaps[end] = if must_break {
                Gap::LineBreak(continuation)
            } else if end == start {
                after.map_or(Gap::Spaces(0), |after| after.gap)
            } else if let Some(indentation) = wanted_break {
                Gap::LineBreak(indentation)
            } else {
                Gap::Spaces(usize::from(spaces[end]))
            };
        }
        start = end + 1;
    }
    gaps
}

/// Keeps a word off the start of a line where SQL Server's tools, or the importer's scan, would
/// end the statement before it. Where the text or a comment before it has it there, it stays, and
/// a `GO` keeps the next token beside it, as alone it would end the batch.
fn keep_statement_whole(tokens: &[FormatToken<'_>], gaps: &mut [Gap]) {
    let mut statement = BatchStatement::default();
    for index in 0..tokens.len() {
        let token = &tokens[index];
        let is_line_start = matches!(gaps[index], Gap::LineBreak(_));
        let follows_line_comment = index > 0 && tokens[index - 1].kind == TokenKind::LineComment;
        if index > 0 && is_line_start && !follows_line_comment {
            let follows_go = tokens[index - 1].is_word("go")
                && (index == 1 || matches!(gaps[index - 1], Gap::LineBreak(_)));
            if follows_go || statement.would_end_before(token) {
                gaps[index] = Gap::Spaces(1);
            }
        }
        statement.take(token);
    }
}
