import { describe, expect, test } from "bun:test";

import {
  checkAcceptance,
  type Feature,
  junitResults,
  parseAcceptanceFile,
  parseReadmeStatus,
  type ReadmeStatus,
  rustTests,
  testPassed,
  typescriptTests,
} from "./acceptance";

const acceptanceFile = [
  "# Acceptance: Example",
  "",
  "## TB-11 Resize a table",
  "",
  "Phase 1 (with a note).",
  "",
  "- [x] TB-11.1 Dragging an edge changes the width. (#42)",
  "- [ ] TB-11.2 Width never goes below the content.",
  "",
  "## Groups",
  "",
  "## TB-12 Default name",
  "",
  "Phase 1.",
  "",
  "- [ ] TB-12.1 An empty name gets a default.",
].join("\n");

const features: Feature[] = parseAcceptanceFile("01-example.md", acceptanceFile);

function readmeWith(
  statusTb11: string,
  line = "**Accepted: 0 / 2 features, 1 / 3 criteria ticked.**",
): ReadmeStatus {
  return parseReadmeStatus(
    [
      line,
      "",
      "| Feature | Name | Phase | Criteria | Status |",
      "| --- | --- | --- | --- | --- |",
      `| [TB-11](01-example.md#tb-11-resize-a-table) | Resize a table | Phase 1 | 2 | ${statusTb11} |`,
      "| [TB-12](01-example.md#tb-12-default-name) | Default name | Phase 1 | 1 | Not started |",
    ].join("\n"),
  );
}

const typescriptSource =
  '  test("TB-11.1 resizing saves the width", () => {});\n  it(\'TB-12.1 empty names\', () => {});\n  const label = "TB-11.2 not a test";';
const rustSource =
  "    // AC: TB-11.2\n    #[test]\n    fn width_has_a_minimum() {}\n    #[test]\n    fn unrelated() {}";

describe("reading", () => {
  test("DR-06.1 acceptance files give features, phases and ticked criteria", () => {
    expect(
      features.map((feature) => [feature.id, feature.name, feature.phase, feature.criteria.length]),
    ).toEqual([
      ["TB-11", "Resize a table", "Phase 1", 2],
      ["TB-12", "Default name", "Phase 1", 1],
    ]);
    expect(features[0]?.criteria.map((criterion) => criterion.ticked)).toEqual([true, false]);
  });

  test("DR-06.1 tests are found by their title in TypeScript and by // AC: in Rust", () => {
    expect(typescriptTests("a.test.ts", typescriptSource).map((found) => found.id)).toEqual([
      "TB-11.1",
      "TB-12.1",
    ]);
    expect(rustTests("lib.rs", rustSource)).toEqual([
      { id: "TB-11.2", name: "width_has_a_minimum", file: "lib.rs" },
    ]);
  });

  test("DR-06.1 conditional tests name criteria too", () => {
    const source =
      "  test.if(isLive)(\"DR-01.3 the ruleset protects develop\", () => {});\n  test.skipIf(!isLive)('DR-01.4 merge commits only', () => {});";
    expect(typescriptTests("b.test.ts", source)).toEqual([
      { id: "DR-01.3", name: "DR-01.3 the ruleset protects develop", file: "b.test.ts" },
      { id: "DR-01.4", name: "DR-01.4 merge commits only", file: "b.test.ts" },
    ]);
  });

  test("DR-06.1 JUnit reports give passed and failed test cases", () => {
    const xml =
      '<testsuite><testcase name="TB-11.1 resizing saves the width" /><testcase name="x::width_has_a_minimum"><failure message="no"/></testcase><testcase name="TB-12.1 empty &quot;names&quot;"></testcase></testsuite>';
    expect(junitResults(xml)).toEqual([
      { name: "TB-11.1 resizing saves the width", passed: true },
      { name: "x::width_has_a_minimum", passed: false },
      { name: 'TB-12.1 empty "names"', passed: true },
    ]);
  });

  test("DR-06.1 results match Bun titles, Vitest suite paths and Rust function paths", () => {
    const bunTest = { id: "TB-11.1", name: "TB-11.1 resizing saves the width", file: "a.test.ts" };
    const rustTest = { id: "TB-11.2", name: "width_has_a_minimum", file: "lib.rs" };
    expect(testPassed(bunTest, [{ name: "TB-11.1 resizing saves the width", passed: true }])).toBe(
      true,
    );
    expect(
      testPassed(bunTest, [
        { name: "canvas > tables > TB-11.1 resizing saves the width", passed: true },
      ]),
    ).toBe(true);
    expect(
      testPassed(rustTest, [{ name: "core::layout::tests::width_has_a_minimum", passed: true }]),
    ).toBe(true);
    expect(
      testPassed(bunTest, [{ name: "TB-11.1 resizing saves the width again", passed: true }]),
    ).toBe(false);
    expect(testPassed(bunTest, [{ name: "TB-11.1 resizing saves the width", passed: false }])).toBe(
      false,
    );
  });
});

describe("report", () => {
  const tests = [
    ...typescriptTests("a.test.ts", typescriptSource),
    ...rustTests("lib.rs", rustSource),
  ];

  test("DR-06.1 reports per feature which criteria have tests and which passed", () => {
    const results = [
      { name: "TB-11.1 resizing saves the width", passed: true },
      { name: "core::tests::width_has_a_minimum", passed: false },
    ];
    const { problems, reports } = checkAcceptance({
      features,
      readme: readmeWith("In progress"),
      tests,
      results,
    });
    expect(problems).toEqual([]);
    expect(reports[0]?.criteria).toEqual([
      { id: "TB-11.1", ticked: true, tests: 1, passed: true },
      { id: "TB-11.2", ticked: false, tests: 1, passed: false },
    ]);
    expect(reports[1]?.criteria[0]).toEqual({
      id: "TB-12.1",
      ticked: false,
      tests: 1,
      passed: false,
    });
  });

  test("DR-06.1 without reports, pass state is unknown but names still count", () => {
    const { reports } = checkAcceptance({
      features,
      readme: readmeWith("In progress"),
      tests,
      results: null,
    });
    expect(reports[0]?.criteria[0]).toEqual({
      id: "TB-11.1",
      ticked: true,
      tests: 1,
      passed: null,
    });
  });
});

describe("rules", () => {
  const passing = [
    { name: "TB-11.1 resizing saves the width", passed: true },
    { name: "width_has_a_minimum", passed: true },
  ];
  const allTicked = parseAcceptanceFile(
    "01-example.md",
    acceptanceFile.replace("- [ ] TB-11.2", "- [x] TB-11.2"),
  );
  const tests = [
    ...typescriptTests("a.test.ts", typescriptSource),
    ...rustTests("lib.rs", rustSource),
  ];
  const acceptedLine = "**Accepted: 1 / 2 features, 2 / 3 criteria ticked.**";

  test("DR-06.2 an Accepted feature with every criterion ticked and passing is fine", () => {
    const readme = readmeWith("Accepted 2026-12-01", acceptedLine);
    expect(
      checkAcceptance({ features: allTicked, readme, tests, results: passing }).problems,
    ).toEqual([]);
  });

  test("DR-06.2 an Accepted feature fails when a criterion has no passing test", () => {
    const readme = readmeWith("Accepted 2026-12-01", acceptedLine);
    const results = [{ name: "TB-11.1 resizing saves the width", passed: true }];
    expect(checkAcceptance({ features: allTicked, readme, tests, results }).problems).toEqual([
      "TB-11 is Accepted but TB-11.2 has no passing test in this run",
    ]);
  });

  test("DR-06.2 an Accepted feature fails when a criterion is not ticked", () => {
    const readme = readmeWith(
      "Accepted 2026-12-01",
      "**Accepted: 1 / 2 features, 1 / 3 criteria ticked.**",
    );
    expect(checkAcceptance({ features, readme, tests, results: passing }).problems).toEqual([
      "TB-11 is Accepted but TB-11.2 is not ticked",
    ]);
  });

  test("DR-06.2 a test naming an unknown criterion fails", () => {
    const unknown = typescriptTests("b.test.ts", '  test("TB-11.9 does not exist", () => {});');
    expect(
      checkAcceptance({
        features,
        readme: readmeWith("In progress"),
        tests: unknown,
        results: null,
      }).problems,
    ).toContain('b.test.ts: test "TB-11.9 does not exist" names TB-11.9, which is not a criterion');
  });

  test("DR-06.2 the README status line must match the files", () => {
    const readme = readmeWith(
      "In progress",
      "**Accepted: 0 / 2 features, 0 / 3 criteria ticked.**",
    );
    expect(checkAcceptance({ features, readme, tests, results: null }).problems).toEqual([
      "README status line says 0 / 2 features, 0 / 3 criteria; the files say 0 / 2 features, 1 / 3 criteria",
    ]);
  });

  test("DR-06.2 the README status table must match the files", () => {
    const readme = readmeWith("In progress");
    readme.rows[0] = { ...readme.rows[0]!, criteria: 5, phase: "Phase 2" };
    readme.rows.push({
      id: "TB-99",
      name: "Ghost",
      phase: "Phase 1",
      criteria: 1,
      status: "Not started",
    });
    expect(checkAcceptance({ features, readme, tests, results: null }).problems).toEqual([
      "README table: TB-11 is in Phase 2, the file says Phase 1",
      "README table: TB-11 has 5 criteria, the file has 2",
      "README table: TB-99 has no section in the acceptance files",
    ]);
  });

  test("a ticked criterion without any test fails", () => {
    expect(
      checkAcceptance({ features, readme: readmeWith("In progress"), tests: [], results: null })
        .problems,
    ).toEqual(["TB-11.1 is ticked but no test names it"]);
  });
});
