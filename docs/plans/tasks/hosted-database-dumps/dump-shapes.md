# hosted-database-dumps dump shapes

Written by part 1 on 2026-12-11, checked on `94763fd` (the plan branch, same as `origin/feat/hosted-database-dumps`; no source drift since `525debd`). Paths are from the repository root; `ts-core/` is `apps/web/src/lib/core/ts-core/`. Part 2 fills the Result line under each provider.

"Importer today" was not only read from `ts-core/import/sql/statement-kinds.ts`: every statement below was run through `sqlImporter.parse` (dialect not given, no diagram dialect) in a throwaway script outside the repository, on 2026-12-11. Words used there:

- parsed: read into the diagram (table, column, key, index, enum, relationship).
- quiet: matched by `sessionSetup` (`statement-kinds.ts:373` to `:415`) or an ignored `ALTER TABLE` action (`:216` to `:229`); nothing imported, nothing listed.
- skipped: matched by `otherStatement` (`:440`) or `createView` (`:421`); listed in the import log with its line (IM-06.1).
- warning: imported without it, with a warning in the import log.

No statement gave an import error, and every sample was detected with the right dialect.

## Supabase (PostgreSQL)

How the dump is made: `supabase db dump --remote -f schema.sql` (older flags `--linked`, `--db-url`). The CLI runs `pg_dump --schema-only --quote-all-identifier --role "postgres" --exclude-schema "<internal schemas>"` in a container and pipes it through `sed` (`dumpSchemaScript`, `apps/cli/src/command-internal/pg-dump.scripts.ts` in the Supabase CLI). Excluded schemas (`INTERNAL_SCHEMAS`, `pg-dump.env.ts`): `auth`, `storage`, `extensions`, `realtime`, `graphql`, `graphql_public`, `vault`, `pgsodium`, `cron`, `net`, `supabase_functions`, `supabase_migrations` and other platform and extension schemas. Without `--keep-comments` every line starting with `--` is deleted (`EXTRA_SED="/^--/d"`), so there is no `PostgreSQL database dump` header, and the `\restrict` lines are commented out and then deleted. No data, no roles (roles need `--role-only`).

What differs from a plain `pg_dump --schema-only`:

| Statement | Example | Importer today | Part 2 |
|---|---|---|---|
| Every identifier and type name in double quotes (`--quote-all-identifier`) | `"id" "uuid" NOT NULL`, `"tags" "text"[] DEFAULT '{}'::"text"[]`, `USING "btree" ("author_id")` | parsed: `uuid`, `text[]`, an enum type `"public"."order_status"`, index method `btree`; defaults keep the quotes as written: `"now"()`, `"extensions"."uuid_generate_v4"()` (expressions) | none; the fixture holds quoted types, an enum column, an array and quoted function defaults |
| `IF NOT EXISTS` and `OR REPLACE` added by the `sed` lines | `CREATE TABLE IF NOT EXISTS "public"."profiles" (`, `CREATE SCHEMA IF NOT EXISTS "private";`, `CREATE OR REPLACE FUNCTION`, `CREATE OR REPLACE VIEW`, `CREATE OR REPLACE TRIGGER` | parsed (tables, schemas); functions, views and triggers skipped | none; the hosted test's skipped kind for triggers must allow `OR REPLACE` (the real-dumps pattern does not) |
| Extensions in platform schemas | `CREATE EXTENSION IF NOT EXISTS "pg_graphql" WITH SCHEMA "graphql";`, `CREATE EXTENSION IF NOT EXISTS "uuid-ossp" WITH SCHEMA "extensions";`, `CREATE EXTENSION IF NOT EXISTS "pgsodium";` | quiet | none |
| Schema comment and owners | `COMMENT ON SCHEMA "public" IS 'standard public schema';`, `ALTER TABLE "public"."profiles" OWNER TO "postgres";`, `ALTER FUNCTION ... OWNER TO "postgres";` | quiet | none |
| Row level security switched on | `ALTER TABLE "public"."profiles" ENABLE ROW LEVEL SECURITY;` | quiet (`ENABLE` action) | none |
| Row level security policies | `CREATE POLICY "Users can update own profile." ON "public"."profiles" FOR UPDATE USING ((( SELECT "auth"."uid"() AS "uid") = "id"));` | skipped | none: a policy is schema the diagram cannot hold, so the user should see it listed; the hosted test counts it as a `policy` kind |
| Realtime publication | `ALTER PUBLICATION "supabase_realtime" OWNER TO "postgres";`, `ALTER PUBLICATION "supabase_realtime" ADD TABLE ONLY "public"."posts";` (`CREATE PUBLICATION "supabase_realtime"` is commented out by the CLI) | `OWNER TO` quiet; `ADD TABLE` skipped | make `CREATE PUBLICATION` and `ALTER PUBLICATION` quiet (replication setup, like `GRANT`); see Q1 |
| Grants to Supabase roles | `GRANT USAGE ON SCHEMA "public" TO "anon";`, `GRANT ALL ON TABLE "public"."profiles" TO "authenticated";`, `GRANT ALL ON FUNCTION ... TO "service_role";` | quiet | none |
| Default privileges | `ALTER DEFAULT PRIVILEGES FOR ROLE "postgres" IN SCHEMA "public" GRANT ALL ON TABLES TO "anon";` | skipped (one log line each; a fresh project's dump has about a dozen) (verify the count) | make `ALTER DEFAULT PRIVILEGES` quiet, like `GRANT`; see Q1 |
| Foreign key to a table in an excluded schema | `ALTER TABLE ONLY "public"."profiles" ADD CONSTRAINT "profiles_id_fkey" FOREIGN KEY ("id") REFERENCES "auth"."users"("id") ON DELETE CASCADE;` (the profiles pattern Supabase's guides use) | warning: `Foreign key on profiles refers to table users, which is not defined; it was not imported` (`ts-core/import/sql/sql-schema-builder.ts:191` to `:199`) | keep the warning (the table is not in the dump), but name the schema when one is written: `refers to table auth.users`; see Q2 |
| Identity columns | `ALTER TABLE "public"."posts" ALTER COLUMN "id" ADD GENERATED BY DEFAULT AS IDENTITY ( SEQUENCE NAME "public"."posts_id_seq" ... );` | parsed (auto increment) | none |
| Check constraints | `CONSTRAINT "username_length" CHECK (("char_length"("username") >= 3))` | parsed as before (as plain dumps) | none |
| Session lines | `SET default_table_access_method = "heap";`, `SELECT pg_catalog.set_config('search_path', '', false);`, `RESET ALL;` | quiet | none |
| Functions and triggers | `CREATE OR REPLACE FUNCTION "public"."handle_new_user"() RETURNS "trigger" LANGUAGE "plpgsql" SECURITY DEFINER SET "search_path" TO '' AS $$ ... $$;` | skipped | none |

Dialect signs left after the `--` lines are deleted: `"uuid"` (`UUID`), `timestamp with time zone`, `OWNER TO`, `search_path`, `CREATE TYPE`, `::` casts; detected as PostgreSQL.

Result (part 2): `supabase.sql` (a notes app: 4 tables, 19 columns, 5 relationships, 3 indexes). Detected as PostgreSQL. Listed as skipped: 1 function, 1 `CREATE OR REPLACE TRIGGER`, 2 policies. Quiet: the 12 `ALTER DEFAULT PRIVILEGES` and both `ALTER PUBLICATION` lines (D4). One warning: `Foreign key on members refers to table auth.users, which is not defined; it was not imported` (D5).

## Neon (PostgreSQL)

How the dump is made: plain `pg_dump` against the project's direct (unpooled) connection string, for a schema `pg_dump --schema-only -d "postgresql://<role>:<password>@<endpoint>.neon.tech/neondb?sslmode=require" -f schema.sql` (Neon documents `-Fc` for backups and plain text for a readable script, `--schema-only` to narrow it). `pg_dumpall` and `-C, --create` are not supported. Neon runs PostgreSQL 14 to 18, so a current `pg_dump` (17.6 or later) writes the `\restrict` and `\unrestrict` lines and `SET transaction_timeout = 0;`, which the real-dumps fixtures already hold.

What differs from a plain `pg_dump --schema-only`:

| Statement | Example | Importer today | Part 2 |
|---|---|---|---|
| Owner role named after the database | `ALTER TABLE public.accounts OWNER TO neondb_owner;`, `ALTER SEQUENCE public.accounts_id_seq OWNER TO neondb_owner;` | quiet | none |
| Default privileges Neon sets for `neon_superuser` | `ALTER DEFAULT PRIVILEGES FOR ROLE cloud_admin IN SCHEMA public GRANT ALL ON TABLES TO neon_superuser WITH GRANT OPTION;` and the same `ON SEQUENCES` (Neon's migration guide: restoring a Neon dump reports `permission denied to change default privileges` for `cloud_admin`; exact statement text (verify)) | skipped, one line each | make `ALTER DEFAULT PRIVILEGES` quiet (same change as Supabase); see Q1 |
| Grants to `neon_superuser` | `GRANT ALL ON SCHEMA public TO neon_superuser;` (verify whether it is written) | quiet | none |
| Extensions users add | `CREATE EXTENSION IF NOT EXISTS pg_trgm WITH SCHEMA public;`, `COMMENT ON EXTENSION pg_trgm IS '...';`, an index with an operator class `USING gin (email public.gin_trgm_ops)` | quiet; the index is parsed (method `gin`, column `email`, the operator class dropped) | none |
| Serial columns | `CREATE SEQUENCE ... ; ALTER SEQUENCE ... OWNED BY public.accounts.id; ALTER TABLE ONLY public.accounts ALTER COLUMN id SET DEFAULT nextval('public.accounts_id_seq'::regclass);` | parsed (auto increment) | none |

Nothing else is Neon specific: the `neon` extension is not installed by default (verify), and the database is usually `neondb`, which a schema dump does not name. The fixture is plain `pg_dump` 18 output with the header comments, `\restrict` lines, `neondb_owner` owners and the two `cloud_admin` lines.

Result (part 2): `neon.sql` (an events app: 3 tables, 14 columns, 3 relationships, 3 indexes). Detected as PostgreSQL. Nothing listed as skipped (the two `cloud_admin` default privilege lines are quiet, D4), no warnings.

## RDS PostgreSQL

How the dump is made: AWS documents plain `pg_dump` from the instance endpoint with the master user (`pg_dump -Fc -v --host <endpoint> --username <master user> mydb > mydb.dump` for `pg_restore`, plain text for `psql`); a schema dump is `pg_dump --schema-only --host <endpoint> --username postgres mydb`. The master user (default name `postgres`) is a member of `rds_superuser`, not a superuser; RDS keeps the internal `rdsadmin` role. From PostgreSQL 15 the `public` schema belongs to `pg_database_owner`, and AWS's access guide suggests `REVOKE CREATE ON SCHEMA public FROM PUBLIC;`.

What differs from a plain `pg_dump --schema-only`:

| Statement | Example | Importer today | Part 2 |
|---|---|---|---|
| Owners and grants with RDS roles | `ALTER TABLE public.stores OWNER TO postgres;`, `GRANT USAGE ON SCHEMA public TO rds_superuser;`, `GRANT SELECT ON TABLE public.stores TO rds_superuser;` | quiet | none |
| Revokes the access guide suggests | `REVOKE USAGE ON SCHEMA public FROM PUBLIC;`, `REVOKE ALL ON SCHEMA public FROM rdsadmin;` (whether `rdsadmin` appears in a dump (verify)) | quiet | none |
| Extensions RDS offers, PostGIS the common one | `CREATE EXTENSION IF NOT EXISTS postgis WITH SCHEMA public;`, `COMMENT ON EXTENSION postgis IS '...';`, `CREATE EXTENSION IF NOT EXISTS pg_stat_statements WITH SCHEMA public;` | quiet; PostGIS's `spatial_ref_sys` table belongs to the extension and is not dumped | none |
| Schema-qualified extension types | `location public.geography(Point,4326)`, `area public.geometry(Polygon,4326)`, `USING gist (location)` | parsed: `geography` and `geometry` with their params (catalog entries from DB-07.1), index method `gist` | none |
| Identity columns | `ALTER TABLE public.stores ALTER COLUMN id ADD GENERATED ALWAYS AS IDENTITY (...)` | parsed (auto increment) | none |

Result (part 2): `rds-postgresql.sql` (store delivery zones: 3 tables, 14 columns, 2 relationships, 3 indexes). Detected as PostgreSQL. Listed as skipped: 1 view. No warnings.

## PlanetScale (MySQL)

How the dump is made: `pscale database dump <database> <branch> --output <folder>` (Vitess databases; PlanetScale Postgres uses `pg_dump`). The dump is a folder in mydumper's layout: a `metadata` file, and per table `<database>.<table>-schema.sql` (views `<database>.<view>-schema-view.sql`) plus data files. Each schema file is exactly the `SHOW CREATE TABLE` text and `;` (`dumpTableSchema`, `internal/dumper/dumper.go` in the PlanetScale CLI): no header, no `SET` lines, no `DROP TABLE`, no versioned comments around the table. To import one file, the schema files are joined in name order (`cat <folder>/*-schema.sql > schema.sql`), so tables come alphabetically and a foreign key can name a table that comes later. Foreign key constraints exist only when the database has foreign key support switched on (unsharded keyspaces only); without it there are none.

What differs from a plain `mysqldump --no-data`:

| Statement | Example | Importer today | Part 2 |
|---|---|---|---|
| Bare `CREATE TABLE`, one after another, no session lines | ``CREATE TABLE `customers` ( ... ) ENGINE=InnoDB AUTO_INCREMENT=1042 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;`` | parsed; detected as MySQL from backticks, `ENGINE=`, `AUTO_INCREMENT`, `DEFAULT CHARSET` | none; the fixture holds a foreign key to a table that comes later in the file |
| Column collations and `utf8mb4_0900_ai_ci` defaults | ``varchar(255) COLLATE utf8mb4_0900_ai_ci NOT NULL`` | parsed (collation not kept, as plain dumps) | none |
| Foreign keys (with support on) | ``CONSTRAINT `orders_ibfk_1` FOREIGN KEY (`customer_id`) REFERENCES `customers` (`id`) ON DELETE CASCADE`` | parsed (relationship) | none |
| Invisible columns, fractional seconds | ``DEFAULT NULL /*!80023 INVISIBLE */``, ``datetime(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6)`` | parsed (invisible not kept, no warning) | none |
| Views (`-schema-view.sql`, if joined in) | ``CREATE ALGORITHM=UNDEFINED DEFINER=`<user>`@`%` SQL SECURITY DEFINER VIEW `paid_orders` AS select ...;`` | skipped | none; the view's file name and definer form (verify) |
| Vitess sequence tables (sharded keyspaces only) | a table with `comment 'vitess_sequence'` (verify) | would be parsed as a table | none; out of scope (sharded), not in the fixture |

Result (part 2): `planetscale.sql` (a shop: 4 tables, 18 columns, 3 relationships, 3 indexes, foreign keys from `order_items` to the later `orders` and `products`). Detected as MySQL. Nothing skipped, no warnings.

## RDS MySQL

How the dump is made: AWS documents `mysqldump -h <endpoint> -u <user> -p --port=3306 --single-transaction --routines --triggers --databases <database> > rds-dump.sql`; for a schema add `--no-data`. The master user's default name is `admin` (verify), so routines, triggers and views carry ``DEFINER=`admin`@`%` ``. When GTID mode is on for the instance (a parameter group setting, off by default (verify)), `mysqldump` with the default `--set-gtid-purged=AUTO` adds the binary log lines below (MySQL 8.4 manual, `--set-gtid-purged`).

What differs from a plain `mysqldump --no-data` (the real-dumps fixtures, made with `--no-data --routines --skip-dump-date --databases`):

| Statement | Example | Importer today | Part 2 |
|---|---|---|---|
| Binary logging off during the reload | `SET @MYSQLDUMP_TEMP_LOG_BIN = @@SESSION.SQL_LOG_BIN;`, `SET @@SESSION.SQL_LOG_BIN= 0;`, at the end `SET @@SESSION.SQL_LOG_BIN = @MYSQLDUMP_TEMP_LOG_BIN;` | quiet | none |
| GTID state | `SET @@GLOBAL.GTID_PURGED=/*!80000 '+'*/ '<server uuid>:1-57';` after a `-- GTID state at the beginning of the backup` comment | quiet | none |
| Header naming the RDS host | `-- Host: <name>.<id>.<region>.rds.amazonaws.com    Database: shop` | comment, ignored | none; the fixture uses a made-up host (D3) |
| Definers of the master user | ``/*!50003 CREATE*/ /*!50017 DEFINER=`admin`@`%`*/ /*!50003 TRIGGER ...``, ``CREATE DEFINER=`admin`@`%` PROCEDURE ...``, ``/*!50013 DEFINER=`admin`@`%` SQL SECURITY DEFINER */`` | skipped (trigger, procedure; a view twice: its stand-in and the view, as in the real dumps) | none |
| `--triggers` (on by default) with `--routines` | as above | skipped | none |
| `ON UPDATE CURRENT_TIMESTAMP` columns (common in RDS apps) | ``timestamp NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP`` | warning: `ON UPDATE CURRENT_TIMESTAMP is not kept` (as in Sakila) | none |

RDS's own `mysql.rds_*` procedures live in the `mysql` schema, which `--databases <database>` does not dump.

Result (part 2): `rds-mysql.sql` (a clinic: 3 tables, 15 columns, 2 relationships, 2 indexes). Detected as MySQL. Listed as skipped: the view twice (stand-in and final view), 1 trigger, 1 procedure. Two warnings: `ON UPDATE CURRENT_TIMESTAMP is not kept`.

## Q1 for the adviser: default privileges and publications

`ALTER DEFAULT PRIVILEGES` (Supabase, Neon) and `ALTER PUBLICATION ... ADD TABLE` (Supabase) are listed as skipped today, while `GRANT`, `REVOKE` and `OWNER TO` are quiet. A fresh Supabase project's dump would list a dozen or so default privilege lines that say nothing about the schema. Part 2 plans to make `ALTER DEFAULT PRIVILEGES`, `CREATE PUBLICATION` and `ALTER PUBLICATION` quiet (three entries in `sessionSetup`), and to keep `CREATE POLICY` listed, since a policy is part of the schema the user may expect. Say before part 2 if they should stay listed instead; the rest of part 2 does not depend on it.

## Q2 for the adviser: the foreign key to `auth.users`

Most Supabase schemas have a foreign key from a `public` table to `auth.users`, whose schema the dump leaves out. The importer drops the relationship with a warning naming `users`. Part 2 plans to keep the warning but name the schema when the statement writes one (`refers to table auth.users`), a one-line change in `requireTable` (`ts-core/import/sql/sql-schema-builder.ts:196`); the existing test at `ts-core/import/import.test.ts:546` names an unqualified table and keeps passing. Keeping a placeholder `auth.users` table instead is not planned (the dump does not describe it).

## For part 2

Fixtures, each written by us in the shape above (D3), no data rows, made-up names, hosts and keys, in `ts-core/import/sql/fixtures/hosted-dumps/` with a README (how each was modeled, the documentation followed, no license needed since we wrote them):

1. `supabase.sql`: no `--` lines; `SET` and `set_config` lines; `CREATE EXTENSION` with `WITH SCHEMA "extensions"` and `"graphql"`; `COMMENT ON SCHEMA "public"`; a `CREATE TYPE "public"."..." AS ENUM`; three or four `CREATE TABLE IF NOT EXISTS "public"."..."` with quoted types (`"uuid"`, `"text"`, `"text"[]`, an enum column, `timestamp with time zone DEFAULT "now"()`, `DEFAULT "extensions"."uuid_generate_v4"()`), a `CHECK`; `OWNER TO "postgres"`; an identity column added by `ALTER TABLE ... ADD GENERATED BY DEFAULT AS IDENTITY`; primary, unique and foreign keys by `ALTER TABLE ONLY`; a `USING "btree"` index; the foreign key to `"auth"."users"`; a `CREATE OR REPLACE FUNCTION ... $$ ... $$` and `CREATE OR REPLACE TRIGGER`; `ENABLE ROW LEVEL SECURITY`; two `CREATE POLICY`; `ALTER PUBLICATION "supabase_realtime"` owner and `ADD TABLE`; grants to `anon`, `authenticated`, `service_role`; several `ALTER DEFAULT PRIVILEGES FOR ROLE "postgres"`; `RESET ALL;`.
2. `neon.sql`: plain `pg_dump` 18 output: the header comments, `\restrict` and `\unrestrict`, the session `SET` lines with `transaction_timeout`; `pg_trgm` extension and its comment; three tables owned by `neondb_owner`, one serial id (sequence, `OWNED BY`, `nextval` default), one identity id; keys, a foreign key, a `gin` index with `public.gin_trgm_ops`; the two `ALTER DEFAULT PRIVILEGES FOR ROLE cloud_admin ... TO neon_superuser WITH GRANT OPTION` lines.
3. `rds-postgresql.sql`: plain `pg_dump` 18 output with the header; `postgis` and `pg_stat_statements` extensions and comments; three tables owned by `postgres`, one with `public.geography(Point,4326)` and `public.geometry(Polygon,4326)`, a `gist` index; an identity column; keys and a foreign key; a view; `REVOKE ... FROM PUBLIC` and grants to `rds_superuser`.
4. `planetscale.sql`: three or four `SHOW CREATE TABLE` texts joined in table name order, each ending in `;`, no other lines; `ENGINE=InnoDB AUTO_INCREMENT=... DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci`; `bigint unsigned NOT NULL AUTO_INCREMENT` ids; a column `COLLATE`; an `enum`; `datetime(6) ... CURRENT_TIMESTAMP(6)`; an invisible column; a unique key, a key, and a foreign key from an earlier table to a later one.
5. `rds-mysql.sql`: `mysqldump --no-data --single-transaction --routines --triggers --databases shop` output of MySQL 8.4 with the header (made-up RDS host), the versioned `SET` lines, the `SQL_LOG_BIN` and `GTID_PURGED` lines, `CREATE DATABASE` and `USE`, `DROP TABLE IF EXISTS`, three tables with a foreign key and an `ON UPDATE CURRENT_TIMESTAMP` column; a view (stand-in and the real view with ``DEFINER=`admin`@`%` ``), a trigger and a procedure in `DELIMITER ;;` blocks with the same definer.

Importer changes, smallest first (Q1 and Q2 decide the first two):

1. `sessionSetup` (`ts-core/import/sql/statement-kinds.ts:373`): add `reader.isWord("ALTER", "DEFAULT", "PRIVILEGES")`, `createsObject(reader, ["PUBLICATION"])` and `reader.isWord("ALTER", "PUBLICATION")`, and say so in its comment. A unit test in the existing importer tests that each is neither listed nor warned about.
2. `requireTable` (`ts-core/import/sql/sql-schema-builder.ts:196`): name the table as `schema.name` when the statement wrote a schema.
3. Nothing else: every other statement already imports, is quiet or is listed.

Test `ts-core/import/hosted-dumps.test.ts`, shaped like `real-dumps.test.ts` (one row per fixture, `describe.each`), one test per provider titled `DB-03.1 a <provider> schema dump imports as <dialect>`: `import.parse` with no dialect chosen gives the provider's dialect; counts of tables, columns, relationships and indexes (counted by hand from the fixture, since there is no source database); skipped statements counted by kind (the real-dumps kinds plus `policy: /^CREATE POLICY /`, and triggers allowing `OR REPLACE`); the expected warnings (the `auth.users` foreign key, `ON UPDATE CURRENT_TIMESTAMP`) and no other warnings.

## For part 3

The e2e opens `supabase.sql` in the import dialog (the most provider-specific of the five: quoted identifiers, policies, the `auth.users` foreign key) and checks that the dialect shown is PostgreSQL and that the tables arrive on the canvas. If the dialog shows a per-dialect choice, `planetscale.sql` is the MySQL counterpart for a second test.

Result (part 3): `apps/web/tests/e2e/import-hosted-dumps.spec.ts` uploads `supabase.sql` to the real editor's import dialog (PostgreSQL, 4 tables, 19 columns, 5 relationships, 3 indexes, then Import adds 4 tables) and `planetscale.sql` (MySQL, 4 tables, 18 columns, 3 relationships, 3 indexes), titles naming DB-03.1.

## Sources

- Supabase CLI reference, `supabase db dump`: https://supabase.com/docs/reference/cli/supabase-db-dump (read 2026-12-11)
- Supabase CLI source, `apps/cli/src/command-internal/pg-dump.scripts.ts` and `pg-dump.env.ts` on `develop`, last changed in `2652143f49` (2026-11-30): https://github.com/supabase/cli (read 2026-12-11)
- Neon, Migrate data from Postgres with pg_dump and pg_restore: https://neon.com/docs/import/migrate-from-postgres (read 2026-12-11)
- Neon, Manage roles (`neondb_owner`, `neon_superuser`, reserved `cloud_admin`): https://neon.com/docs/manage/roles (read 2026-12-11)
- Neon, Backups with pg_dump: https://neon.com/docs/manage/backup-pg-dump (read 2026-12-11)
- AWS, Importing a PostgreSQL database from an Amazon EC2 instance: https://docs.aws.amazon.com/AmazonRDS/latest/UserGuide/PostgreSQL.Procedural.Importing.EC2.html (read 2026-12-11)
- AWS, Understanding the rds_superuser role: https://docs.aws.amazon.com/AmazonRDS/latest/UserGuide/Appendix.PostgreSQL.CommonDBATasks.Roles.rds_superuser.html (read 2026-12-11)
- AWS, Controlling user access to the PostgreSQL database: https://docs.aws.amazon.com/AmazonRDS/latest/UserGuide/Appendix.PostgreSQL.CommonDBATasks.Access.html (read 2026-12-11)
- PlanetScale CLI reference, `pscale database`: https://planetscale.com/docs/cli/database.md (read 2026-12-11)
- PlanetScale CLI source, `internal/dumper/dumper.go` on `main`, last changed in `96fcff588d` (2026-08-19): https://github.com/planetscale/cli (read 2026-12-11)
- PlanetScale, Foreign key constraints: https://planetscale.com/docs/vitess/foreign-key-constraints.md (read 2026-12-11)
- AWS, Exporting data from a MySQL DB instance by using replication (the `mysqldump` command): https://docs.aws.amazon.com/AmazonRDS/latest/UserGuide/MySQL.Procedural.Exporting.NonRDSRepl.html (read 2026-12-11)
- MySQL 8.4 Reference Manual, mysqldump, `--set-gtid-purged`: https://dev.mysql.com/doc/refman/8.4/en/mysqldump.html (read 2026-12-11)
