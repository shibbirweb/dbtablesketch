import { expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import {
  type BothDatabasesInput,
  bothDatabaseProblems,
  rustStringList,
  serverTestNames,
  testDatabaseRecords,
  testDatabaseSource,
} from "./server-tests-on-both-databases";

/** A nextest JUnit report of the given suites, each a list of `[case, passed]`. */
function nextestReport(suites: Record<string, [string, boolean][]>): string {
  const suiteXml = Object.entries(suites).map(([suiteName, cases]) => {
    const caseXml = cases.map(([caseName, passed]) =>
      passed
        ? `<testcase name="${caseName}" classname="${suiteName}" time="0.1"/>`
        : `<testcase name="${caseName}" classname="${suiteName}" time="0.1"><failure message="failed"/></testcase>`,
    );
    return `<testsuite name="${suiteName}" tests="${cases.length}">${caseXml.join("")}</testsuite>`;
  });
  return `<?xml version="1.0" encoding="UTF-8"?><testsuites name="nextest-run">${suiteXml.join("")}</testsuites>`;
}

/** Both runs agree: a setup test on PostgreSQL, a SQLite-only binary test and a settings test. */
function agreeingInput(): BothDatabasesInput {
  const results = [
    { name: "setup::setup_creates_the_first_user", passed: true },
    { name: "binary::sigterm_exits_0", passed: true },
    { name: "database_choice::the_connect_wait_is_30_seconds", passed: true },
    { name: "settings::defaults", passed: true },
    { name: "lib::assets::tests::content_types", passed: true },
  ];
  return {
    sqliteResults: results,
    postgresResults: results,
    records: [{ test: "setup::setup_creates_the_first_user", kind: "postgres" }],
    sqliteOnly: ["binary::sigterm_exits_0"],
    withoutDatabase: ["database_choice::the_connect_wait_is_30_seconds"],
    databaseTestFiles: ["setup", "binary", "database_choice"],
    otherTestFiles: ["settings"],
  };
}

test("SV-07.5 serverTestNames reads the server's suites as file and test, unit tests as lib", () => {
  const xml = nextestReport({
    "dbtablesketch-server": [["assets::tests::content_types", true]],
    "dbtablesketch-server::setup": [["setup_creates_the_first_user", true]],
    "dbtablesketch-server::guards": [["signed_out_routes_answer_401", false]],
    "dbtablesketch-core": [["parses_a_table", true]],
  });
  expect(serverTestNames(xml)).toEqual([
    { name: "lib::assets::tests::content_types", passed: true },
    { name: "setup::setup_creates_the_first_user", passed: true },
    { name: "guards::signed_out_routes_answer_401", passed: false },
  ]);
});

test("SV-07.5 rustStringList reads a constant's strings and leaves out comments", () => {
  const source = `
pub const FIRST: &[&str] = &[
    // "commented::out"
    "binary::sigterm_exits_0",
    "first_run::wal_mode",
];
pub const SECOND: &[&str] = &[];
`;
  expect(rustStringList(source, "FIRST")).toEqual([
    "binary::sigterm_exits_0",
    "first_run::wal_mode",
  ]);
  expect(rustStringList(source, "SECOND")).toEqual([]);
  expect(() => rustStringList(source, "THIRD")).toThrow("THIRD is not a string list");
});

test("SV-07.5 the real test_database.rs has both lists", () => {
  const source = readFileSync(testDatabaseSource, "utf8");
  expect(rustStringList(source, "SQLITE_ONLY_TESTS").length).toBeGreaterThan(0);
  expect(rustStringList(source, "TESTS_WITHOUT_A_DATABASE").length).toBeGreaterThan(0);
});

test("SV-07.5 testDatabaseRecords reads each line and refuses another form", () => {
  expect(testDatabaseRecords("setup::first\tpostgres\nguards::second\tsqlite\n")).toEqual([
    { test: "setup::first", kind: "postgres" },
    { test: "guards::second", kind: "sqlite" },
  ]);
  expect(() => testDatabaseRecords("setup::first mysql\n")).toThrow("Not a test database record");
});

test("SV-07.5 two runs that agree have no problems", () => {
  expect(bothDatabaseProblems(agreeingInput())).toEqual([]);
});

test("SV-07.5 a test in one report only fails the check", () => {
  const input = agreeingInput();
  input.sqliteResults = [...input.sqliteResults, { name: "settings::only_here", passed: true }];
  input.postgresResults = [
    ...input.postgresResults,
    { name: "settings::only_there", passed: true },
  ];
  expect(bothDatabaseProblems(input)).toEqual([
    "settings::only_here ran on SQLite only.",
    "settings::only_there ran on PostgreSQL only.",
  ]);
});

test("SV-07.5 a test that failed or was skipped on either database fails the check", () => {
  const input = agreeingInput();
  input.sqliteResults = input.sqliteResults.map((result) =>
    result.name === "settings::defaults" ? { ...result, passed: false } : result,
  );
  input.postgresResults = input.postgresResults.map((result) =>
    result.name === "binary::sigterm_exits_0" ? { ...result, passed: false } : result,
  );
  expect(bothDatabaseProblems(input)).toEqual([
    "settings::defaults did not pass on SQLite.",
    "binary::sigterm_exits_0 did not pass on PostgreSQL.",
  ]);
});

test("SV-07.5 a database test that opened no PostgreSQL database fails the check", () => {
  const input = agreeingInput();
  input.records = [{ test: "setup::setup_creates_the_first_user", kind: "sqlite" }];
  expect(bothDatabaseProblems(input)).toEqual([
    "setup::setup_creates_the_first_user opened no PostgreSQL database in the PostgreSQL run: open it with test_database, or list it in SQLITE_ONLY_TESTS or TESTS_WITHOUT_A_DATABASE.",
  ]);
});

test("SV-07.5 a listed test that no longer exists or opened a database fails the check", () => {
  const input = agreeingInput();
  input.sqliteOnly = [
    ...input.sqliteOnly,
    "binary::renamed_away",
    "setup::setup_creates_the_first_user",
  ];
  input.withoutDatabase = [...input.withoutDatabase, "database_choice::gone"];
  input.records = [
    ...input.records,
    { test: "database_choice::the_connect_wait_is_30_seconds", kind: "sqlite" },
  ];
  expect(bothDatabaseProblems(input)).toEqual([
    "binary::renamed_away is in SQLITE_ONLY_TESTS, but no such test ran.",
    "setup::setup_creates_the_first_user is in SQLITE_ONLY_TESTS, but it opened PostgreSQL.",
    "database_choice::the_connect_wait_is_30_seconds is in TESTS_WITHOUT_A_DATABASE, but it opened a database.",
    "database_choice::gone is in TESTS_WITHOUT_A_DATABASE, but no such test ran.",
  ]);
});

test("SV-07.5 a server test file in neither file list fails the check", () => {
  const input = agreeingInput();
  const newFileResult = { name: "diagrams::saves_a_diagram", passed: true };
  input.sqliteResults = [...input.sqliteResults, newFileResult];
  input.postgresResults = [...input.postgresResults, newFileResult];
  expect(bothDatabaseProblems(input)).toEqual([
    "tests/diagrams.rs is in neither databaseTestFiles nor otherTestFiles of scripts/ci/server-tests-on-both-databases.ts.",
  ]);
});
