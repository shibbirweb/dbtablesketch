//! `results/extraction.md`: the extracted counts next to the TypeScript importer's and the
//! catalog's, then per dump the names that differ.

use std::collections::BTreeSet;
use std::fmt::Write as _;

use crate::extraction::ExtractedDump;
use crate::fixtures::Fixture;
use crate::reference_counts::{CatalogCounts, TypescriptCounts};

/// How many names of one kind a differences list shows before it says how many more there are.
const NAME_LIST_LIMIT: usize = 25;

pub struct DumpExtraction<'a> {
    pub fixture: &'static Fixture,
    pub extracted: ExtractedDump,
    pub typescript: Option<&'a TypescriptCounts>,
    pub catalog: Option<CatalogCounts>,
}

/// A name as the comparison reads it: lower case, without whitespace, so an expression printed
/// by sqlparser (`lower((email)::TEXT)`) and by the TypeScript importer compare equal.
fn comparable(name: &str) -> String {
    name.chars()
        .filter(|character| !character.is_whitespace())
        .flat_map(char::to_lowercase)
        .collect()
}

/// The names in `left` that `right` does not have, compared as `comparable` reads them, each
/// counted as often as it is missing (an index or relationship can be written twice).
fn missing_from(left: &[String], right: &[String]) -> Vec<String> {
    let mut remaining: Vec<String> = right.iter().map(|name| comparable(name)).collect();
    let mut missing = Vec::new();
    for name in left {
        let key = comparable(name);
        match remaining.iter().position(|candidate| candidate == &key) {
            Some(position) => {
                remaining.swap_remove(position);
            }
            None => missing.push(name.clone()),
        }
    }
    missing
}

/// One cell: the sqlparser number, then each reference; bold when sqlparser differs from one.
fn count_cell(extracted: usize, references: &[Option<usize>]) -> String {
    let differs = references
        .iter()
        .flatten()
        .any(|reference| *reference != extracted);
    let mut cell = if differs {
        format!("**{extracted}**")
    } else {
        extracted.to_string()
    };
    for reference in references {
        match reference {
            Some(value) => {
                let _ = write!(cell, " / {value}");
            }
            None => cell.push_str(" / n/a"),
        }
    }
    cell
}

impl DumpExtraction<'_> {
    fn four_counts(&self) -> [usize; 4] {
        [
            self.extracted.table_names.len(),
            self.extracted.column_names.len(),
            self.extracted.relationship_names.len(),
            self.extracted.index_names.len(),
        ]
    }

    fn typescript_four_counts(&self) -> Option<[usize; 4]> {
        self.typescript.map(|typescript| {
            [
                typescript.table_names.len(),
                typescript.column_names.len(),
                typescript.relationship_names.len(),
                typescript.index_names.len(),
            ]
        })
    }

    fn catalog_four_counts(&self) -> Option<[usize; 4]> {
        self.catalog.as_ref().map(|catalog| {
            [
                catalog.tables,
                catalog.columns,
                catalog.relationships,
                catalog.indexes,
            ]
        })
    }

    fn matches_catalog(&self) -> bool {
        self.catalog_four_counts() == Some(self.four_counts())
    }

    fn matches_typescript(&self) -> bool {
        self.typescript_four_counts() == Some(self.four_counts())
    }
}

pub fn extraction_report(dumps: &[DumpExtraction], typescript_problem: Option<&str>) -> String {
    let mut report = String::from(
        "# Extraction\n\n\
         Written by `cargo run --release` in `spikes/sqlparser-coverage` (sqlparser 0.64.0); \
         rewritten on every run. `src/extraction.rs` reads tables, columns, relationships, \
         indexes, comments and enums out of the statements that parsed (see \
         `parse-coverage.md`) and counts them the way the diagram model keeps them. Each cell \
         is sqlparser / TypeScript importer / catalog (four counts) or sqlparser / TypeScript \
         importer (the rest); **bold** marks a sqlparser number that differs from a reference. \
         The TypeScript numbers come from `typescript-counts.json` (`typescript-counts.ts`), \
         the catalog numbers from `real-dumps.test.ts` and `hosted-dumps.test.ts` (`n/a`: none \
         on record).\n\n",
    );
    if let Some(problem) = typescript_problem {
        let _ = writeln!(report, "TypeScript counts missing: {problem}\n");
    }
    report.push_str(
        "## Counts\n\n\
         | Dump | Dialect | Tables | Columns | Relationships | Indexes | Table comments | Column comments | Enums | Enum columns |\n\
         |---|---|---|---|---|---|---|---|---|---|\n",
    );
    for dump in dumps {
        let counts = dump.four_counts();
        let typescript = dump.typescript_four_counts();
        let catalog = dump.catalog_four_counts();
        let mut cells = Vec::new();
        for (index, extracted) in counts.iter().enumerate() {
            cells.push(count_cell(
                *extracted,
                &[
                    typescript.map(|values| values[index]),
                    catalog.map(|values| values[index]),
                ],
            ));
        }
        let typescript_counts = dump.typescript;
        cells.push(count_cell(
            dump.extracted.commented_table_names.len(),
            &[typescript_counts.map(|values| values.commented_table_names.len())],
        ));
        cells.push(count_cell(
            dump.extracted.commented_column_names.len(),
            &[typescript_counts.map(|values| values.commented_column_names.len())],
        ));
        cells.push(count_cell(
            dump.extracted.enum_names.len(),
            &[typescript_counts.map(|values| values.enums)],
        ));
        cells.push(count_cell(
            dump.extracted.enum_column_count,
            &[typescript_counts.map(|values| values.enum_columns)],
        ));
        let _ = writeln!(
            report,
            "| {} (`{}`) | {} | {} |",
            dump.fixture.name,
            dump.fixture.relative_path,
            dump.fixture.dialect_name,
            cells.join(" | "),
        );
    }

    let catalog_matches = dumps.iter().filter(|dump| dump.matches_catalog()).count();
    let catalog_dumps = dumps.iter().filter(|dump| dump.catalog.is_some()).count();
    let typescript_matches = dumps
        .iter()
        .filter(|dump| dump.matches_typescript())
        .count();
    let either_matches = dumps
        .iter()
        .filter(|dump| dump.matches_catalog() || dump.matches_typescript())
        .count();
    let _ = writeln!(
        report,
        "\nOn all four counts (tables, columns, relationships, indexes): {catalog_matches} of \
         {catalog_dumps} dumps with catalog counts match the catalog, {typescript_matches} of {} \
         match the TypeScript importer, {either_matches} of {} match one or the other.",
        dumps.len(),
        dumps.len(),
    );

    report.push_str(
        "\n## Differences\n\n\
         Per dump with a difference from the TypeScript importer: the names only sqlparser has \
         and the names only the TypeScript importer has (the catalog keeps no names), then the \
         references the extraction could not resolve (a table or column it does not have). \
         Tables and columns are `schema.table` without PostgreSQL's `public`; indexes are \
         `table kind (parts)`; relationships `table(columns) -> table(columns)`.\n",
    );
    let mut any_difference = false;
    for dump in dumps {
        let section = differences_section(dump);
        if !section.is_empty() {
            any_difference = true;
            let _ = write!(
                report,
                "\n### {} (`{}`)\n\n{section}",
                dump.fixture.name, dump.fixture.relative_path
            );
        }
    }
    if !any_difference {
        report.push_str("\nNone.\n");
    }
    report
}

fn differences_section(dump: &DumpExtraction) -> String {
    let mut section = String::new();
    if let Some(typescript) = dump.typescript {
        let extracted = &dump.extracted;
        let kinds: [(&str, &[String], &[String]); 6] = [
            ("Tables", &extracted.table_names, &typescript.table_names),
            ("Columns", &extracted.column_names, &typescript.column_names),
            (
                "Relationships",
                &extracted.relationship_names,
                &typescript.relationship_names,
            ),
            ("Indexes", &extracted.index_names, &typescript.index_names),
            (
                "Table comments",
                &extracted.commented_table_names,
                &typescript.commented_table_names,
            ),
            (
                "Column comments",
                &extracted.commented_column_names,
                &typescript.commented_column_names,
            ),
        ];
        for (kind, extracted_names, typescript_names) in kinds {
            let only_sqlparser = missing_from(extracted_names, typescript_names);
            let only_typescript = missing_from(typescript_names, extracted_names);
            if !only_sqlparser.is_empty() {
                let _ = writeln!(
                    section,
                    "- {kind} only sqlparser has ({}): {}",
                    only_sqlparser.len(),
                    name_list(&only_sqlparser)
                );
            }
            if !only_typescript.is_empty() {
                let _ = writeln!(
                    section,
                    "- {kind} only the TypeScript importer has ({}): {}",
                    only_typescript.len(),
                    name_list(&only_typescript)
                );
            }
        }
    }
    if !dump.extracted.lost_references.is_empty() {
        let unique_references: BTreeSet<&String> = dump.extracted.lost_references.iter().collect();
        let names: Vec<String> = unique_references.into_iter().cloned().collect();
        let _ = writeln!(
            section,
            "- Unresolved references ({}): {}",
            dump.extracted.lost_references.len(),
            name_list(&names)
        );
    }
    section
}

fn name_list(names: &[String]) -> String {
    let shown: Vec<String> = names
        .iter()
        .take(NAME_LIST_LIMIT)
        .map(|name| format!("`{}`", name.replace('|', "\\|").replace('`', "'")))
        .collect();
    let mut list = shown.join(", ");
    if names.len() > NAME_LIST_LIMIT {
        let _ = write!(list, " and {} more", names.len() - NAME_LIST_LIMIT);
    }
    list
}
