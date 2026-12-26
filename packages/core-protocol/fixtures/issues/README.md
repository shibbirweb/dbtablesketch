# Schema issue fixtures

Shared documents for validation (CR-03.4, EX-12.1, EX-12.4): both cores'
tests open every `<case>.dbts.json` here and must report exactly the
issues in `<case>.issues.json` (the `issues` event's `{ errors, warnings }`,
each issue with its code, message, object ids and, for
`id_column_without_relationship`, its suggested link).

- TypeScript: `apps/web/src/lib/core/ts-core/validation/issue-fixtures.test.ts`
- Rust: `crates/dbtablesketch-core/tests/validation_issue_fixtures.rs`

Each case is the conformance suite's blog diagram with changes. Together
they report every rule's code at least once, and `clean` reports none.

| Case | What it covers |
| --- | --- |
| `clean` | The blog, no issues |
| `missing-references` | Every reference that points nowhere: schemas, groups, enums, index parts, records, relationship ends, notes |
| `duplicate-names` | Tables and columns named alike (case and spaces ignored, other schemas apart), a primary key set twice, relationship ends of different lengths |
| `relationship-warnings` | Type mismatches (aliases and case count as the same type), targets that are not unique, optional ends both ways, many-to-many skipped |
| `mysql-types` | Index names over 64 UTF-16 units, unknown types, enums without values (inline, a set, a named enum) |
| `sqlserver` | An unknown type, the 128 character limit |
| `sqlserver-cascades` | Cascading foreign keys SQL Server refuses: two keys between the same tables, a diamond, a circle, a table that references itself, updates followed apart from deletes; no action and restrict end a path |
| `sqlserver-identities` | Three identity columns in one table, by either field; columns whose type cannot count are none |
| `sqlite` | No type catalog, no limit |
| `schemas-postgresql` | One table name in the default schema, in `core`, in `Core` (another schema there) and in a schema named `public`, which is the default one |
| `schemas-sqlserver` | `core` and `Core` are one schema |
| `schemas-mysql` | No schemas: one name in two of them is taken twice, and each table outside the default schema is listed |
| `checks` | Checks with a blank expression, two with one name (case and spaces ignored, a column's check among them, another table's apart), checks of a table and of a column that name a missing column |
| `preview-warnings` | Unlinked `<name>_id` columns with their suggested links (plural forms, `parent_id`, case-sensitive names), foreign keys without an index, one-to-one keys that are not unique |

To change a case, change its document, run the TypeScript rules on it
(`validateDocument`) and write their result as the `.issues.json` file;
then both tests must pass.
