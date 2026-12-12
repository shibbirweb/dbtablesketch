# Extraction

Written by `cargo run --release` in `spikes/sqlparser-coverage` (sqlparser 0.64.0); rewritten on every run. `src/extraction.rs` reads tables, columns, relationships, indexes, comments and enums out of the statements that parsed (see `parse-coverage.md`) and counts them the way the diagram model keeps them. Each cell is sqlparser / TypeScript importer / catalog (four counts) or sqlparser / TypeScript importer (the rest); **bold** marks a sqlparser number that differs from a reference. The TypeScript numbers come from `typescript-counts.json` (`typescript-counts.ts`), the catalog numbers from `real-dumps.test.ts` and `hosted-dumps.test.ts` (`n/a`: none on record).

## Counts

| Dump | Dialect | Tables | Columns | Relationships | Indexes | Table comments | Column comments | Enums | Enum columns |
|---|---|---|---|---|---|---|---|---|---|
| online shop (`shop-mysql.sql`) | mysql | 3 / 3 / n/a | 17 / 17 / n/a | 2 / 2 / n/a | 3 / 3 / n/a | 1 / 1 | 1 / 1 | 0 / 0 | 1 / 1 |
| online shop (`shop-postgresql.sql`) | postgresql | 3 / 3 / n/a | 15 / 15 / n/a | 2 / 2 / n/a | 4 / 4 / n/a | 1 / 1 | 1 / 1 | 1 / 1 | 0 / 0 |
| PlanetScale (`hosted-dumps/planetscale.sql`) | mysql | 4 / 4 / 4 | 18 / 18 / 18 | 3 / 3 / 3 | 3 / 3 / 3 | 0 / 0 | 0 / 0 | 0 / 0 | 1 / 1 |
| RDS MySQL (`hosted-dumps/rds-mysql.sql`) | mysql | 3 / 3 / 3 | 15 / 15 / 15 | 2 / 2 / 2 | 2 / 2 / 2 | 0 / 0 | 0 / 0 | 0 / 0 | 0 / 0 |
| Neon (`hosted-dumps/neon.sql`) | postgresql | 3 / 3 / 3 | 14 / 14 / 14 | 3 / 3 / 3 | 3 / 3 / 3 | 0 / 0 | 0 / 0 | 0 / 0 | 0 / 0 |
| RDS PostgreSQL (`hosted-dumps/rds-postgresql.sql`) | postgresql | 3 / 3 / 3 | 14 / 14 / 14 | 2 / 2 / 2 | 3 / 3 / 3 | 0 / 0 | 0 / 0 | 0 / 0 | 0 / 0 |
| Supabase (`hosted-dumps/supabase.sql`) | postgresql | 4 / 4 / 4 | 19 / 19 / 19 | 5 / 5 / 5 | 3 / 3 / 3 | 0 / 0 | 0 / 0 | 1 / 1 | 0 / 0 |
| Sakila (`real-dumps/sakila/mysql.sql`) | mysql | 16 / 16 / 16 | 90 / 90 / 90 | 22 / 22 / 22 | 27 / 27 / 27 | 0 / 0 | 0 / 0 | 0 / 0 | 1 / 1 |
| Chinook (`real-dumps/chinook/mysql.sql`) | mysql | 11 / 11 / 11 | 64 / 64 / 64 | 11 / 11 / 11 | 12 / 12 / 12 | 0 / 0 | 0 / 0 | 0 / 0 | 0 / 0 |
| MediaWiki (`real-dumps/mediawiki/mysql.sql`) | mysql | 66 / 66 / 66 | 400 / 400 / 400 | 0 / 0 / 0 | 146 / 146 / 146 | 0 / 0 | 0 / 0 | 0 / 0 | 8 / 8 |
| Pagila (`real-dumps/pagila/postgresql.sql`) | postgresql | **69** / 70 / 70 | **461** / 476 / 476 | **31** / 36 / 36 | **135** / 140 / 140 | 0 / 0 | 0 / 0 | 1 / 1 | 0 / 0 |
| Chinook (`real-dumps/chinook/postgresql.sql`) | postgresql | 11 / 11 / 11 | 64 / 64 / 64 | 11 / 11 / 11 | 12 / 12 / 12 | 0 / 0 | 0 / 0 | 0 / 0 | 0 / 0 |
| AdventureWorks (`real-dumps/adventureworks/postgresql.sql`) | postgresql | 68 / 68 / 68 | 456 / 456 / 456 | 89 / 89 / 89 | 23 / 23 / 23 | 68 / 68 | 359 / 359 | 0 / 0 | 0 / 0 |

On all four counts (tables, columns, relationships, indexes): 10 of 11 dumps with catalog counts match the catalog, 12 of 13 match the TypeScript importer, 12 of 13 match one or the other.

## Differences

Per dump with a difference from the TypeScript importer: the names only sqlparser has and the names only the TypeScript importer has (the catalog keeps no names), then the references the extraction could not resolve (a table or column it does not have). Tables and columns are `schema.table` without PostgreSQL's `public`; indexes are `table kind (parts)`; relationships `table(columns) -> table(columns)`.

### Supabase (`hosted-dumps/supabase.sql`)

- Unresolved references (1): `foreign key from members to unknown table auth.users`

### Pagila (`real-dumps/pagila/postgresql.sql`)

- Tables only the TypeScript importer has (1): `film`
- Columns only the TypeScript importer has (15): `film.description`, `film.film_id`, `film.fulltext`, `film.language_id`, `film.last_update`, `film.length`, `film.length_hours`, `film.original_language_id`, `film.rating`, `film.release_year`, `film.rental_duration`, `film.rental_rate`, `film.replacement_cost`, `film.special_features`, `film.title`
- Relationships only the TypeScript importer has (5): `film(language_id) -> language(language_id)`, `film(original_language_id) -> language(language_id)`, `film_actor(film_id) -> film(film_id)`, `film_category(film_id) -> film(film_id)`, `inventory(film_id) -> film(film_id)`
- Indexes only the TypeScript importer has (5): `film index (fulltext)`, `film index (language_id)`, `film index (original_language_id)`, `film index (title)`, `payment unique (uuid,payment_date)`
- Unresolved references (11): `foreign key from film_actor to unknown table film`, `foreign key from film_category to unknown table film`, `foreign key from inventory to unknown table film`, `foreign key from unknown table film to language`, `index key or index on unknown table film`, `primary key or index on unknown table film`, `unique key or index on unknown table rental_by_category`

### AdventureWorks (`real-dumps/adventureworks/postgresql.sql`)

- Unresolved references (2): `unique key or index on unknown table person.vstateprovincecountryregion`, `unique key or index on unknown table production.vproductanddescription`
