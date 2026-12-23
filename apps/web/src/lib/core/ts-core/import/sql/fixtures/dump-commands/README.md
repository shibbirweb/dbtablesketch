# Output of the commands in the import help (IM-08.3)

One file for each command of the import dialog's "How to get your schema"
(`canvas-ui/import-dialog/schema-commands.ts`) whose output no other fixture
covers, read by `../../../dump-commands.test.ts` and the shared SQL fixture
tests of both cores. Every file is real output of its tool, kept byte for byte.

| File | Command | Source | License |
| --- | --- | --- | --- |
| `show-create-table-mysql.sql` | `SHOW CREATE TABLE` (MySQL 5.7) | [HaxeFoundation/haxelib](https://github.com/HaxeFoundation/haxelib) `skeema/*.sql` at `dae4ea64cf119eb9e5a3df8b26fae290b5ecc2b8` | MIT, `haxelib-license.txt` |
| `laravel-mysql.sql` | `php artisan schema:dump` (MySQL) | [laravelio/laravel.io](https://github.com/laravelio/laravel.io) `database/schema/mysql-schema.sql` at `fabebe42475358186937d42d33e08163d6112a24` | MIT, `laravelio-license.txt` |
| `laravel-postgresql.sql` | `php artisan schema:dump` (PostgreSQL) | [jonnybarnes/jonnybarnes.uk](https://github.com/jonnybarnes/jonnybarnes.uk) `database/schema/pgsql-schema.sql` at `0a13d27d6f4e4948431a0df6108b3ce30135907f` | CC0-1.0, `jonnybarnes-license.txt` |
| `prisma-mysql.sql`, `prisma-postgresql.sql` | `prisma migrate diff --from-empty --to-schema prisma/schema.prisma --script` | Prisma 7.10.1 run on `course-platform.prisma` on 2026-12-24, with `provider` as `mysql` and as `postgresql` | none needed: the schema was written for this project |
| `rails-postgresql.sql` | `bin/rails db:schema:dump` with `schema_format = :sql` (`db/structure.sql`) | [rubytoolbox/rubytoolbox](https://github.com/rubytoolbox/rubytoolbox) `db/structure.sql` at `09dc64454bb65f5caa85b4cadb79d0c1eba05e95` | MIT, `rubytoolbox-license.txt` |

- haxelib keeps each table in a file that Skeema wrote from `SHOW CREATE
  TABLE`, with a `;` added. The fixture is those 11 files one after another.
  The project added its license file after that commit; `haxelib.json` names MIT
  at the commit too.
- Prisma 7 runs `migrate diff` only with a `prisma.config.ts` that names a
  database address. It connects to none.
- The expected counts were read from the text of each file: its lines with
  `CREATE TABLE` and with `FOREIGN KEY`.
- The only rows are the tools' own lists of migrations.
