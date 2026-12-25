// The server's repository and API tests run on SQLite and on PostgreSQL from one test list
// (SV-07.5). Reads the cargo-nextest JUnit reports of the SQLite run (the Linux rust job) and the
// PostgreSQL run (the server-postgres job), and the record the PostgreSQL run's tests wrote
// (`DBTABLESKETCH_TEST_DATABASE_RECORD`, one `<file>::<test>\t<sqlite|postgres>` line per database
// opened through `test_database`). Fails when a server test ran or passed on one database only,
// or when a test of a database test file opened no PostgreSQL database without being listed in
// `SQLITE_ONLY_TESTS` or `TESTS_WITHOUT_A_DATABASE` (crates/dbtablesketch-server/tests/common/test_database.rs).
//
//     bun scripts/ci/server-tests-on-both-databases.ts --sqlite <rust-junit.xml> \
//       --postgres <rust-junit.xml> --record <test-databases.txt>
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { junitResults } from "../acceptance";

/** The server package's name, which nextest puts first in each of its suite names. */
const serverPackage = "dbtablesketch-server";

/** Where the two lists of exceptions live, as Rust constants. */
export const testDatabaseSource = join(
  import.meta.dir,
  "..",
  "..",
  "crates",
  serverPackage,
  "tests",
  "common",
  "test_database.rs",
);

/** The server's test files (`tests/<file>.rs`) whose tests open a real database. */
export const databaseTestFiles = [
  "account",
  "account_deletion",
  "account_deletion_api",
  "binary",
  "database_choice",
  "diagram_api",
  "diagram_favorites",
  "diagram_list",
  "diagram_repository",
  "diagram_thumbnails",
  "first_run",
  "guards",
  "instance_settings",
  "migrations",
  "playground",
  "reset_password",
  "secrets",
  "sessions",
  "setup",
  "share_id_log",
  "share_image",
  "shared_page_headers",
  "shared_versions",
  "sharing",
  "sign_in_limit",
  "sign_up",
  "snapshots",
  "update_check_api",
  "update_check_daily",
  "version_api",
  "version_repository",
];

/**
 * The server's test files whose tests use only fakes, settings or pure functions, and
 * `postgres_tls`, whose tests open the TLS-only database of `tls-only-postgres.ts`.
 */
export const otherTestFiles = [
  "app",
  "health",
  "healthcheck",
  "postgres_tls",
  "router",
  "settings",
  "source_url",
  "test_database",
  "update_check_source",
];

/** A server test in a report: `<file>::<test>` for `tests/<file>.rs`, `lib::<path>` for unit tests. */
export type ServerTestResult = { name: string; passed: boolean };

/** One database a test opened through `test_database`. */
export type TestDatabaseRecord = { test: string; kind: "sqlite" | "postgres" };

export type BothDatabasesInput = {
  sqliteResults: ServerTestResult[];
  postgresResults: ServerTestResult[];
  records: TestDatabaseRecord[];
  sqliteOnly: string[];
  withoutDatabase: string[];
  databaseTestFiles: string[];
  otherTestFiles: string[];
};

function attributeValue(attributes: string, attributeName: string): string | undefined {
  return new RegExp(`\\b${attributeName}="([^"]*)"`).exec(attributes)?.[1];
}

/**
 * The server package's test cases from a nextest JUnit report, with passed or not. Nextest names
 * a suite `<package>` for the library's unit tests and `<package>::<binary>` for each file under
 * `tests/`, and each case by its path inside that binary.
 */
export function serverTestNames(xml: string): ServerTestResult[] {
  const results: ServerTestResult[] = [];
  for (const match of xml.matchAll(/<testsuite\b([^>]*?)>([\s\S]*?)<\/testsuite>/g)) {
    const [, attributes = "", body = ""] = match;
    const suiteName = attributeValue(attributes, "name") ?? "";
    if (suiteName !== serverPackage && !suiteName.startsWith(`${serverPackage}::`)) {
      continue;
    }
    const binaryName = suiteName.slice(serverPackage.length + 2) || "lib";
    for (const result of junitResults(body)) {
      results.push({ name: `${binaryName}::${result.name}`, passed: result.passed });
    }
  }
  return results;
}

/** The strings of `pub const <constantName>: &[&str] = &[...];` in a Rust source, comments left out. */
export function rustStringList(source: string, constantName: string): string[] {
  const match = new RegExp(`pub const ${constantName}: &\\[&str\\] = &\\[([\\s\\S]*?)\\];`).exec(
    source,
  );
  if (!match) {
    throw new Error(`${constantName} is not a string list in the Rust source`);
  }
  const body = (match[1] ?? "").replace(/\/\/[^\n]*/g, "");
  return [...body.matchAll(/"([^"]*)"/g)].map((stringMatch) => stringMatch[1] ?? "");
}

/** The record file's lines; a line in another form is an error. */
export function testDatabaseRecords(text: string): TestDatabaseRecord[] {
  return text
    .split("\n")
    .filter((line) => line.trim() !== "")
    .map((line) => {
      const [test, kind] = line.split("\t");
      if (!test || (kind !== "sqlite" && kind !== "postgres")) {
        throw new Error(`Not a test database record line: ${line}`);
      }
      return { test, kind };
    });
}

/** The file part of `<file>::<test>`. */
function testFile(testName: string): string {
  return testName.split("::")[0] ?? "";
}

/** Whether a test binary comes from the package's sources (unit tests) rather than `tests/`. */
function isSourceBinary(binaryName: string): boolean {
  return binaryName === "lib" || binaryName.startsWith("bin/");
}

/** What breaks SV-07.5, as readable lines; empty when both runs agree. */
export function bothDatabaseProblems(input: BothDatabasesInput): string[] {
  const problems: string[] = [];
  const sqliteNames = new Map(input.sqliteResults.map((result) => [result.name, result.passed]));
  const postgresNames = new Map(
    input.postgresResults.map((result) => [result.name, result.passed]),
  );
  for (const [name, passed] of sqliteNames) {
    if (!postgresNames.has(name)) {
      problems.push(`${name} ran on SQLite only.`);
    } else if (!passed) {
      problems.push(`${name} did not pass on SQLite.`);
    }
  }
  for (const [name, passed] of postgresNames) {
    if (!sqliteNames.has(name)) {
      problems.push(`${name} ran on PostgreSQL only.`);
    } else if (!passed) {
      problems.push(`${name} did not pass on PostgreSQL.`);
    }
  }

  const knownFiles = new Set([...input.databaseTestFiles, ...input.otherTestFiles]);
  const unknownFiles = new Set(
    [...postgresNames.keys(), ...sqliteNames.keys()]
      .map(testFile)
      .filter((file) => !isSourceBinary(file) && !knownFiles.has(file)),
  );
  for (const file of unknownFiles) {
    problems.push(
      `tests/${file}.rs is in neither databaseTestFiles nor otherTestFiles of scripts/ci/server-tests-on-both-databases.ts.`,
    );
  }

  const sqliteOnly = new Set(input.sqliteOnly);
  const withoutDatabase = new Set(input.withoutDatabase);
  const openedPostgres = new Set(
    input.records.filter((record) => record.kind === "postgres").map((record) => record.test),
  );
  const openedAny = new Set(input.records.map((record) => record.test));
  const databaseFiles = new Set(input.databaseTestFiles);
  for (const name of postgresNames.keys()) {
    if (!databaseFiles.has(testFile(name))) {
      continue;
    }
    if (sqliteOnly.has(name) || withoutDatabase.has(name)) {
      continue;
    }
    if (!openedPostgres.has(name)) {
      problems.push(
        `${name} opened no PostgreSQL database in the PostgreSQL run: open it with test_database, or list it in SQLITE_ONLY_TESTS or TESTS_WITHOUT_A_DATABASE.`,
      );
    }
  }
  for (const name of sqliteOnly) {
    if (!postgresNames.has(name)) {
      problems.push(`${name} is in SQLITE_ONLY_TESTS, but no such test ran.`);
    } else if (openedPostgres.has(name)) {
      problems.push(`${name} is in SQLITE_ONLY_TESTS, but it opened PostgreSQL.`);
    }
  }
  for (const name of withoutDatabase) {
    if (!postgresNames.has(name)) {
      problems.push(`${name} is in TESTS_WITHOUT_A_DATABASE, but no such test ran.`);
    } else if (openedAny.has(name)) {
      problems.push(`${name} is in TESTS_WITHOUT_A_DATABASE, but it opened a database.`);
    }
  }
  return problems;
}

function argumentValue(args: string[], flag: string): string | undefined {
  const index = args.indexOf(flag);
  return index >= 0 ? args[index + 1] : undefined;
}

function main(args: string[]): number {
  const sqliteReport = argumentValue(args, "--sqlite");
  const postgresReport = argumentValue(args, "--postgres");
  const recordFile = argumentValue(args, "--record");
  if (!sqliteReport || !postgresReport || !recordFile) {
    console.error("Usage: --sqlite <rust-junit.xml> --postgres <rust-junit.xml> --record <file>");
    return 1;
  }
  const hasSqliteReport = existsSync(sqliteReport);
  const hasPostgresReport = existsSync(postgresReport);
  if (!hasSqliteReport && !hasPostgresReport) {
    console.log("No Rust changes: neither report exists.");
    return 0;
  }
  if (!hasSqliteReport || !hasPostgresReport) {
    const missing = hasSqliteReport ? postgresReport : sqliteReport;
    console.error(`The server tests ran on one database only: ${missing} is missing.`);
    return 1;
  }
  if (!existsSync(recordFile)) {
    console.error(`The PostgreSQL run's test database record ${recordFile} is missing.`);
    return 1;
  }
  const rustSource = readFileSync(testDatabaseSource, "utf8");
  const sqliteResults = serverTestNames(readFileSync(sqliteReport, "utf8"));
  const postgresResults = serverTestNames(readFileSync(postgresReport, "utf8"));
  const problems = bothDatabaseProblems({
    sqliteResults,
    postgresResults,
    records: testDatabaseRecords(readFileSync(recordFile, "utf8")),
    sqliteOnly: rustStringList(rustSource, "SQLITE_ONLY_TESTS"),
    withoutDatabase: rustStringList(rustSource, "TESTS_WITHOUT_A_DATABASE"),
    databaseTestFiles,
    otherTestFiles,
  });
  if (problems.length > 0) {
    console.error(`The server tests did not run alike on both databases:\n${problems.join("\n")}`);
    return 1;
  }
  console.log(
    `${postgresResults.length} server tests passed on SQLite and on PostgreSQL, the database tests on each.`,
  );
  return 0;
}

if (import.meta.main) {
  process.exit(main(process.argv.slice(2)));
}
