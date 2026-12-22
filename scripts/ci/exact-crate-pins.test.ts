import { expect, test } from "bun:test";
import { pinProblems } from "./exact-crate-pins";

function manifest(dependencyLine: string): { path: string; text: string } {
  return {
    path: "crates/dbtablesketch-core/Cargo.toml",
    text: `[package]\nname = "dbtablesketch-core"\n\n[dependencies]\nserde_json = "1"\n${dependencyLine}\n`,
  };
}

function lock(...sqlparserVersions: string[]): string {
  const sqlparserEntries = sqlparserVersions.map(
    (version) => `[[package]]\nname = "sqlparser"\nversion = "${version}"\n`,
  );
  return [
    "version = 4\n",
    '[[package]]\nname = "serde_json"\nversion = "1.0.0"\n',
    ...sqlparserEntries,
  ].join("\n");
}

test("CR-03.12 sqlparser pinned exactly, with the same version locked, passes", () => {
  const line = 'sqlparser = { version = "=0.64.0", default-features = false, optional = true }';
  expect(pinProblems([manifest(line)], lock("0.64.0"))).toEqual([]);
  expect(pinProblems([manifest('sqlparser = "=0.64.0"')], lock("0.64.0"))).toEqual([]);
});

test("CR-03.12 a caret or tilde requirement fails and names the file", () => {
  for (const requirement of ['"0.64.0"', '"^0.64.0"', '"~0.64.0"', '">=0.64"']) {
    const problems = pinProblems([manifest(`sqlparser = ${requirement}`)], lock("0.64.0"));
    expect(problems).toEqual([
      `crates/dbtablesketch-core/Cargo.toml [dependencies] requires sqlparser as ${requirement}; it must be pinned exactly, as "=x.y.z"`,
    ]);
  }
});

test("CR-03.12 a table form without an exact version fails", () => {
  const problems = pinProblems(
    [manifest('sqlparser = { version = "0.64", features = ["std"] }')],
    lock("0.64.0"),
  );
  expect(problems).toHaveLength(1);
  expect(problems[0]).toContain('requires sqlparser as "0.64"');
  const dottedTable = {
    path: "crates/other/Cargo.toml",
    text: '[package]\nname = "other"\n\n[dev-dependencies.sqlparser]\nversion = "~0.64.0"\n',
  };
  expect(pinProblems([dottedTable], lock("0.64.0"))).toEqual([
    'crates/other/Cargo.toml [dev-dependencies] requires sqlparser as "~0.64.0"; it must be pinned exactly, as "=x.y.z"',
  ]);
});

test("CR-03.12 a renamed dependency is judged by its package name", () => {
  const problems = pinProblems(
    [manifest('sql_parser = { package = "sqlparser", version = "0.64.0" }')],
    lock("0.64.0"),
  );
  expect(problems).toHaveLength(1);
});

test("CR-03.12 a lock with another version or two versions fails", () => {
  const pinned = manifest('sqlparser = "=0.64.0"');
  expect(pinProblems([pinned], lock("0.65.0"))).toEqual([
    "Cargo.lock holds sqlparser 0.65.0, but the manifests pin 0.64.0",
  ]);
  expect(pinProblems([pinned], lock("0.64.0", "0.63.0"))).toEqual([
    "Cargo.lock holds sqlparser more than once: 0.64.0, 0.63.0",
    "Cargo.lock holds sqlparser 0.63.0, but the manifests pin 0.64.0",
  ]);
});

test("CR-03.12 the DBML parser's lexer and tree must be pinned exactly", () => {
  for (const [crateName, version] of [
    ["logos", "0.16.2"],
    ["rowan", "0.17.0"],
  ]) {
    const lockText = `[[package]]\nname = "${crateName}"\nversion = "${version}"\n`;
    expect(pinProblems([manifest(`${crateName} = "=${version}"`)], lockText)).toEqual([]);
    expect(pinProblems([manifest(`${crateName} = "${version}"`)], lockText)).toHaveLength(1);
  }
});
