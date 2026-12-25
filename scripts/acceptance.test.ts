import { describe, expect, test } from "bun:test";

import {
  checkAcceptance,
  criterionPassed,
  type Feature,
  junitResults,
  parseAcceptanceFile,
  parseReadmeStatus,
  type ReadmeStatus,
  rustTests,
  testFileSuite,
  type TestResult,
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
      { id: "TB-11.2", name: "width_has_a_minimum", file: "lib.rs", suite: "rust" },
    ]);
  });

  test("DR-06.1 conditional tests name criteria too", () => {
    const source =
      "  test.if(isLive)(\"DR-01.3 the ruleset protects develop\", () => {});\n  test.skipIf(!isLive)('DR-01.4 merge commits only', () => {});";
    expect(typescriptTests("b.test.ts", source)).toEqual([
      {
        id: "DR-01.3",
        name: "DR-01.3 the ruleset protects develop",
        file: "b.test.ts",
        suite: "vitest",
      },
      { id: "DR-01.4", name: "DR-01.4 merge commits only", file: "b.test.ts", suite: "vitest" },
    ]);
  });

  test("DR-06.1 a title that starts with several criterion IDs names each of them", () => {
    const source =
      "  test(`CR-04.9 CR-02.2 the main thread never blocks over ${budget} ms`, async () => {});";
    const title = "CR-04.9 CR-02.2 the main thread never blocks over ${budget} ms";
    expect(typescriptTests("apps/web/tests/performance/import-speed.spec.ts", source)).toEqual([
      {
        id: "CR-04.9",
        name: title,
        file: "apps/web/tests/performance/import-speed.spec.ts",
        suite: "performance",
      },
      {
        id: "CR-02.2",
        name: title,
        file: "apps/web/tests/performance/import-speed.spec.ts",
        suite: "performance",
      },
    ]);
  });

  test("DR-06.1 JUnit reports give passed and failed test cases", () => {
    const xml =
      '<testsuite><testcase name="TB-11.1 resizing saves the width" /><testcase name="x::width_has_a_minimum"><failure message="no"/></testcase><testcase name="TB-12.1 empty &quot;names&quot;"></testcase></testsuite>';
    expect(junitResults(xml)).toEqual([
      { name: "TB-11.1 resizing saves the width", passed: true },
      { name: "x::width_has_a_minimum", passed: false, suite: "rust" },
      { name: 'TB-12.1 empty "names"', passed: true },
    ]);
  });

  test("DR-06.2 a title that is a template matches every text in its interpolations, and no other title", () => {
    const [templateTest] = typescriptTests(
      "apps/web/tests/e2e/locate.spec.ts",
      "  test(`CV-08.1 a table (at 100%) is found (${side}) in ${theme}`, async () => {});",
    );
    const isPassedBy = (name: string, passed = true) =>
      testPassed(templateTest!, [{ name, passed, suite: "playwright" }]);
    expect(isPassedBy("CV-08.1 a table (at 100%) is found (real) in dark")).toBe(true);
    expect(isPassedBy("locating › CV-08.1 a table (at 100%) is found (preview) in light")).toBe(
      true,
    );
    expect(isPassedBy("CV-08.1 a table (at 100%) is found (real) in dark", false)).toBe(false);
    expect(isPassedBy("CV-08.1 a table is found (real) in dark")).toBe(false);
    expect(isPassedBy("CV-08.2 a table (at 100%) is found (real) in dark")).toBe(false);
    const [eachTest] = typescriptTests(
      "apps/web/src/lib/dump-commands.test.ts",
      '  test.each(commands)("IM-08.3 $command imports without errors", () => {});',
    );
    expect(
      testPassed(eachTest!, [
        {
          name: "dumps > IM-08.3 mysqldump --no-data imports without errors",
          passed: true,
          suite: "vitest",
        },
      ]),
    ).toBe(true);
    expect(isPassedBy("not CV-08.1 a table (at 100%) is found (real) in dark")).toBe(false);
  });

  test("DR-06.1 results match Bun titles, Vitest suite paths and Rust function paths", () => {
    const bunTest = {
      id: "TB-11.1",
      name: "TB-11.1 resizing saves the width",
      file: "scripts/a.test.ts",
      suite: "bun",
    } as const;
    const rustTest = {
      id: "TB-11.2",
      name: "width_has_a_minimum",
      file: "lib.rs",
      suite: "rust",
    } as const;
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

  test("DR-06.1 a test's suite comes from its file and a result's from its report", () => {
    expect(
      [
        "scripts/acceptance.test.ts",
        "website/lib/docs/pages.test.ts",
        "apps/web/src/lib/state/table.test.ts",
        "apps/web/tests/design-parity/preview-fixtures.test.ts",
        "packages/file-format/src/file-format.test.ts",
        "apps/web/tests/e2e/columns-enums.spec.ts",
        "apps/web/tests/performance/canvas-speed.spec.ts",
        "apps/web/tests/server/server-build.spec.ts",
        "apps/web/tests/docker/docker-smoke.spec.ts",
        "website/tests/e2e/site.spec.ts",
        "crates/dbtablesketch-core/src/lib.rs",
        "crates/dbtablesketch-wasm/tests/wasm-core.test.ts",
      ].map(testFileSuite),
    ).toEqual([
      "bun",
      "bun",
      "vitest",
      "vitest",
      "vitest",
      "playwright",
      "performance",
      "server",
      "docker",
      "website",
      "rust",
      "crates",
    ]);
    const bunReport =
      '<testcase name="TB-11.1 a" classname="reading" file="scripts/a.test.ts" line="3" />';
    const vitestReport = '<testcase classname="src/a.test.ts" name="reading &gt; TB-11.1 a" />';
    const playwrightReport =
      '<testcase name="resizing › TB-11.1 a" classname="tables-resize.spec.ts" time="1" />';
    const rustReport = '<testcase name="layout::tests::width" classname="dbtablesketch-core" />';
    expect(
      [
        junitResults(bunReport, "test-reports/scripts.xml"),
        junitResults(vitestReport, "test-reports/web.xml"),
        junitResults(playwrightReport, "test-reports/playwright/junit-e2e-app-0/e2e-junit.xml"),
        junitResults(playwrightReport, "test-reports/playwright/performance-junit.xml"),
        junitResults(
          playwrightReport,
          "test-reports/artifacts/junit-server-e2e/server-e2e-junit.xml",
        ),
        junitResults(rustReport, "test-reports/rust.xml"),
      ].map((results) => results[0]?.suite),
    ).toEqual(["bun", "vitest", "playwright", "performance", "server", "rust"]);
  });

  test("DR-06.1 a cargo-nextest report is read as the rust suite", () => {
    const xml = [
      '<testcase name="tests::version_is_semver" classname="dbtablesketch-core" time="0.001" />',
      '<testcase name="opens_a_file" classname="dbtablesketch-core::import" time="0.002" />',
    ].join("\n");
    expect(
      junitResults(xml, "test-reports/artifacts/junit-rust/rust-junit.xml").map(
        (result) => result.suite,
      ),
    ).toEqual(["rust", "rust"]);
  });

  test("DR-06.1 a Rust test named by AC passes by its function name", () => {
    const integrationTestSource = ["// AC: TB-11.1", "fn opens_a_file() {}"].join("\n");
    const rustFeatures = features.slice(0, 1);
    const check = (results: TestResult[]) =>
      checkAcceptance({
        features: rustFeatures,
        readme: readmeWith("In progress"),
        tests: rustTests("crates/dbtablesketch-core/tests/import.rs", integrationTestSource),
        results,
      }).reports[0]?.criteria[0]?.passed;
    const reportPath = "test-reports/artifacts/junit-rust/rust-junit.xml";
    expect(
      check(junitResults('<testcase name="opens_a_file" classname="core::import" />', reportPath)),
    ).toBe(true);
    expect(
      check(
        junitResults(
          '<testcase name="opens_a_file" classname="core::import"><failure /></testcase>',
          reportPath,
        ),
      ),
    ).toBe(false);
    expect(
      check(
        junitResults('<testcase name="a" classname="src/a.test.ts" />', "test-reports/web.xml"),
      ),
    ).toBe(null);
  });

  test("DR-06.1 the reports of the Bun tests in the crates are a suite of their own", () => {
    const xml =
      '<testcase name="TB-11.1 a" classname="" file="crates/dbtablesketch-wasm/tests/a.test.ts" />';
    for (const crate of ["wasm", "harness"]) {
      const reportPath = `test-reports/artifacts/junit-crates/crates-${crate}-junit.xml`;
      expect(junitResults(xml, reportPath).map((result) => result.suite)).toEqual(["crates"]);
    }
    const [namedTest] = typescriptTests(
      "crates/dbtablesketch-wasm/tests/a.test.ts",
      'test("TB-11.1 a", () => {});',
    );
    // Without a Rust change the crates' tests do not run, which is no failure.
    expect(criterionPassed([namedTest!], junitResults(xml, "test-reports/scripts.xml"))).toBeNull();
    expect(
      criterionPassed([namedTest!], junitResults(xml, "test-reports/crates-wasm-junit.xml")),
    ).toBe(true);
  });

  test("DR-06.1 a website report is read as the website suite", () => {
    const xml =
      '<testsuite name="landing.spec.ts"><testcase name="landing › WS-01.1 the landing page loads" classname="landing.spec.ts" time="0.8" /></testsuite>';
    expect(
      junitResults(xml, "website/test-results/website-junit.xml").map((result) => result.suite),
    ).toEqual(["website"]);
    expect(
      junitResults(xml, "apps/web/test-results/e2e-junit.xml").map((result) => result.suite),
    ).toEqual(["playwright"]);
  });

  test("DR-06.1 a Docker smoke report is read as the docker suite", () => {
    const xml =
      '<testsuite name="docker-smoke.spec.ts"><testcase name="SV-02.6 the image works" classname="docker-smoke.spec.ts" time="9.1" /></testsuite>';
    expect(
      junitResults(xml, "apps/web/test-results/docker-smoke-junit.xml").map(
        (result) => result.suite,
      ),
    ).toEqual(["docker"]);
    expect(
      junitResults(xml, "apps/web/test-results/server-e2e-junit.xml").map((result) => result.suite),
    ).toEqual(["server"]);
  });

  test("DR-06.1 a Docker smoke test counts as not run without its report, and passes with it", () => {
    const dockerTests = typescriptTests(
      "apps/web/tests/docker/docker-smoke.spec.ts",
      '  test("SV-02.6 the image works", async ({ page }) => {});',
    );
    expect(dockerTests.map((test) => test.suite)).toEqual(["docker"]);
    const otherReport = junitResults(
      '<testcase name="a" classname="src/a.test.ts" />',
      "test-reports/web.xml",
    );
    expect(criterionPassed(dockerTests, otherReport)).toBe(null);
    const dockerReport = junitResults(
      '<testcase name="SV-02.6 the image works" classname="docker-smoke.spec.ts" />',
      "apps/web/test-results/docker-smoke-junit.xml",
    );
    expect(criterionPassed(dockerTests, dockerReport)).toBe(true);
  });

  test("DR-06.1 a Playwright test in a report counts as passed", () => {
    const [playwrightTest] = typescriptTests(
      "apps/web/tests/e2e/tables-resize.spec.ts",
      '  test("TB-11.2 width never goes below the content", async ({ page }) => {});',
    );
    const report =
      '<testsuite name="tables-resize.spec.ts" hostname="app"><testcase name="resizing on the real page › TB-11.2 width never goes below the content" classname="tables-resize.spec.ts" time="1.2"></testcase></testsuite>';
    expect(playwrightTest?.suite).toBe("playwright");
    expect(testPassed(playwrightTest!, junitResults(report, "e2e-junit.xml"))).toBe(true);
    const sameTitleInVitest =
      '<testcase classname="src/resize.test.ts" name="resizing › TB-11.2 width never goes below the content" />';
    expect(testPassed(playwrightTest!, junitResults(sameTitleInVitest, "web.xml"))).toBe(false);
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

  test("DR-06.1 a test whose suite did not run in this change counts as not run", () => {
    const suiteTests = [
      ...typescriptTests(
        "scripts/a.test.ts",
        '  test("TB-11.1 resizing saves the width", () => {});',
      ),
      ...typescriptTests(
        "apps/web/tests/e2e/tables-resize.spec.ts",
        '  test("TB-11.2 width never goes below the content", async () => {});',
      ),
      ...typescriptTests("scripts/b.test.ts", '  test("TB-12.1 empty names", () => {});'),
    ];
    const onlyBunRan = junitResults(
      '<testcase name="TB-11.1 resizing saves the width" classname="" file="scripts/a.test.ts" />',
      "test-reports/scripts.xml",
    );
    const { reports } = checkAcceptance({
      features,
      readme: readmeWith("In progress"),
      tests: suiteTests,
      results: onlyBunRan,
    });
    expect(reports[0]?.criteria.map((criterion) => criterion.passed)).toEqual([true, null]);
    expect(reports[1]?.criteria[0]?.passed).toBe(false);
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

  describe("with a Playwright test", () => {
    const playwrightTests = [
      ...typescriptTests(
        "scripts/a.test.ts",
        '  test("TB-11.1 resizing saves the width", () => {});',
      ),
      ...typescriptTests(
        "apps/web/tests/e2e/tables-resize.spec.ts",
        '  test("TB-11.2 width never goes below the content", async () => {});',
      ),
    ];
    const bunReport =
      '<testcase name="TB-11.1 resizing saves the width" classname="" file="scripts/a.test.ts" />';
    const readme = readmeWith("Accepted 2026-12-01", acceptedLine);

    test("DR-06.2 an Accepted feature fails when its Playwright test ran and failed", () => {
      const results = [
        ...junitResults(bunReport, "test-reports/scripts.xml"),
        ...junitResults(
          '<testcase name="resizing › TB-11.2 width never goes below the content" classname="tables-resize.spec.ts"><failure message="width 40" /></testcase><testcase name="TB-30.1 other" classname="other.spec.ts" />',
          "test-reports/playwright/junit-e2e-app-0/e2e-junit.xml",
        ),
      ];
      expect(
        checkAcceptance({ features: allTicked, readme, tests: playwrightTests, results }).problems,
      ).toEqual(["TB-11 is Accepted but TB-11.2 has no passing test in this run"]);
    });

    test("DR-06.2 an Accepted feature does not fail when its Playwright suite did not run", () => {
      const results = junitResults(bunReport, "test-reports/scripts.xml");
      const { problems, reports } = checkAcceptance({
        features: allTicked,
        readme,
        tests: playwrightTests,
        results,
      });
      expect(problems).toEqual([]);
      expect(reports[0]?.criteria.map((criterion) => criterion.passed)).toEqual([true, null]);
    });
  });

  test("DR-06.2 run results only reports an Accepted feature's failed website test, not doc problems", () => {
    const websiteTests = typescriptTests(
      "website/tests/e2e/landing.spec.ts",
      [
        '  test("TB-11.1 resizing saves the width", async () => {});',
        '  test("TB-11.2 width never goes below the content", async () => {});',
      ].join("\n"),
    );
    const results = junitResults(
      [
        '<testcase name="TB-11.1 resizing saves the width" classname="landing.spec.ts" />',
        '<testcase name="TB-11.2 width never goes below the content" classname="landing.spec.ts"><failure message="too narrow" /></testcase>',
      ].join("\n"),
      "website/test-results/website-junit.xml",
    );
    const featuresWithTickedUntested = parseAcceptanceFile(
      "01-example.md",
      acceptanceFile
        .replace("- [ ] TB-11.2", "- [x] TB-11.2")
        .replace("- [ ] TB-12.1", "- [x] TB-12.1"),
    );
    const { problems, runProblems } = checkAcceptance({
      features: featuresWithTickedUntested,
      readme: readmeWith(
        "Accepted 2026-12-01",
        "**Accepted: 1 / 2 features, 3 / 3 criteria ticked.**",
      ),
      tests: websiteTests,
      results,
    });
    expect(runProblems).toEqual(["TB-11 is Accepted but TB-11.2 has no passing test in this run"]);
    expect(problems).toEqual([
      "TB-11 is Accepted but TB-11.2 has no passing test in this run",
      "TB-12.1 is ticked but no test names it",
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
