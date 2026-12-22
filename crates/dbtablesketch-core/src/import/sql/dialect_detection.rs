//! The SQL dialect a dump looks like (IM-02.1, DB-08.1; `detectSqlDialect` in `sql-importer.ts`):
//! each dialect has signs, and the one with more signs in the first 200,000 characters wins. The
//! signs are the TypeScript importer's regular expressions written as small matchers, so the
//! core needs no regular expression crate (it would grow `import.wasm`). `\b` and `/i` there are
//! ASCII only, as here.

use crate::model::Dialect;

/// How many characters (UTF-16 code units, as JavaScript counts) detection looks at.
pub const DETECTION_CHARACTERS: usize = 200_000;

/// The text's first [`DETECTION_CHARACTERS`] characters, as JavaScript's `slice(0, 200_000)`.
pub fn detection_sample(text: &str) -> &str {
    let mut units = 0;
    for (offset, character) in text.char_indices() {
        if units >= DETECTION_CHARACTERS {
            return &text[..offset];
        }
        units += character.len_utf16();
    }
    text
}

/// The dialect the SQL looks like, or `None` when it shows as many signs of each (none at all,
/// for example). A MariaDB sign makes it MariaDB unless PostgreSQL has more signs than MySQL; a tie
/// is MariaDB's too, since `uuid` is also a PostgreSQL sign (DB-02.3).
pub fn detect_sql_dialect(text: &str) -> Option<Dialect> {
    let sample = AsciiLowercaseText::new(detection_sample(text));
    let mysql = MYSQL_SIGNS.iter().filter(|sign| sign(&sample)).count();
    let postgresql = POSTGRESQL_SIGNS.iter().filter(|sign| sign(&sample)).count();
    if mysql >= postgresql && MARIADB_SIGNS.iter().any(|sign| sign(&sample)) {
        return Some(Dialect::Mariadb);
    }
    match mysql.cmp(&postgresql) {
        std::cmp::Ordering::Equal => None,
        std::cmp::Ordering::Greater => Some(Dialect::Mysql),
        std::cmp::Ordering::Less => Some(Dialect::Postgresql),
    }
}

/// Whether the text looks like SQL DDL (the SQL importer's `detects`):
/// `/\b(CREATE\s+(\w+\s+)*(TABLE|TYPE|INDEX|SCHEMA)|ALTER\s+TABLE|INSERT\s+INTO)\b/i` on the first
/// 200,000 characters.
pub fn looks_like_sql(text: &str) -> bool {
    let sample = AsciiLowercaseText::new(detection_sample(text));
    sample.word_starts("create").any(|start| {
        let mut position = start + "create".len();
        loop {
            let after_whitespace = sample.skip_whitespace(position);
            if after_whitespace == position {
                return false;
            }
            let word_end = sample.word_end(after_whitespace);
            let word = &sample.lowercase[after_whitespace..word_end];
            if matches!(word, "table" | "type" | "index" | "schema") {
                return true;
            }
            if word_end == after_whitespace {
                return false;
            }
            position = word_end;
        }
    }) || sample.has_words_apart(&["alter", "table"])
        || sample.has_words_apart(&["insert", "into"])
}

type Sign = fn(&AsciiLowercaseText) -> bool;

/// Signs of MySQL and MariaDB dumps.
const MYSQL_SIGNS: [Sign; 9] = [
    |sample| sample.lowercase.contains('`'),
    |sample| sample.has_word_then("engine", |rest| rest.starts_with('=')),
    |sample| sample.has_word("auto_increment"),
    |sample| sample.lowercase.contains("mysqldump") || sample.lowercase.contains("mariadb dump"),
    |sample| {
        sample.lowercase.match_indices("/*!").any(|(start, _)| {
            sample
                .bytes()
                .get(start + 3)
                .is_some_and(u8::is_ascii_digit)
        })
    },
    |sample| sample.has_word("unsigned"),
    |sample| sample.has_word("default charset"),
    |sample| {
        [
            "tinyint",
            "mediumint",
            "mediumtext",
            "longtext",
            "tinytext",
            "datetime",
        ]
        .iter()
        .any(|word| sample.has_word(word))
    },
    |sample| sample.has_word("lock tables"),
];

/// Signs that MySQL style SQL comes from MariaDB: its dump header, comments and server version.
const MARIADB_SIGNS: [Sign; 3] = [
    |sample| sample.lowercase.contains("mariadb dump"),
    // Only a capital M opens MariaDB's comment, so this one reads the text as written.
    |sample| {
        sample.original.match_indices("/*M!").any(|(start, _)| {
            sample
                .bytes()
                .get(start + 4)
                .is_some_and(u8::is_ascii_digit)
        })
    },
    |sample| {
        sample
            .lowercase
            .match_indices("-mariadb")
            .any(|(start, sign)| {
                start > 0
                    && sample.bytes()[start - 1].is_ascii_digit()
                    && !sample.is_word_byte_at(start + sign.len())
            })
    },
];

/// Signs of PostgreSQL dumps.
const POSTGRESQL_SIGNS: [Sign; 12] = [
    |sample| {
        sample.lowercase.contains("postgresql database dump")
            || sample.lowercase.contains("pg_dump")
    },
    |sample| {
        ["serial", "bigserial", "smallserial"]
            .iter()
            .any(|word| sample.has_word(word))
    },
    |sample| {
        sample.lowercase.match_indices("::").any(|(start, _)| {
            sample
                .bytes()
                .get(start + 2)
                .is_some_and(u8::is_ascii_alphabetic)
        })
    },
    |sample| sample.has_word("create type"),
    |sample| sample.has_word("comment on table") || sample.has_word("comment on column"),
    |sample| sample.has_word("owner to"),
    |sample| sample.has_word("search_path"),
    |sample| sample.has_word("character varying"),
    |sample| {
        [
            "time with time zone",
            "time without time zone",
            "timestamp with time zone",
            "timestamp without time zone",
        ]
        .iter()
        .any(|phrase| sample.has_word(phrase))
    },
    |sample| {
        ["jsonb", "bytea", "timestamptz", "uuid"]
            .iter()
            .any(|word| sample.has_word(word))
    },
    |sample| sample.word_starts("nextval(").next().is_some(),
    |sample| {
        sample.has_word("generated always as identity")
            || sample.has_word("generated by default as identity")
    },
];

/// The sample with ASCII letters lowered, so searches ignore case the way `/i` does (lowering
/// ASCII keeps every byte offset).
struct AsciiLowercaseText<'text> {
    original: &'text str,
    lowercase: String,
}

/// `\w` in a JavaScript regular expression without the `u` flag.
fn is_ascii_word_byte(byte: u8) -> bool {
    byte.is_ascii_alphanumeric() || byte == b'_'
}

/// `\s` in a JavaScript regular expression.
fn is_javascript_whitespace(character: char) -> bool {
    matches!(
        character,
        '\t' | '\n' | '\u{0b}' | '\u{0c}' | '\r' | ' ' | '\u{a0}' | '\u{1680}' | '\u{2000}'
            ..='\u{200a}'
                | '\u{2028}'
                | '\u{2029}'
                | '\u{202f}'
                | '\u{205f}'
                | '\u{3000}'
                | '\u{feff}'
    )
}

impl<'text> AsciiLowercaseText<'text> {
    fn new(text: &'text str) -> Self {
        Self {
            original: text,
            lowercase: text.to_ascii_lowercase(),
        }
    }

    fn bytes(&self) -> &[u8] {
        self.lowercase.as_bytes()
    }

    /// Whether a word boundary (`\b`) sits at `offset` between a word byte and the next one.
    fn is_word_byte_at(&self, offset: usize) -> bool {
        self.bytes()
            .get(offset)
            .is_some_and(|byte| is_ascii_word_byte(*byte))
    }

    /// Where `phrase` (lower case, starting and ending with a word character) starts after a word
    /// boundary.
    fn word_starts<'search>(
        &'search self,
        phrase: &'search str,
    ) -> impl Iterator<Item = usize> + 'search {
        self.lowercase
            .match_indices(phrase)
            .map(|(start, _)| start)
            .filter(|start| *start == 0 || !self.is_word_byte_at(start - 1))
    }

    /// `\b<phrase>\b`.
    fn has_word(&self, phrase: &str) -> bool {
        self.word_starts(phrase)
            .any(|start| !self.is_word_byte_at(start + phrase.len()))
    }

    /// `\b<word>\s*` followed by text that `rest_matches`.
    fn has_word_then(&self, word: &str, rest_matches: fn(&str) -> bool) -> bool {
        self.word_starts(word).any(|start| {
            let after_word = start + word.len();
            rest_matches(self.lowercase[after_word..].trim_start_matches(is_javascript_whitespace))
        })
    }

    /// `\b<first>\s+<second>\b` for each pair of words in order.
    fn has_words_apart(&self, words: &[&str; 2]) -> bool {
        let [first, second] = words;
        self.word_starts(first).any(|start| {
            let after_first = start + first.len();
            let after_whitespace = self.skip_whitespace(after_first);
            after_whitespace > after_first
                && self.lowercase[after_whitespace..].starts_with(second)
                && !self.is_word_byte_at(after_whitespace + second.len())
        })
    }

    /// The offset after any JavaScript whitespace at `offset`.
    fn skip_whitespace(&self, offset: usize) -> usize {
        let rest = &self.lowercase[offset..];
        offset + rest.len() - rest.trim_start_matches(is_javascript_whitespace).len()
    }

    /// The offset after the `\w` run at `offset`.
    fn word_end(&self, offset: usize) -> usize {
        offset
            + self.bytes()[offset..]
                .iter()
                .take_while(|byte| is_ascii_word_byte(**byte))
                .count()
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    /// One statement per sign, and the same statement without it, which shows no sign at all
    /// (`dialect-detection.test.ts`).
    const SIGNS: [(&str, Dialect, &str, &str); 6] = [
        (
            "SERIAL",
            Dialect::Postgresql,
            "CREATE TABLE orders (id SERIAL PRIMARY KEY);",
            "CREATE TABLE orders (id int PRIMARY KEY);",
        ),
        (
            "JSONB",
            Dialect::Postgresql,
            "CREATE TABLE orders (id int, details JSONB);",
            "CREATE TABLE orders (id int, details text);",
        ),
        (
            "a :: cast",
            Dialect::Postgresql,
            "CREATE TABLE orders (id int, status varchar(20) DEFAULT 'new'::text);",
            "CREATE TABLE orders (id int, status varchar(20) DEFAULT 'new');",
        ),
        (
            "a backtick name",
            Dialect::Mysql,
            "CREATE TABLE `orders` (id int);",
            "CREATE TABLE orders (id int);",
        ),
        (
            "AUTO_INCREMENT",
            Dialect::Mysql,
            "CREATE TABLE orders (id int AUTO_INCREMENT PRIMARY KEY);",
            "CREATE TABLE orders (id int PRIMARY KEY);",
        ),
        (
            "ENGINE=",
            Dialect::Mysql,
            "CREATE TABLE orders (id int) ENGINE=InnoDB;",
            "CREATE TABLE orders (id int);",
        ),
    ];

    #[test]
    fn db_08_1_each_sign_alone_is_detected_as_its_dialect() {
        // AC: DB-08.1
        for (sign, dialect, with_sign, without) in SIGNS {
            assert_eq!(detect_sql_dialect(without), None, "{sign}: {without}");
            assert_eq!(
                detect_sql_dialect(with_sign),
                Some(dialect),
                "{sign}: {with_sign}"
            );
        }
    }

    #[test]
    fn db_05_2_sql_with_no_signs_detects_no_dialect() {
        // AC: DB-05.2
        let signless = "CREATE TABLE plain (id int PRIMARY KEY, name varchar(50) NOT NULL);";
        assert_eq!(detect_sql_dialect(signless), None);
    }

    #[test]
    fn db_05_2_detection_reads_each_dialect_with_more_signs() {
        // AC: DB-05.2
        assert_eq!(
            detect_sql_dialect("CREATE TABLE orders (id SERIAL PRIMARY KEY, details JSONB);"),
            Some(Dialect::Postgresql)
        );
        assert_eq!(
            detect_sql_dialect(
                "CREATE TABLE `orders` (id int AUTO_INCREMENT PRIMARY KEY) ENGINE=InnoDB;"
            ),
            Some(Dialect::Mysql)
        );
    }

    // AC: DB-02.3
    #[test]
    fn db_02_3_each_mariadb_sign_is_detected_as_mariadb() {
        for text in [
            "-- MariaDB dump 10.20-12.3.4-MariaDB, for debian-linux-gnu (aarch64)",
            "CREATE TABLE `a` (id int) /*M!100616 COMMENT='x' */;",
            "-- Server version\t12.3.4-MariaDB-ubu2404\nCREATE TABLE `a` (id int);",
            // As many PostgreSQL signs (`uuid`) as MySQL ones (the backticks).
            "-- Server version\t12.3.4-MariaDB\nCREATE TABLE `a` (id uuid);",
        ] {
            assert_eq!(detect_sql_dialect(text), Some(Dialect::Mariadb), "{text}");
        }
    }

    // AC: DB-02.3
    #[test]
    fn db_02_3_mysql_style_sql_without_a_mariadb_sign_is_still_mysql() {
        for text in [
            "CREATE TABLE `a` (id int);",
            "ENGINE=InnoDB",
            "AUTO_INCREMENT",
            "-- mysqldump 10.13  Distrib 8.4.3",
            "/*!40101 SET NAMES utf8 */;",
            "id int UNSIGNED",
            "DEFAULT CHARSET=utf8mb4",
            "id TINYINT",
            "LOCK TABLES a WRITE;",
            // Near misses of the MariaDB signs.
            "CREATE TABLE `mariadb` (id int);",
            "CREATE TABLE `a` (id int); -- 12-mariadbs",
            "CREATE TABLE `a` (id int) /*m!100616 x */;",
            "CREATE TABLE `a` (id int) /*M! x */;",
        ] {
            assert_eq!(detect_sql_dialect(text), Some(Dialect::Mysql), "{text}");
        }
    }

    // AC: DB-02.3
    #[test]
    fn db_02_3_a_postgresql_dump_that_names_mariadb_in_a_comment_is_still_postgresql() {
        let text = "-- PostgreSQL database dump\n-- Moved from a MariaDB dump of 11.8.2-MariaDB\nCREATE TABLE a (id uuid, details jsonb);\nALTER TABLE a OWNER TO shop;";
        assert_eq!(detect_sql_dialect(text), Some(Dialect::Postgresql));
    }

    #[test]
    fn signs_need_word_boundaries_and_ignore_case() {
        assert_eq!(detect_sql_dialect("a mytinyint b"), None);
        assert_eq!(detect_sql_dialect("a TinyInt b"), Some(Dialect::Mysql));
        assert_eq!(detect_sql_dialect("engine  =x"), Some(Dialect::Mysql));
        assert_eq!(detect_sql_dialect("engine_x = 1"), None);
        assert_eq!(detect_sql_dialect("nextval ('a')"), None);
        assert_eq!(
            detect_sql_dialect("nextval('a')"),
            Some(Dialect::Postgresql)
        );
        assert_eq!(detect_sql_dialect("/*!40101 x */"), Some(Dialect::Mysql));
        assert_eq!(detect_sql_dialect("/*! x */"), None);
        assert_eq!(
            detect_sql_dialect("timestamp without time zone"),
            Some(Dialect::Postgresql)
        );
    }

    #[test]
    fn detection_looks_at_the_first_200000_characters_only() {
        let far = format!("{}JSONB", " ".repeat(DETECTION_CHARACTERS));
        assert_eq!(detect_sql_dialect(&far), None);
        let near = format!("{}JSONB", " ".repeat(DETECTION_CHARACTERS - 5));
        assert_eq!(detect_sql_dialect(&near), Some(Dialect::Postgresql));
        // A character outside the Basic Multilingual Plane counts as two, as in JavaScript.
        let wide = format!("{}JSONB", "\u{1f4e6}".repeat(DETECTION_CHARACTERS / 2 - 2));
        assert_eq!(detect_sql_dialect(&wide), None);
    }

    #[test]
    fn sql_is_recognized_by_its_statements() {
        for text in [
            "CREATE TABLE users (id int);",
            "create temporary table t (id int)",
            "CREATE UNIQUE INDEX a ON b (c);",
            "CREATE OR REPLACE TYPE mood AS ENUM ('ok');",
            "CREATE SCHEMA shop;",
            "-- comment\nALTER\n  TABLE users ADD x int;",
            "INSERT INTO users VALUES (1);",
            "CREATE TABLE(",
        ] {
            assert!(looks_like_sql(text), "{text}");
        }
        for text in [
            "SELECT 1;",
            "CREATE TABLES x",
            "CREATE a.b TABLE x",
            "RECREATE TABLE x",
            "ALTER TABLES",
            "{\"format\": \"dbtablesketch\"}",
        ] {
            assert!(!looks_like_sql(text), "{text}");
        }
    }
}
