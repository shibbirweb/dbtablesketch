# Hosted database dumps (DB-03.1)

Schema-only dumps in the shape hosted databases write them, read by
`../../../hosted-dumps.test.ts`. One file per provider.

Rules for these files:

- Written for this test suite, not a real dump: no file comes from a real
  account, a provider's docs or blog, or a customer. Each one follows the
  dump command and output the provider documents, so the importer is tested
  on the statements that provider adds to plain `pg_dump --schema-only` or
  `mysqldump --no-data` output.
- Schema definitions only, never data rows. Table, column, role and host
  names are made up (each file a different small app); the provider's own
  roles (`anon`, `neondb_owner`, `rds_superuser`, `admin`) are kept, since
  they are part of the shape.
- No license file is needed: the files were written for this project.

| File | Provider | Dialect | Made like | Follows |
| --- | --- | --- | --- | --- |
| `supabase.sql` | Supabase | PostgreSQL | `supabase db dump --remote -f schema.sql` (its `pg_dump --schema-only --quote-all-identifier` with comment lines removed) | [CLI reference](https://supabase.com/docs/reference/cli/supabase-db-dump), [CLI source](https://github.com/supabase/cli) (`pg-dump.scripts.ts`, `pg-dump.env.ts`) |
| `neon.sql` | Neon | PostgreSQL | `pg_dump --schema-only` 18 on the direct connection string | [Migrate with pg_dump](https://neon.com/docs/import/migrate-from-postgres), [Manage roles](https://neon.com/docs/manage/roles), [Backups with pg_dump](https://neon.com/docs/manage/backup-pg-dump) |
| `rds-postgresql.sql` | Amazon RDS for PostgreSQL | PostgreSQL | `pg_dump --schema-only` 18 on the instance endpoint with the master user | [Importing from EC2](https://docs.aws.amazon.com/AmazonRDS/latest/UserGuide/PostgreSQL.Procedural.Importing.EC2.html), [rds_superuser](https://docs.aws.amazon.com/AmazonRDS/latest/UserGuide/Appendix.PostgreSQL.CommonDBATasks.Roles.rds_superuser.html), [User access](https://docs.aws.amazon.com/AmazonRDS/latest/UserGuide/Appendix.PostgreSQL.CommonDBATasks.Access.html) |
| `planetscale.sql` | PlanetScale | MySQL | `pscale database dump`, then `cat <folder>/*-schema.sql` (each file one `SHOW CREATE TABLE` and `;`, in table name order) | [CLI reference](https://planetscale.com/docs/cli/database.md), [CLI source](https://github.com/planetscale/cli) (`internal/dumper/dumper.go`), [Foreign key constraints](https://planetscale.com/docs/vitess/foreign-key-constraints.md) |
| `rds-mysql.sql` | Amazon RDS for MySQL | MySQL | `mysqldump --no-data --single-transaction --routines --triggers --databases clinic` 8.4, GTID mode on | [Exporting with mysqldump](https://docs.aws.amazon.com/AmazonRDS/latest/UserGuide/MySQL.Procedural.Exporting.NonRDSRepl.html), [mysqldump `--set-gtid-purged`](https://dev.mysql.com/doc/refman/8.4/en/mysqldump.html) |

The provider specific statements in each file and what the importer does
with them are listed in the plan that added these files
(`docs/plans/archive/hosted-database-dumps/dump-shapes.md` once the task is
done). The expected counts in the test (tables, columns, relationships,
indexes) were counted by hand from each file.
