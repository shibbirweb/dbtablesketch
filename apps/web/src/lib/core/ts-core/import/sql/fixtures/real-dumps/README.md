# Real database dumps (IM-05.5)

Schema-only dumps of open source sample schemas, read by
`../../../real-dumps.test.ts`. Each folder holds one schema: its dumps
(`mysql.sql`, `postgresql.sql`), its license next to them and a README with
the source, the version and how the dump was made.

Rules for these files:

- Schema definitions only, never data rows: the source script is loaded into
  a throwaway container and only `mysqldump --no-data` or
  `pg_dump --schema-only` output is kept.
- The dump is kept exactly as the tool wrote it, so the importer is tested
  on real output (comments, versioned comments, `DELIMITER` blocks, view
  stand-ins, `SET` and `ALTER ... OWNER TO` lines).
- Every schema is under a license compatible with AGPL-3.0, kept beside it.

| Folder | MySQL | PostgreSQL | License |
| --- | --- | --- | --- |
| `sakila/` | yes | | New BSD (Oracle) |
| `chinook/` | yes | yes | MIT (Luis Rocha) |
| `mediawiki/` | yes | | GPL-2.0-or-later (MediaWiki contributors) |
| `pagila/` | | yes | PostgreSQL License (Devrim Gündüz) |
| `adventureworks/` | | yes | MIT (Polangeles LTD; Microsoft for the original sample) |

How the dumps were made (2026-11-30):

```sh
docker run -d --name fixture-mysql -e MYSQL_ROOT_PASSWORD=fixture mysql:8.4
docker exec -i fixture-mysql mysql -uroot -pfixture < <source script>
docker exec fixture-mysql mysqldump -uroot -pfixture --no-data --routines \
  --skip-dump-date --databases <database> > mysql.sql

docker run -d --name fixture-postgres -e POSTGRES_PASSWORD=fixture postgres:18
docker exec -i fixture-postgres psql -U postgres -d <database> < <source script>
docker exec fixture-postgres pg_dump -U postgres --schema-only <database> > postgresql.sql
```

The expected counts in the test (tables, columns, relationships, indexes)
were read from the loaded database's catalog (`information_schema` and
`pg_catalog`), not from the importer.
