//! What a word of a statement is: a keyword, a data type, a function or a name, by its place and
//! the dialect's lists (TL-01.2, TL-01.4). When in doubt it is a name: a keyword left as written
//! is harmless, while a name in another case can be another name to the database.

use super::tokens::{FormatToken, TokenKind, is_postgresql_comparison};
use crate::import::sql::flavor_of_dialect;
use crate::model::Dialect;
use crate::sqlite_reserved_words::holds_word;
use crate::type_catalog::{catalog_functions, catalog_types};

/// Words that are keywords wherever a name could not be written without quotes.
const KEYWORDS: &str = "all alter and any as asc between by case check collate constraint create \
    cross current_date current_time current_timestamp current_user default delete desc distinct \
    drop else end escape except exists false fetch for foreign from full grant group having ilike \
    in inner insert intersect into is isnull join lateral leading left like limit natural not \
    notnull null offset on or order outer over primary references returning right select set \
    similar some table then to trailing true union unique update using values when where window \
    with";

/// Words that are keywords as a statement's first one.
const FIRST_WORDS: &str = "alter analyze attach backup begin call comment commit copy create \
    deallocate declare delete deny describe detach do drop else end exec execute explain go grant \
    if insert lock merge optimize pragma prepare print raiserror refresh reindex release rename \
    replace reset restore return revoke rollback savepoint security select set show start \
    truncate unlock update use vacuum values with";

/// First words of the statements that define things, where more words are keywords.
const DEFINING_WORDS: &str = "alter comment create drop";

/// Words that are keywords together, in any statement.
const PHRASES: &[&str] = &[
    "at time zone",
    "cross apply",
    "current row",
    "do nothing",
    "do update",
    "duplicate key update",
    "first row only",
    "first rows only",
    "for share",
    "group by",
    "if exists",
    "if not exists",
    "insert ignore",
    "lock tables",
    "next row only",
    "next rows only",
    "nulls first",
    "nulls last",
    "on conflict",
    "order by",
    "outer apply",
    "partition by",
    "range between",
    "replace into",
    "rows between",
    "rows only",
    "set names",
    "unbounded following",
    "unbounded preceding",
    "union all",
    "unlock tables",
    "with recursive",
    "with ties",
    "within group",
];

/// Words that are keywords together in a statement that defines something.
const DEFINING_PHRASES: &[&str] = &[
    "add column",
    "add constraint",
    "add index",
    "add key",
    "alter column",
    "alter table only",
    "always as",
    "always as identity",
    "by default as identity",
    "cache",
    "character set",
    "comment on",
    "cycle",
    "data type",
    "default character set",
    "default charset",
    "deferrable initially deferred",
    "drop column",
    "drop constraint",
    "drop index",
    "foreign key",
    "fulltext index",
    "fulltext key",
    "generated always as",
    "increment by",
    "initially deferred",
    "initially immediate",
    "materialized view",
    "match full",
    "match simple",
    "no action",
    "no cycle",
    "no maxvalue",
    "no minvalue",
    "not deferrable",
    "not valid",
    "on delete cascade",
    "on delete restrict",
    "on update cascade",
    "on update restrict",
    "or alter",
    "or replace",
    "owned by",
    "owner to",
    "partition of",
    "primary key",
    "primary key autoincrement",
    "primary key clustered",
    "primary key nonclustered",
    "row level security",
    "set data type",
    "spatial index",
    "spatial key",
    "start with",
    "unique clustered",
    "unique index",
    "unique key",
    "unique nonclustered",
    "without rowid",
];

/// Words that are keywords in a statement that defines something, where no name can stand.
const DEFINING_KEYWORDS: &str = "add auto_increment autoincrement cascade change charset clustered \
    column comment engine extension identity if include index key modify nonclustered only \
    persisted restrict rowguidcol schema sequence stored temp temporary trigger type unsigned view \
    virtual zerofill database function procedure rename";

/// After one of these a name follows.
const WORDS_BEFORE_NAMES: &str = "table into references constraint column index key view sequence \
    type schema extension exists only update join from add modify change database trigger function \
    procedure to on using tables";

/// Words that go on with a data type of several words.
const TYPE_ENDINGS: &str = "varying precision unsigned signed zerofill";

/// Calls no dialect's list of default values has.
const COMMON_FUNCTIONS: &str = "avg cast coalesce concat count date_trunc extract greatest ifnull \
    isnull least length lower max min nullif round row_number rank dense_rank lag lead \
    string_agg group_concat substring sum trim upper";

/// Tells the kind of every word of a statement. `is_routine` leaves out the rules that read a
/// table's or an index's definition, since a body can hold anything.
pub fn classify_words(tokens: &mut [FormatToken<'_>], dialect: Dialect, is_routine: bool) {
    let code: Vec<usize> = (0..tokens.len())
        .filter(|index| tokens[*index].kind.is_code())
        .collect();
    let mut classifier = WordClassifier {
        dialect,
        is_defining: !is_routine
            && code
                .first()
                .is_some_and(|first| holds_word(DEFINING_WORDS, tokens[*first].text)),
        code: &code,
        tokens,
        brackets: Vec::new(),
        phrase_end: 0,
        type_state: TypeState::Outside,
    };
    for place in 0..code.len() {
        classifier.classify(place);
    }
}

/// Whether a statement defines a routine or a trigger, whose body holds statements of its own.
pub fn is_routine(tokens: &[FormatToken<'_>]) -> bool {
    let mut words = tokens
        .iter()
        .filter(|token| token.kind.is_code())
        .take(16)
        .map(|token| token.text);
    if !words
        .next()
        .is_some_and(|first| holds_word("create alter", first))
    {
        return false;
    }
    for word in words {
        if holds_word("procedure proc function trigger event package", word) {
            return true;
        }
        if word == "("
            || holds_word(
                "table view index sequence type schema database extension user role policy rule \
                 materialized unique",
                word,
            )
        {
            return false;
        }
    }
    false
}

/// An open bracket.
struct OpenBracket {
    /// Whether it holds the definition of a table's columns.
    is_table_body: bool,
    /// Whether it is the bracket of a `CAST(`.
    is_cast: bool,
    /// The place of the first token of the current entry.
    entry_start: usize,
}

/// Whether the words being read are a data type.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
enum TypeState {
    Outside,
    /// Just after a word of a type, or its parameters, at this depth of brackets.
    After(usize),
}

struct WordClassifier<'statement, 'text> {
    dialect: Dialect,
    is_defining: bool,
    /// The places of the tokens that are code.
    code: &'statement [usize],
    tokens: &'statement mut [FormatToken<'text>],
    brackets: Vec<OpenBracket>,
    /// Up to this place the words were told by a phrase.
    phrase_end: usize,
    type_state: TypeState,
}

impl<'text> WordClassifier<'_, 'text> {
    fn token(&self, place: usize) -> Option<&FormatToken<'text>> {
        self.code.get(place).map(|index| &self.tokens[*index])
    }

    fn is_word_at(&self, place: usize, word: &str) -> bool {
        self.token(place).is_some_and(|token| token.is_word(word))
    }

    fn is_kind_at(&self, place: usize, kind: TokenKind) -> bool {
        self.token(place).is_some_and(|token| token.kind == kind)
    }

    fn is_any_word_at(&self, place: usize, words: &str) -> bool {
        self.token(place)
            .is_some_and(|token| token.is_unquoted_word() && holds_word(words, token.text))
    }

    fn classify(&mut self, place: usize) {
        let Some(token) = self.token(place).copied() else {
            return;
        };
        match token.kind {
            TokenKind::Identifier => {
                let kind = self.kind_of_word(place, token);
                self.type_state = if kind == TokenKind::DataType {
                    TypeState::After(self.brackets.len())
                } else {
                    TypeState::Outside
                };
                self.tokens[self.code[place]].kind = kind;
            }
            TokenKind::OpenBracket => {
                let is_table_body = self.is_defining
                    && self.brackets.is_empty()
                    && opens_table_body(self.tokens, self.code, place);
                self.brackets.push(OpenBracket {
                    is_table_body,
                    is_cast: place > 0 && self.is_any_word_at(place - 1, "cast try_cast"),
                    entry_start: place + 1,
                });
            }
            TokenKind::CloseBracket => {
                self.brackets.pop();
            }
            TokenKind::Comma => {
                if let Some(bracket) = self.brackets.last_mut() {
                    bracket.entry_start = place + 1;
                }
            }
            _ => {}
        }
        let depth = self.brackets.len();
        let is_in_type = match self.type_state {
            TypeState::After(type_depth) => {
                depth > type_depth
                    || matches!(token.kind, TokenKind::Identifier | TokenKind::CloseBracket)
            }
            TypeState::Outside => false,
        };
        if !is_in_type {
            self.type_state = TypeState::Outside;
        }
    }

    fn kind_of_word(&mut self, place: usize, token: FormatToken<'text>) -> TokenKind {
        if place < self.phrase_end {
            return TokenKind::Keyword;
        }
        if self.is_fixed(place, token) {
            return TokenKind::FixedWord;
        }
        if self.is_part_of_a_longer_name(place, token) {
            return TokenKind::Identifier;
        }
        if place == 0 && holds_word(FIRST_WORDS, token.text) {
            self.take_phrase(place);
            return TokenKind::Keyword;
        }
        if self.is_type(place, token) {
            return TokenKind::DataType;
        }
        if self.starts_table_entry(place) {
            return if self.take_entry_phrase(place) {
                TokenKind::Keyword
            } else {
                TokenKind::Identifier
            };
        }
        if self.take_phrase(place) {
            return TokenKind::Keyword;
        }
        let is_called = self.is_kind_at(place + 1, TokenKind::OpenBracket);
        let is_after_name_word = place > 0
            && self.is_any_word_at(place - 1, WORDS_BEFORE_NAMES)
            && self.is_kind_at(place - 1, TokenKind::Keyword);
        // MySQL's `ON DUPLICATE KEY UPDATE total = VALUES(total)`.
        let is_call_of_values =
            token.is_word("values") && place > 0 && self.is_kind_at(place - 1, TokenKind::Operator);
        if is_called
            && (is_call_of_values || holds_word("left right replace if", token.text))
            && !is_after_name_word
        {
            return TokenKind::Function;
        }
        if holds_word(KEYWORDS, token.text) {
            return TokenKind::Keyword;
        }
        if is_after_name_word && !self.goes_on_after_name_word(place) {
            return TokenKind::Identifier;
        }
        if self.is_defining && self.brackets.len() <= 1 && holds_word(DEFINING_KEYWORDS, token.text)
        {
            return TokenKind::Keyword;
        }
        if is_called && self.is_function(place, token) {
            return TokenKind::Function;
        }
        TokenKind::Identifier
    }

    /// `ADD INDEX`, `DROP TYPE`: after some words a keyword can follow as well as a name.
    fn goes_on_after_name_word(&self, place: usize) -> bool {
        self.is_defining
            && self.is_any_word_at(place - 1, "add change modify")
            && self.is_any_word_at(place, "index key column")
    }

    /// A variable, a placeholder's name, the prefix of a string or a word that touches a number.
    fn is_fixed(&self, place: usize, token: FormatToken<'_>) -> bool {
        let is_joined_after = place > 0
            && !token.has_space_before()
            && self.token(place - 1).is_some_and(|before| {
                before.kind == TokenKind::Number
                    || (matches!(before.kind, TokenKind::Symbol | TokenKind::Operator)
                        && (matches!(before.text, ":" | "{" | "\\")
                            || (before.text.ends_with(['@', '#'])
                                && !is_postgresql_comparison(
                                    before.text,
                                    flavor_of_dialect(self.dialect),
                                ))))
            });
        let is_prefix = self
            .token(place + 1)
            .is_some_and(|after| after.kind == TokenKind::Text && !after.has_space_before());
        is_joined_after || is_prefix || token.text.contains(['@', '#', '$'])
    }

    /// A word of `shop.orders`.
    fn is_part_of_a_longer_name(&self, place: usize, token: FormatToken<'_>) -> bool {
        let is_after_period = place > 0
            && !token.has_space_before()
            && self
                .token(place - 1)
                .is_some_and(|before| before.text == ".");
        let is_before_period = self
            .token(place + 1)
            .is_some_and(|after| after.text == "." && !after.has_space_before());
        is_after_period || is_before_period
    }

    /// Takes the longest phrase that starts here.
    fn take_phrase(&mut self, place: usize) -> bool {
        let common = self.phrase_length(place, PHRASES);
        let defining = if self.is_defining {
            self.phrase_length(place, DEFINING_PHRASES)
        } else {
            0
        };
        let length = common.max(defining);
        self.phrase_end = self.phrase_end.max(place + length);
        length > 0
    }

    fn phrase_length(&self, place: usize, phrases: &[&str]) -> usize {
        phrases
            .iter()
            .filter(|phrase| {
                phrase
                    .split(' ')
                    .enumerate()
                    .all(|(index, word)| self.is_word_at(place + index, word))
            })
            .map(|phrase| phrase.split(' ').count())
            .max()
            .unwrap_or(0)
    }

    /// Whether the word is the first of an entry of a table's definition.
    fn starts_table_entry(&self, place: usize) -> bool {
        self.brackets
            .last()
            .is_some_and(|bracket| bracket.is_table_body && bracket.entry_start == place)
    }

    /// Whether the entry that starts here is no column: a key, an index or a constraint.
    fn take_entry_phrase(&mut self, place: usize) -> bool {
        if self.is_any_word_at(
            place,
            "constraint check like exclude unique primary foreign",
        ) {
            self.take_phrase(place);
            return true;
        }
        if self.is_any_word_at(place, "fulltext spatial") {
            return self.take_phrase(place);
        }
        // `KEY name (column)` is an index and `key varchar(10)` a column.
        self.is_any_word_at(place, "key index")
            && (self.is_kind_at(place + 1, TokenKind::OpenBracket)
                || (self.is_kind_at(place + 2, TokenKind::OpenBracket)
                    && !self
                        .token(place + 1)
                        .is_some_and(|name| is_type_word(self.dialect, name))))
    }

    fn is_type(&self, place: usize, token: FormatToken<'_>) -> bool {
        if self.type_state == TypeState::After(self.brackets.len()) {
            let is_zone_word = (holds_word("with without", token.text)
                && self.is_any_word_at(place + 1, "time local"))
                || (token.is_word("local") && self.is_word_at(place + 1, "time"))
                || (token.is_word("time") && self.is_word_at(place + 1, "zone"))
                || (token.is_word("zone") && self.is_word_at(place - 1, "time"));
            if is_zone_word || holds_word(TYPE_ENDINGS, token.text) {
                return true;
            }
        }
        place > 0 && self.is_type_place(place) && is_type_word(self.dialect, &token)
    }

    /// Whether a data type stands here: after a column's name, `::`, `CAST(x AS` and the like.
    fn is_type_place(&self, place: usize) -> bool {
        if self
            .token(place - 1)
            .is_some_and(|before| before.text == "::")
            || self.is_any_word_at(place - 1, "returns")
        {
            return true;
        }
        let innermost = self.brackets.last();
        if innermost.is_some_and(|bracket| bracket.is_cast) {
            return self.is_word_at(place - 1, "as");
        }
        if innermost
            .is_some_and(|bracket| bracket.is_table_body && bracket.entry_start + 1 == place)
        {
            return !self.is_kind_at(place - 1, TokenKind::Keyword);
        }
        // `ADD COLUMN name type`, `ALTER COLUMN name TYPE type`, `CREATE DOMAIN name AS type`.
        self.is_defining
            && self.brackets.is_empty()
            && ((self.is_word_at(place - 1, "type")
                && self.is_kind_at(place - 1, TokenKind::Keyword)
                && !self.is_any_word_at(0, "create drop"))
                || (place > 1
                    && self.is_any_word_at(place - 2, "add column modify")
                    && self.is_kind_at(place - 2, TokenKind::Keyword)
                    && !self.is_kind_at(place - 1, TokenKind::Keyword)))
    }

    /// Whether a word before a bracket is a call: right before it, or known to be a function.
    fn is_function(&self, place: usize, token: FormatToken<'_>) -> bool {
        if place > 0 && self.is_any_word_at(place - 1, "with") {
            return false;
        }
        // `WITH recent (id) AS (...)`, `, older (id) AS (...)`: a name, whatever is before it.
        let is_adjacent = self
            .token(place + 1)
            .is_some_and(|bracket| !bracket.has_space_before());
        let is_known = holds_word(COMMON_FUNCTIONS, token.text)
            || catalog_functions(self.dialect)
                .iter()
                .any(|function| function.eq_ignore_ascii_case(token.text));
        is_known || (is_adjacent && !self.is_named_query(place))
    }

    /// Whether the brackets after the word list the columns of a `WITH` query.
    fn is_named_query(&self, place: usize) -> bool {
        self.is_word_at(0, "with") && {
            let mut depth = 0_usize;
            let mut end = place + 1;
            while let Some(token) = self.token(end) {
                match token.kind {
                    TokenKind::OpenBracket => depth += 1,
                    TokenKind::CloseBracket => depth -= 1,
                    _ => {}
                }
                if depth == 0 || end > place + 200 {
                    break;
                }
                end += 1;
            }
            self.is_word_at(end + 1, "as") && self.is_kind_at(end + 2, TokenKind::OpenBracket)
        }
    }
}

/// Whether the bracket at `place` holds the columns of a `CREATE TABLE`.
pub fn opens_table_body(tokens: &[FormatToken<'_>], code: &[usize], place: usize) -> bool {
    let word_at = |index: usize| code.get(index).map(|token| tokens[*token]);
    if !word_at(0).is_some_and(|first| first.is_word("create")) || place < 2 {
        return false;
    }
    let is_table = (1..place.min(6))
        .take_while(|index| !word_at(*index).is_some_and(|token| token.is_word("as")))
        .any(|index| word_at(index).is_some_and(|token| token.is_word("table")));
    let has_no_bracket_before = (1..place)
        .all(|index| word_at(index).is_some_and(|token| token.kind != TokenKind::OpenBracket));
    let is_after_name = word_at(place - 1).is_some_and(|before| {
        matches!(
            before.kind,
            TokenKind::QuotedName | TokenKind::Identifier | TokenKind::FixedWord
        )
    });
    let is_query = word_at(place + 1).is_some_and(|next| next.is_word("select"));
    is_table && has_no_bracket_before && is_after_name && !is_query
}

/// Whether the word is one of the dialect's types, or the first word of one.
fn is_type_word(dialect: Dialect, word: &FormatToken<'_>) -> bool {
    word.is_unquoted_word()
        && catalog_types(dialect).iter().any(|catalog_type| {
            std::iter::once(&catalog_type.name)
                .chain(catalog_type.aliases)
                .any(|name| {
                    name.split(' ')
                        .next()
                        .is_some_and(|first| first.eq_ignore_ascii_case(word.text))
                })
        })
}
