//! AdonisJS migrations (EX-05): TypeScript literals, the Knex schema builder method of each type,
//! the statements of a table's columns and keys, and the exporter that writes one file per table.
//! What a dialect keeps of a type and which keys it takes are the Laravel exporter's.

mod adonisjs_exporter;
pub mod columns;
mod keys;
pub mod knex_dialects;
mod migration_file;
mod migration_writer;
mod typescript_text;

pub use adonisjs_exporter::AdonisJsExporter;
