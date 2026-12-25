//! The counts of CR-03.5 on the 28 SQL fixtures (tables, columns, relationships and indexes, from
//! spike #306's catalog, which the TypeScript importer gives too). sqlparser is pinned exactly
//! (CR-03.12), so a change here after an upgrade means the new version reads a dump differently:
//! look at what changed before moving the pin. This test reads only the SQL files, not the
//! payload fixtures, so it keeps checking the counts when those are written again.

#![cfg(feature = "import")]

use std::fs;
use std::path::Path;

use dbtablesketch_core::CoreEnvironment;
use dbtablesketch_core::import::{
    ImportInput, ImportStep, Importer, ParsedImport, SqlImporter, text_of,
};
use dbtablesketch_core::jobs::WorkSlice;

/// What CR-03.5 counts in one import.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
struct ImportCounts {
    tables: usize,
    columns: usize,
    relationships: usize,
    indexes: usize,
}

const fn counts(
    tables: usize,
    columns: usize,
    relationships: usize,
    indexes: usize,
) -> ImportCounts {
    ImportCounts {
        tables,
        columns,
        relationships,
        indexes,
    }
}

/// Each fixture (under `ts-core/import/sql/fixtures/`) with its counts.
const EXPECTED_COUNTS: [(&str, ImportCounts); 28] = [
    ("shop-mysql.sql", counts(3, 17, 2, 3)),
    ("shop-postgresql.sql", counts(3, 15, 2, 4)),
    ("hosted-dumps/planetscale.sql", counts(4, 18, 3, 3)),
    ("hosted-dumps/rds-mysql.sql", counts(3, 15, 2, 2)),
    ("hosted-dumps/neon.sql", counts(3, 14, 3, 3)),
    ("hosted-dumps/rds-postgresql.sql", counts(3, 14, 2, 3)),
    ("hosted-dumps/supabase.sql", counts(4, 19, 5, 3)),
    ("mariadb-dump/library.sql", counts(3, 19, 2, 2)),
    ("partitioned-tables/mysql.sql", counts(6, 16, 0, 4)),
    ("partitioned-tables/mariadb.sql", counts(6, 16, 0, 4)),
    ("sqlite-schema/library.sql", counts(5, 25, 4, 4)),
    ("real-dumps/sakila/mysql.sql", counts(16, 90, 22, 27)),
    ("real-dumps/chinook/mysql.sql", counts(11, 64, 11, 12)),
    ("real-dumps/mediawiki/mysql.sql", counts(66, 400, 0, 146)),
    ("real-dumps/pagila/postgresql.sql", counts(70, 476, 36, 140)),
    ("real-dumps/chinook/postgresql.sql", counts(11, 64, 11, 12)),
    (
        "real-dumps/adventureworks/postgresql.sql",
        counts(68, 456, 89, 23),
    ),
    (
        "sqlserver-scripts/adventureworks.sql",
        counts(71, 486, 90, 69),
    ),
    ("sqlserver-scripts/chinook.sql", counts(11, 64, 11, 12)),
    (
        "sqlserver-scripts/generate-scripts.sql",
        counts(3, 27, 2, 2),
    ),
    ("sqlserver-scripts/azure-sql.sql", counts(2, 10, 1, 1)),
    (
        "dump-commands/show-create-table-mysql.sql",
        counts(11, 66, 5, 10),
    ),
    ("quoted-types/postgresql.sql", counts(2, 18, 0, 0)),
    ("dump-commands/laravel-mysql.sql", counts(18, 149, 13, 29)),
    (
        "dump-commands/laravel-postgresql.sql",
        counts(22, 166, 7, 10),
    ),
    ("dump-commands/prisma-mysql.sql", counts(6, 28, 7, 5)),
    ("dump-commands/prisma-postgresql.sql", counts(6, 28, 7, 5)),
    (
        "dump-commands/rails-postgresql.sql",
        counts(19, 154, 12, 29),
    ),
];

/// A clock that never moves, so one slice reads the whole input.
struct StoppedClock;

impl CoreEnvironment for StoppedClock {
    fn now_milliseconds(&mut self) -> u64 {
        0
    }

    fn fill_random_bytes(&mut self, bytes: &mut [u8]) {
        bytes.fill(7);
    }
}

fn import_sql(text: String) -> ParsedImport {
    let mut parse = SqlImporter
        .start(ImportInput {
            text,
            bytes: Vec::new(),
            dialect: None,
            diagram_dialect: None,
            failed_statements: Vec::new(),
        })
        .expect("this build reads the format");
    let mut environment = StoppedClock;
    loop {
        let mut slice = WorkSlice::new(&mut environment);
        match parse.advance(&mut slice) {
            Ok(ImportStep::Finished(parsed)) => return *parsed,
            Ok(ImportStep::Working { .. }) => {}
            Err(failure) => panic!("the import fails: {failure:?}"),
        }
    }
}

fn counts_of(parsed: &ParsedImport) -> ImportCounts {
    let tables = &parsed.schema.tables;
    ImportCounts {
        tables: tables.len(),
        columns: tables.iter().map(|table| table.columns.len()).sum(),
        relationships: parsed.schema.relationships.len(),
        indexes: tables.iter().map(|table| table.indexes.len()).sum(),
    }
}

// AC: CR-03.5
// AC: CR-03.12
#[test]
fn every_sql_fixture_keeps_its_counts_on_the_pinned_sqlparser() {
    let fixture_folder = Path::new(env!("CARGO_MANIFEST_DIR"))
        .join("../../apps/web/src/lib/core/ts-core/import/sql/fixtures");
    let mut changed = Vec::new();
    for (fixture_path, expected) in EXPECTED_COUNTS {
        let bytes = fs::read(fixture_folder.join(fixture_path))
            .unwrap_or_else(|error| panic!("{fixture_path} can be read: {error}"));
        let actual = counts_of(&import_sql(text_of(&bytes)));
        if actual != expected {
            changed.push(format!(
                "{fixture_path}: expected {expected:?}, read {actual:?}"
            ));
        }
    }
    assert!(
        changed.is_empty(),
        "The SQL import counts changed. If sqlparser was upgraded, the new version reads these dumps differently; check the change before moving the pin (CR-03.12).\n{}",
        changed.join("\n")
    );
}
