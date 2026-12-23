//! The words SQLite does not read as a plain name (`sqlite-reserved-words.ts`), shared by the
//! values check (DB-10.8) and the SQL writer (DB-10.5).

/// Words `sqlite3` 3.51.0 refuses as a bare column name in a check, of the keywords at
/// <https://www.sqlite.org/lang_keywords.html>, and the three it reads there as today's date or
/// time.
pub const WORDS_NEEDING_QUOTES: &str = "add all alter and as autoincrement between case cast check \
    collate commit constraint create current_date current_time current_timestamp default \
    deferrable delete distinct drop else escape except exists foreign from group having in index \
    insert intersect into is isnull join limit not nothing notnull null on or order primary raise \
    references returning select set table then to transaction union unique update using values \
    when where";

/// Words it refuses in a bare type name, though it takes them as a column name in a check.
const MORE_WORDS_NEEDING_QUOTES_IN_TYPES: &str =
    "cross full indexed inner left natural outer right";

/// Whether the words, written with spaces between them, hold this one in any letter case.
pub fn holds_word(words: &str, wanted: &str) -> bool {
    words
        .split_whitespace()
        .any(|word| word.eq_ignore_ascii_case(wanted))
}

/// Whether the word must be quoted as a column name in a check, in any letter case.
pub fn needs_quotes_as_name(word: &str) -> bool {
    holds_word(WORDS_NEEDING_QUOTES, word)
}

/// Whether the word must be quoted in a type name, in any letter case.
pub fn needs_quotes_in_type(word: &str) -> bool {
    needs_quotes_as_name(word) || holds_word(MORE_WORDS_NEEDING_QUOTES_IN_TYPES, word)
}
