# The Laravel app the exported migrations and Blueprint drafts run in

The smallest Laravel 13 app that has `php artisan migrate` (EX-03.5). It has no
code of its own, and nothing of it is in DBTableSketch.

`../../src/lib/core/ts-core/export/laravel-on-databases.test.ts` writes the
golden migrations (`packages/core-protocol/fixtures/export-files/laravel-*.json`)
to a temporary folder and runs them here on a real database. It compares the
schema they made with the diagram they came from, then rolls them back. The
`sql` job of `.github/workflows/ci.yml` runs it on every supported database.

`blueprint-on-databases.test.ts` next to it does the same with the golden drafts of
Laravel Blueprint (`blueprint-*.json`, EX-04.5): `php artisan blueprint:build`
writes the migrations and models to a temporary folder, and the migrations run
on the database. The schema they made is the diagram's, but for what the comments
at the top of the draft name.

- `composer.json` pins Laravel and Blueprint. To change a version: edit it, run
  `composer update` here and commit `composer.lock`.
- There is no `.env` and no `config/`: Laravel's own settings apply, and the
  test gives the database as environment variables.
- `vendor/` is never committed.

To run it on this machine, with PHP 8.3 or later and Composer:

```sh
cd apps/web/tests/laravel && composer install && cd ../..
SQL_DATABASE_DIALECT=sqlite bunx --bun vitest run laravel-on-databases blueprint-on-databases
```

For the other databases start a container and name it, its dialect and its port:

```sh
docker run -d --name migrations-check -e MYSQL_ROOT_PASSWORD=root -p 33061:3306 mysql:8.4
SQL_DATABASE_CONTAINER=migrations-check SQL_DATABASE_DIALECT=mysql \
  SQL_DATABASE_PORT=33061 bunx --bun vitest run laravel-on-databases blueprint-on-databases
```

SQL Server runs in CI only, where its license terms are accepted: never start its container on a
laptop. Laravel reaches it there through `pdo_dblib`, which GitHub's runner has.

PostgreSQL's container needs `-e POSTGRES_PASSWORD=postgres` and its port 5432.
