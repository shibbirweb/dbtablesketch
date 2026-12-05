# Part 1: SQL on databases

## Goal

A new CI job, `sql`, runs once per supported database (MySQL 8.4, PostgreSQL 15, PostgreSQL 19) as a service container, and a Vitest file imports every SQL fixture of that dialect into the core, exports it as SQL and runs the result on the database without errors (EX-02.2). Exporter bugs the databases reveal are fixed in this part. Nothing else in the plan depends on it.

## Read first

- `README.md` (Rules, D6).
- `docs/plans/acceptance/03-import-export.md` lines 68 to 74 (EX-02).
- `apps/web/src/lib/core/ts-core/export/export.test.ts` lines 1 to 40 (helpers to copy).
- `apps/web/src/lib/core/ts-core/import/real-dumps.test.ts` lines 1 to 20 (fixture imports).
- `.github/workflows/ci.yml` lines 204 to 232 (the `e2e` job to copy) and 284 to 295 (`passed`).
- `scripts/ci/workflow-gates.test.ts` lines 83 to 99.

## Known facts

- SQL fixtures (checked 2026-12-06 on `a22ed92`): `apps/web/src/lib/core/ts-core/import/sql/fixtures/shop-mysql.sql`, `shop-postgresql.sql`, and in `real-dumps/`: `sakila/mysql.sql`, `mediawiki/mysql.sql`, `chinook/mysql.sql`, `chinook/postgresql.sql`, `pagila/postgresql.sql`, `adventureworks/postgresql.sql`.
- The core runs in process with `new CoreClient(inProcessTransport(createTypescriptCore()))` (`export.test.ts:18` to `:20`); `open` takes `{ bytes: ArrayBuffer, name }` and reads SQL (`export.test.ts:69`); `export` takes `{ format: "sql", scope: "all", options: {} }` and returns `{ filename, mime, bytes }` (`packages/core-protocol/src/requests.ts:176` to `:179`).
- The acceptance check reads a criterion from a test title in quotes or backticks, also after a condition: `test.skipIf(condition)(\`EX-02.2 ...\`)` counts (`scripts/acceptance.ts:110` to `:118`). A skipped test only matters for Accepted features (`scripts/acceptance.ts:222` to `:233`), so the file is skipped in the `acceptance` and `js` jobs.
- CI rules: only `passed` has a job-level `if`; an area job has one no-op step `if: needs.changes.outputs.js != 'true'` running `echo ...` and every other step `if: needs.changes.outputs.js == 'true'` (`scripts/ci/workflow-gates.test.ts:76` to `:99`). `passed` must need every job (`ci.yml:286`).
- The real dumps use objects the importer skips (domains, views, functions; `real-dumps.test.ts:31` to `:41`). A column whose type is a skipped domain cannot run on a database without the domain.
- Bun 1.4.2 runs the core and Vitest; GitHub's runners have Docker, and a service container's id is `${{ job.services.<name>.id }}`.

## Code

- Files: `apps/web/src/lib/core/ts-core/export/sql-on-databases.test.ts` (new), `.github/workflows/ci.yml` (new job `sql`, `passed` needs it), `scripts/ci/workflow-gates.test.ts` (add `["sql", "js"]` to the area jobs list at line 84), `docs/plans/acceptance/03-import-export.md` only if a fixture is left out (none expected), the exporter files under `apps/web/src/lib/core/ts-core/export/sql/` only for bugs the databases reveal, `CHANGELOG.md` only if an exporter fix changes what users get.
- Names: env variables `SQL_DATABASE_CONTAINER`, `SQL_DATABASE_DIALECT` (`mysql` or `postgresql`), `SQL_DATABASE_NAME` (for example `PostgreSQL 19`); type `ExportFixture = { slug: string; dialect: "mysql" | "postgresql"; sql: string }`; constant `exportFixtures`; functions `bytesOf(text)`, `clientCommand(dialect)`, `scriptInFreshDatabase(dialect, databaseName, sql)`, `runOnDatabase(script)`; describe `"SQL export on real databases"`; test title `` `EX-02.2 the exported SQL of ${fixture.slug} runs on ${databaseName}` ``; CI job `sql` with display name `sql (${{ matrix.database.name }})`, service `database`, step name `Exported SQL runs on ${{ matrix.database.name }}`.
- Pattern to copy: `export.test.ts:18` to `:24` (core and bytes), `real-dumps.test.ts:11` to `:16` (`?raw` imports), the `e2e` job's strategy and steps (`ci.yml:205` to `:232`).

```ts
// EX-02.2: the SQL the exporter writes runs without errors on real databases. CI's `sql` job
// starts each database of its matrix (.github/workflows/ci.yml, the one list of supported
// versions) as a service container and sets the variables below; without them every test is skipped.
import { inProcessTransport } from "@dbtablesketch/core-protocol/conformance";
import { spawnSync } from "node:child_process";
import { describe, expect, test } from "vitest";
import { CoreClient } from "../../core-client";
import { createTypescriptCore } from "../index";
import shopMysql from "../import/sql/fixtures/shop-mysql.sql?raw";
// ... the other seven fixtures from Known facts, one import each

const databaseContainer = process.env.SQL_DATABASE_CONTAINER ?? "";
const databaseDialect = process.env.SQL_DATABASE_DIALECT ?? "";
const databaseName = process.env.SQL_DATABASE_NAME ?? "";

const exportFixtures: ExportFixture[] = [
  { slug: "shop_mysql", dialect: "mysql", sql: shopMysql }, // ... all eight
];

function clientCommand(dialect) {
  // the container's own client, so its version always matches the server
  return dialect === "mysql"
    ? ["mysql", "--user=root", "--password=root", "--batch"]
    : ["psql", "--username=postgres", "--set=ON_ERROR_STOP=1", "--quiet"];
}

function scriptInFreshDatabase(dialect, databaseName, sql) {
  return dialect === "mysql"
    ? `CREATE DATABASE ${databaseName};\nUSE ${databaseName};\n${sql}`
    : `CREATE DATABASE ${databaseName};\n\\connect ${databaseName}\n${sql}`;
}

function runOnDatabase(script) {
  const run = spawnSync("docker", ["exec", "--interactive", databaseContainer, ...clientCommand(databaseDialect)], { input: script, encoding: "utf8" });
  return { exitCode: run.status ?? 1, output: `${run.stdout}${run.stderr}` };
}

describe("SQL export on real databases", () => {
  // Without a database every fixture is listed and skipped, so the file always has tests.
  const fixtures = exportFixtures.filter((fixture) => !databaseContainer || fixture.dialect === databaseDialect);
  for (const fixture of fixtures) {
    test.skipIf(!databaseContainer)(`EX-02.2 the exported SQL of ${fixture.slug} runs on ${databaseName}`, async () => {
      const client = new CoreClient(inProcessTransport(createTypescriptCore()));
      await client.request("open", { bytes: bytesOf(fixture.sql), name: fixture.slug });
      const exported = await client.request("export", { format: "sql", scope: "all", options: {} });
      const result = runOnDatabase(scriptInFreshDatabase(fixture.dialect, `export_${fixture.slug}`, new TextDecoder().decode(exported.bytes)));
      expect(result.exitCode, result.output).toBe(0);
      client.close();
    }, 60_000);
  }
});
```

```yaml
  # EX-02.2: the exported SQL runs on every supported database. This matrix is the one list of
  # supported database versions (oldest and newest PostgreSQL major, MySQL LTS).
  sql:
    name: sql (${{ matrix.database.name }})
    needs: changes
    strategy:
      fail-fast: false
      matrix:
        database:
          - name: MySQL 8.4
            dialect: mysql
            image: mysql:8.4
            health: --health-cmd "mysqladmin ping --host=127.0.0.1 --user=root --password=root" --health-interval 5s --health-timeout 5s --health-retries 30
          - name: PostgreSQL 15
            dialect: postgresql
            image: postgres:15
            health: --health-cmd "pg_isready --username=postgres" --health-interval 5s --health-timeout 5s --health-retries 30
          - name: PostgreSQL 19
            dialect: postgresql
            image: postgres:19
            health: (as PostgreSQL 15)
    runs-on: ubuntu-latest
    services:
      database:
        image: ${{ matrix.database.image }}
        env:
          MYSQL_ROOT_PASSWORD: root
          POSTGRES_PASSWORD: postgres
        options: ${{ matrix.database.health }}
    steps:
      - if: needs.changes.outputs.js != 'true'
        run: echo "No JavaScript or TypeScript changes, nothing to run on the databases."
      # checkout, setup-bun, bun install: as the e2e job, each with if == 'true' (no setup-node)
      - if: needs.changes.outputs.js == 'true'
        name: Exported SQL runs on ${{ matrix.database.name }}
        working-directory: apps/web
        run: |
          bunx --bun svelte-kit sync
          bunx --bun vitest run src/lib/core/ts-core/export/sql-on-databases.test.ts
        env:
          SQL_DATABASE_CONTAINER: ${{ job.services.database.id }}
          SQL_DATABASE_DIALECT: ${{ matrix.database.dialect }}
          SQL_DATABASE_NAME: ${{ matrix.database.name }}
```

## Steps

1. `git pull` on `feat/core-handoff`.
2. Write `sql-on-databases.test.ts` as in Code; run it locally with `cd apps/web && bunx --bun vitest run src/lib/core/ts-core/export/sql-on-databases.test.ts` (all eight skipped).
3. Add the `sql` job to `ci.yml` after `performance`, add `sql` to `passed`'s `needs`, and add `["sql", "js"]` to `workflow-gates.test.ts`; run `bun test scripts/ci/workflow-gates.test.ts`.
4. Run `bun run check`, commit (`ci:[#136] exported SQL runs on MySQL 8.4 and PostgreSQL 15 and 19`) with Status and Handoff, push, and wait for CI.
5. For each failing `sql (...)` test, read the database's error in the log (`gh run view --job <id> --log-failed`). Fix the exporter when its SQL is wrong for that database (a unit test in `export.test.ts` for each fix, keeping EX-02.3's round trip green). When a fixture's source uses an object the importer skips on purpose (a domain type), leave that one fixture out of `exportFixtures` with a comment naming the reason and add a Decision; never leave out a fixture to hide an exporter bug.
6. Push each fix and wait for CI until all three `sql` jobs pass with every other check.

## Done when

- `sql (MySQL 8.4)`, `sql (PostgreSQL 15)` and `sql (PostgreSQL 19)` pass on the part's head commit, each running every fixture of its dialect except any left out with a Decision.
- `workflow-gates.test.ts` passes with the new job, and every other check on the head commit passes.

## Review before ending

- Read one passing `sql` job log and confirm the tests ran (not skipped) on the right database.
- Handoff names the new required check names for the adviser (`sql (MySQL 8.4)`, `sql (PostgreSQL 15)`, `sql (PostgreSQL 19)`; `sync-required-checks.ts` after merge) and any exporter fixes.
- Tick this part in README Status and rewrite README Handoff.
