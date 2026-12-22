//! SQLite's type affinity (DB-10.3; `sqlite-affinity.ts` in the TypeScript core): SQLite takes any
//! type name and reads only the affinity the name gives, by the rules of
//! <https://www.sqlite.org/datatype3.html>, section 3.1.

/// The affinity a type name gives a SQLite column.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum SqliteAffinity {
    /// Whole numbers.
    Integer,
    /// Text.
    Text,
    /// Values kept as given.
    Blob,
    /// Floating point numbers.
    Real,
    /// Numbers of any kind.
    Numeric,
}

impl SqliteAffinity {
    /// The affinity's name, as the type descriptions write it.
    pub const fn name(self) -> &'static str {
        match self {
            Self::Integer => "integer",
            Self::Text => "text",
            Self::Blob => "blob",
            Self::Real => "real",
            Self::Numeric => "numeric",
        }
    }
}

/// The rules in SQLite's order: the first whose text the name contains wins.
const AFFINITY_RULES: &[(SqliteAffinity, &[&str])] = &[
    (SqliteAffinity::Integer, &["int"]),
    (SqliteAffinity::Text, &["char", "clob", "text"]),
    (SqliteAffinity::Blob, &["blob"]),
    (SqliteAffinity::Real, &["real", "floa", "doub"]),
];

/// The affinity SQLite gives a type name, ignoring case; no name is blob (`sqliteAffinity`).
pub fn sqlite_affinity(type_name: &str) -> SqliteAffinity {
    let wanted = type_name.trim().to_lowercase();
    if wanted.is_empty() {
        return SqliteAffinity::Blob;
    }
    AFFINITY_RULES
        .iter()
        .find(|(_, names_containing)| names_containing.iter().any(|part| wanted.contains(part)))
        .map_or(SqliteAffinity::Numeric, |(affinity, _)| *affinity)
}

#[cfg(test)]
mod tests {
    use std::collections::BTreeMap;

    use super::*;
    use crate::model::Dialect;
    use crate::type_catalog::catalog_types;

    const DOCUMENTED_AFFINITIES: &str =
        include_str!("../../../../packages/core-protocol/fixtures/catalog/sqlite-affinity.json");

    // AC: DB-10.3
    #[test]
    fn any_type_name_gets_the_affinity_sqlite_gives_it() {
        let documented: BTreeMap<String, String> =
            serde_json::from_str(DOCUMENTED_AFFINITIES).expect("the affinity file is JSON");
        assert!(documented.len() > 25);
        for (type_name, affinity) in &documented {
            assert_eq!(sqlite_affinity(type_name).name(), affinity, "{type_name:?}");
        }
    }

    // AC: DB-10.2
    #[test]
    fn every_sqlite_type_describes_the_affinity_its_names_give() {
        assert!(!catalog_types(Dialect::Sqlite).is_empty());
        for catalog_type in catalog_types(Dialect::Sqlite) {
            for name in std::iter::once(&catalog_type.name).chain(catalog_type.aliases) {
                let ending = format!(", {} affinity", sqlite_affinity(name).name());
                assert!(catalog_type.description.ends_with(&ending), "{name}");
            }
        }
    }
}
