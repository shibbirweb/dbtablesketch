//! The 13 SQL fixtures the TypeScript importer is tested on, read where they are.

use std::path::PathBuf;

use sqlparser::dialect::{Dialect, MySqlDialect, PostgreSqlDialect};

/// The folder that holds every fixture, relative to the repository root.
const FIXTURE_FOLDER: &str = "apps/web/src/lib/core/ts-core/import/sql/fixtures";

pub struct Fixture {
    pub name: &'static str,
    pub relative_path: &'static str,
    /// `"mysql"` or `"postgresql"`.
    pub dialect_name: &'static str,
}

impl Fixture {
    pub fn path(&self) -> PathBuf {
        repository_root()
            .join(FIXTURE_FOLDER)
            .join(self.relative_path)
    }

    pub fn dialect(&self) -> Box<dyn Dialect> {
        match self.dialect_name {
            "mysql" => Box::new(MySqlDialect {}),
            "postgresql" => Box::new(PostgreSqlDialect {}),
            other => panic!("unknown dialect {other}"),
        }
    }

    pub fn is_mysql(&self) -> bool {
        self.dialect_name == "mysql"
    }
}

/// The repository root, two levels above this crate's manifest.
pub fn repository_root() -> PathBuf {
    PathBuf::from(env!("CARGO_MANIFEST_DIR"))
        .join("../..")
        .canonicalize()
        .expect("the repository root exists")
}

pub const FIXTURES: [Fixture; 13] = [
    Fixture {
        name: "online shop",
        relative_path: "shop-mysql.sql",
        dialect_name: "mysql",
    },
    Fixture {
        name: "online shop",
        relative_path: "shop-postgresql.sql",
        dialect_name: "postgresql",
    },
    Fixture {
        name: "PlanetScale",
        relative_path: "hosted-dumps/planetscale.sql",
        dialect_name: "mysql",
    },
    Fixture {
        name: "RDS MySQL",
        relative_path: "hosted-dumps/rds-mysql.sql",
        dialect_name: "mysql",
    },
    Fixture {
        name: "Neon",
        relative_path: "hosted-dumps/neon.sql",
        dialect_name: "postgresql",
    },
    Fixture {
        name: "RDS PostgreSQL",
        relative_path: "hosted-dumps/rds-postgresql.sql",
        dialect_name: "postgresql",
    },
    Fixture {
        name: "Supabase",
        relative_path: "hosted-dumps/supabase.sql",
        dialect_name: "postgresql",
    },
    Fixture {
        name: "Sakila",
        relative_path: "real-dumps/sakila/mysql.sql",
        dialect_name: "mysql",
    },
    Fixture {
        name: "Chinook",
        relative_path: "real-dumps/chinook/mysql.sql",
        dialect_name: "mysql",
    },
    Fixture {
        name: "MediaWiki",
        relative_path: "real-dumps/mediawiki/mysql.sql",
        dialect_name: "mysql",
    },
    Fixture {
        name: "Pagila",
        relative_path: "real-dumps/pagila/postgresql.sql",
        dialect_name: "postgresql",
    },
    Fixture {
        name: "Chinook",
        relative_path: "real-dumps/chinook/postgresql.sql",
        dialect_name: "postgresql",
    },
    Fixture {
        name: "AdventureWorks",
        relative_path: "real-dumps/adventureworks/postgresql.sql",
        dialect_name: "postgresql",
    },
];
