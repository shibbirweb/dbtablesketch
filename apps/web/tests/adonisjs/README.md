# The AdonisJS apps the exported migrations run in

The smallest AdonisJS 7 and 6 apps that have `node ace migration:run` (EX-05.5).
They have no code of their own, and nothing of them is in DBTableSketch.

`../../src/lib/core/ts-core/export/adonisjs-on-databases.test.ts` copies `app/`
to a temporary folder for each version, links the packages of that version to it
and puts the golden migrations in
(`packages/core-protocol/fixtures/export-files/adonisjs-*.json`). It runs them on
a real database, compares the schema they made with the diagram they came from,
then rolls them back. The `sql` job of `.github/workflows/ci.yml` runs it on every
supported database.

- `app/` is the same for both versions: the entry of the commands, the packages'
  commands and providers, and the database, which the test gives as environment
  variables. The migrations are TypeScript as exported: Node reads them itself.
- `v7/` and `v6/` pin the packages. To change a version: edit its `package.json`,
  run `bun install` in the folder and commit `bun.lock`.
- The database drivers have the MIT license. SQL Server's is `tedious`, the one
  Knex uses, so Microsoft's own driver is not installed.

To run it on this machine, with the Node of `.nvmrc`:

```sh
cd apps/web
bun install --cwd tests/adonisjs/v7 && bun install --cwd tests/adonisjs/v6
SQL_DATABASE_DIALECT=sqlite bunx --bun vitest run adonisjs-on-databases
```

For the other databases start a container and name it, as the README of
`../laravel` says. SQL Server runs in CI only, where its license terms are
accepted: never start its container on a laptop.
