// The acceptance check (docs/plans/acceptance/README.md, DR-06). Reads the acceptance files,
// the tests that name criteria (`test("TB-11.1 ...")` in TypeScript, `// AC: TB-11.1` above a
// Rust test) and, with `--reports`, the JUnit reports of a test run, then reports per feature
// which criteria have (passing) tests and fails when the rules are broken.
//
//     bun scripts/acceptance.ts                  # names, ticks and the README status
//     bun scripts/acceptance.ts --reports <dir>  # plus "passed in this run" from JUnit XML
//     bun scripts/acceptance.ts --all            # list every feature, not only started ones
//     bun scripts/acceptance.ts --reports <dir> --run-results-only
//         # fail only when an Accepted feature's criterion has no passing test in this run, not on
//         # doc problems (website.yml, D4: ci.yml's acceptance job checks the docs)
import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import { join, relative } from "node:path";

// Acceptance files

export type Criterion = { id: string; ticked: boolean };
export type Feature = {
  id: string;
  name: string;
  phase: string;
  file: string;
  criteria: Criterion[];
};

const criterionId = /[A-Z]{2}-\d{2}\.\d+/;

/** Features and their criteria in one acceptance file. */
export function parseAcceptanceFile(file: string, markdown: string): Feature[] {
  const features: Feature[] = [];
  let current: Feature | null = null;
  for (const line of markdown.split("\n")) {
    const heading = /^## ([A-Z]{2}-\d{2}) (.+)$/.exec(line);
    if (heading?.[1] && heading[2]) {
      current = { id: heading[1], name: heading[2].trim(), phase: "", file, criteria: [] };
      features.push(current);
      continue;
    }
    if (/^## /.test(line)) {
      current = null;
      continue;
    }
    if (!current) {
      continue;
    }
    const phase = /^Phase (\w+)\b/.exec(line)?.[1];
    if (phase && !current.phase) {
      current.phase = `Phase ${phase}`;
      continue;
    }
    const criterion = /^- \[([ x])\] ([A-Z]{2}-\d{2}\.\d+) /.exec(line);
    if (criterion?.[2]) {
      current.criteria.push({ id: criterion[2], ticked: criterion[1] === "x" });
    }
  }
  return features;
}

// README status

export type StatusRow = {
  id: string;
  name: string;
  phase: string;
  criteria: number;
  status: string;
};
export type ReadmeStatus = {
  line: { accepted: number; features: number; ticked: number; criteria: number } | null;
  rows: StatusRow[];
};

export function parseReadmeStatus(markdown: string): ReadmeStatus {
  const line = /\*\*Accepted: (\d+) \/ (\d+) features, (\d+) \/ (\d+) criteria ticked\.\*\*/.exec(
    markdown,
  );
  const rows: StatusRow[] = [];
  for (const match of markdown.matchAll(
    /^\| \[([A-Z]{2}-\d{2})\]\([^)]*\) \| ([^|]+) \| ([^|]+) \| (\d+) \| ([^|]+) \|$/gm,
  )) {
    const [, id = "", name = "", phase = "", criteria = "0", status = ""] = match;
    rows.push({
      id,
      name: name.trim(),
      phase: phase.trim(),
      criteria: Number(criteria),
      status: status.trim(),
    });
  }
  return {
    line: line
      ? {
          accepted: Number(line[1]),
          features: Number(line[2]),
          ticked: Number(line[3]),
          criteria: Number(line[4]),
        }
      : null,
    rows,
  };
}

const statusValues = ["Not started", "In progress", "Accepted", "Dropped"];

// Tests that name criteria

/**
 * The runner a test belongs to. A criterion's test counts as not run when its suite has no
 * results in the reports (a no-op job on a docs-only change, D3 of the acceptance-test-results
 * plan), and as failed only when its suite ran and the test did not pass. The app's end-to-end
 * tests, its performance tests and its tests against the real server are all Playwright but run
 * in different jobs on different changes, so they are separate suites; so are the website's
 * end-to-end tests and the smoke spec against the Docker image, which run in their own workflows.
 * The Bun tests in the crates, of the built WebAssembly modules and the native core, run in the
 * jobs that build them.
 */
export type TestSuite =
  | "bun"
  | "crates"
  | "vitest"
  | "playwright"
  | "performance"
  | "server"
  | "docker"
  | "website"
  | "rust";

export type NamedTest = { id: string; name: string; file: string; suite: TestSuite };

/**
 * The suite of a test file, from its path: Rust files are Rust; `.spec.ts` files are Playwright
 * (the website's, the app's performance tests, the app's tests against the real server, the
 * smoke spec against the Docker image or the app's end-to-end tests); other TypeScript
 * tests under `scripts/`, `website/` and `crates/` run with Bun, and those in the apps and
 * packages with Vitest.
 */
export function testFileSuite(file: string): TestSuite {
  if (file.endsWith(".rs")) {
    return "rust";
  }
  if (/\.spec\.[cm]?[jt]sx?$/.test(file)) {
    if (file.startsWith("website/")) {
      return "website";
    }
    if (file.includes("/tests/performance/")) {
      return "performance";
    }
    if (file.includes("/tests/docker/")) {
      return "docker";
    }
    return file.includes("/tests/server/") ? "server" : "playwright";
  }
  if (file.startsWith("crates/")) {
    return "crates";
  }
  if (file.startsWith("scripts/") || file.startsWith("website/")) {
    return "bun";
  }
  return "vitest";
}

/**
 * TypeScript tests whose title starts with a criterion ID: `test("TB-11.1 ...")`, also
 * conditional ones (`test.if(isLive)("TB-11.1 ...")`, with a condition without parentheses).
 * A title that starts with several IDs (`test("TB-02.1 TB-12.1 ...")`) names each of them.
 */
export function typescriptTests(file: string, source: string): NamedTest[] {
  const tests: NamedTest[] = [];
  for (const match of source.matchAll(
    /^\s*(?:test|it)(?:\.\w+)?(?:\([^()"'`]*\))?\(\s*(["'`])((?:[A-Z]{2}-\d{2}\.\d+ +)*[A-Z]{2}-\d{2}\.\d+)\b(.*?)\1/gm,
  )) {
    const [, , leadingIds = "", rest = ""] = match;
    for (const id of leadingIds.split(/ +/)) {
      tests.push({ id, name: `${leadingIds}${rest}`, file, suite: testFileSuite(file) });
    }
  }
  return tests;
}

/** Rust tests with `// AC: ID[, ID]` above them; the name is the test function's name. */
export function rustTests(file: string, source: string): NamedTest[] {
  const tests: NamedTest[] = [];
  let pending: string[] = [];
  for (const line of source.split("\n")) {
    const ids = /^\s*\/\/ AC: (.+)$/.exec(line)?.[1];
    if (ids) {
      pending.push(...ids.split(/[,\s]+/).filter((id) => criterionId.test(id)));
      continue;
    }
    const name = /^\s*(?:pub\s+)?(?:async\s+)?fn\s+(\w+)/.exec(line)?.[1];
    if (name && pending.length > 0) {
      tests.push(...pending.map((id) => ({ id, name, file, suite: testFileSuite(file) })));
      pending = [];
    }
  }
  return tests;
}

// JUnit reports

/** A test case of a report; `suite` is missing when the report's format is not recognized. */
export type TestResult = { name: string; passed: boolean; suite?: TestSuite };

function decodeXml(text: string): string {
  return text
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&amp;/g, "&");
}

/**
 * The suite of a test case, from the report's file name or format: `rust-junit.xml` is the
 * cargo-nextest report (.config/nextest.toml), whose bare integration test names have no `::`;
 * `crates-wasm-junit.xml` and `crates-harness-junit.xml` are Bun's reports of the tests in the crates
 * (ci.yml); `website-junit.xml` is the website's Playwright report (website/playwright.config.ts) and
 * `docker-smoke-junit.xml` the smoke spec's against the Docker image
 * (apps/web/playwright.docker.config.ts), whose class names are spec files like the app's; Bun alone writes a `file` attribute on
 * each test case; Playwright's class name is the spec file (`canvas-speed.spec.ts`), from the
 * performance suite when the report is `performance-junit.xml` (playwright.performance.config.ts)
 * and from the server suite when it is `server-e2e-junit.xml` (playwright.server.config.ts);
 * Vitest's class name is the test file (`src/file-format.test.ts`); a name with `::` and none
 * of these is a Rust test path.
 */
function resultSuite(attributes: string, name: string, reportFile: string): TestSuite | undefined {
  const className = decodeXml(/\bclassname="([^"]*)"/.exec(attributes)?.[1] ?? "");
  if (/(^|\/)rust-junit\.xml$/.test(reportFile)) {
    return "rust";
  }
  if (/(^|\/)crates-\w+-junit\.xml$/.test(reportFile)) {
    return "crates";
  }
  if (/(^|\/)website-junit\.xml$/.test(reportFile)) {
    return "website";
  }
  if (/(^|\/)docker-smoke-junit\.xml$/.test(reportFile)) {
    return "docker";
  }
  if (/\bfile="/.test(attributes)) {
    return "bun";
  }
  if (/\.spec\.[cm]?[jt]sx?$/.test(className)) {
    if (/(^|\/)performance-junit\.xml$/.test(reportFile)) {
      return "performance";
    }
    return /(^|\/)server-e2e-junit\.xml$/.test(reportFile) ? "server" : "playwright";
  }
  if (/\.test\.[cm]?[jt]sx?$/.test(className)) {
    return "vitest";
  }
  if (name.includes("::")) {
    return "rust";
  }
  return undefined;
}

/**
 * Test case results from a JUnit XML report: passed unless it has a failure, error or skip.
 * `reportFile` is the report's path, which tells the performance and server suites from the
 * end-to-end one.
 */
export function junitResults(xml: string, reportFile = ""): TestResult[] {
  const results: TestResult[] = [];
  for (const match of xml.matchAll(/<testcase\b([^>]*?)(\/>|>([\s\S]*?)<\/testcase>)/g)) {
    const [, attributes = "", , body = ""] = match;
    const encodedName = /\bname="([^"]*)"/.exec(attributes)?.[1];
    if (encodedName === undefined) {
      continue;
    }
    const name = decodeXml(encodedName);
    const passed = !/<(failure|error|skipped)\b/.test(body);
    const suite = resultSuite(attributes, name, reportFile);
    results.push(suite ? { name, passed, suite } : { name, passed });
  }
  return results;
}

/**
 * `${side}` in a title that is a template, or `$command` in one of `test.each`, whose text only the
 * run knows.
 */
const titleInterpolation = /\$\{[^}]*\}|\$[a-zA-Z_][\w.]*/;

/**
 * Whether a reported name is the test's title, alone or after its describe blocks. In a title that
 * is a template (`CV-08.1 ... (${side})`) each interpolation stands for any text.
 */
function isTitleOf(testName: string, reportedName: string): boolean {
  if (!titleInterpolation.test(testName)) {
    return (
      reportedName === testName ||
      [" > ", " › ", "::"].some((separator) => reportedName.endsWith(`${separator}${testName}`))
    );
  }
  const title = testName
    .split(new RegExp(titleInterpolation, "g"))
    .map((text) => text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"))
    .join(".*");
  return new RegExp(`^(?:.* [>›] )?${title}$`, "s").test(reportedName);
}

/**
 * Whether a named test passed in the reports. Bun reports the test title, Vitest prefixes it
 * with its describe blocks (`suite > title`), Playwright with its describe blocks
 * (`suite › title`), and Rust reports `module::function`. A result of a known suite only
 * matches a test of the same suite.
 */
export function testPassed(test: NamedTest, results: TestResult[]): boolean {
  return results.some(
    (result) =>
      result.passed &&
      (result.suite === undefined || result.suite === test.suite) &&
      isTitleOf(test.name, result.name),
  );
}

/** The suites with at least one result in the reports, that is the suites that ran. */
export function suitesThatRan(results: TestResult[]): Set<TestSuite> {
  return new Set(results.flatMap((result) => (result.suite ? [result.suite] : [])));
}

/**
 * Whether a criterion passed in this run: `true` when one of its tests passed, `null` when it
 * has tests but none of their suites ran (D3), else `false` (a test ran and did not pass, or no
 * test names the criterion). A result of an unknown format counts as every suite having run,
 * so a report this check cannot place never hides a failure.
 */
export function criterionPassed(named: NamedTest[], results: TestResult[]): boolean | null {
  if (named.some((test) => testPassed(test, results))) {
    return true;
  }
  const ranSuites = suitesThatRan(results);
  const hasUnknownResults = results.some((result) => result.suite === undefined);
  const hasTestThatRan = named.some((test) => hasUnknownResults || ranSuites.has(test.suite));
  if (named.length > 0 && !hasTestThatRan) {
    return null;
  }
  return false;
}

// The check

export type CheckInput = {
  features: Feature[];
  readme: ReadmeStatus;
  tests: NamedTest[];
  results: TestResult[] | null;
};

export type FeatureReport = {
  id: string;
  status: string;
  criteria: { id: string; ticked: boolean; tests: number; passed: boolean | null }[];
};

/**
 * `problems` holds every broken rule; `runProblems` only the ones about this run's results (an
 * Accepted feature's criterion without a passing test), which are also in `problems`.
 */
export type CheckResult = { problems: string[]; runProblems: string[]; reports: FeatureReport[] };

export function checkAcceptance(input: CheckInput): CheckResult {
  const problems: string[] = [];
  const runProblems: string[] = [];
  const statuses = new Map(input.readme.rows.map((row) => [row.id, row.status]));
  const knownCriteria = new Set(
    input.features.flatMap((feature) => feature.criteria.map((criterion) => criterion.id)),
  );

  for (const test of input.tests) {
    if (!knownCriteria.has(test.id)) {
      problems.push(`${test.file}: test "${test.name}" names ${test.id}, which is not a criterion`);
    }
  }

  const reports: FeatureReport[] = input.features.map((feature) => {
    const status = statuses.get(feature.id) ?? "";
    const criteria = feature.criteria.map((criterion) => {
      const named = input.tests.filter((test) => test.id === criterion.id);
      const passed = input.results === null ? null : criterionPassed(named, input.results);
      return { id: criterion.id, ticked: criterion.ticked, tests: named.length, passed };
    });
    for (const criterion of criteria) {
      if (criterion.ticked && criterion.tests === 0) {
        problems.push(`${criterion.id} is ticked but no test names it`);
      }
    }
    if (status.startsWith("Accepted")) {
      for (const criterion of criteria) {
        if (!criterion.ticked) {
          problems.push(`${feature.id} is Accepted but ${criterion.id} is not ticked`);
        } else if (criterion.passed === false) {
          const runProblem = `${feature.id} is Accepted but ${criterion.id} has no passing test in this run`;
          problems.push(runProblem);
          runProblems.push(runProblem);
        }
      }
    }
    return { id: feature.id, status, criteria };
  });

  problems.push(...readmeProblems(input.features, input.readme));
  return { problems, runProblems, reports };
}

/** The number of results per suite, for the log: `412 bun, 980 vitest, 1,350 playwright`. */
export function resultsPerSuite(results: TestResult[]): string {
  const counts = new Map<string, number>();
  for (const result of results) {
    const suite = result.suite ?? "unknown format";
    counts.set(suite, (counts.get(suite) ?? 0) + 1);
  }
  return [...counts]
    .map(([suite, count]) => `${count.toLocaleString("en-US")} ${suite}`)
    .join(", ");
}

/** Where the README status line and table disagree with the acceptance files. */
export function readmeProblems(features: Feature[], readme: ReadmeStatus): string[] {
  const problems: string[] = [];
  const rows = new Map(readme.rows.map((row) => [row.id, row]));
  for (const feature of features) {
    const row = rows.get(feature.id);
    if (!row) {
      problems.push(`README table: ${feature.id} is missing`);
      continue;
    }
    if (row.name !== feature.name) {
      problems.push(
        `README table: ${feature.id} is named "${row.name}", the file says "${feature.name}"`,
      );
    }
    if (row.phase !== feature.phase) {
      problems.push(
        `README table: ${feature.id} is in ${row.phase}, the file says ${feature.phase}`,
      );
    }
    if (row.criteria !== feature.criteria.length) {
      problems.push(
        `README table: ${feature.id} has ${row.criteria} criteria, the file has ${feature.criteria.length}`,
      );
    }
    if (!statusValues.some((value) => row.status.startsWith(value))) {
      problems.push(`README table: ${feature.id} has an unknown status "${row.status}"`);
    }
  }
  const featureIds = new Set(features.map((feature) => feature.id));
  for (const row of readme.rows) {
    if (!featureIds.has(row.id)) {
      problems.push(`README table: ${row.id} has no section in the acceptance files`);
    }
  }
  const expected = {
    accepted: readme.rows.filter((row) => row.status.startsWith("Accepted")).length,
    features: features.length,
    ticked: features.reduce(
      (sum, feature) => sum + feature.criteria.filter((criterion) => criterion.ticked).length,
      0,
    ),
    criteria: features.reduce((sum, feature) => sum + feature.criteria.length, 0),
  };
  const line = readme.line;
  if (!line) {
    problems.push("README status line is missing");
  } else if (
    line.accepted !== expected.accepted ||
    line.features !== expected.features ||
    line.ticked !== expected.ticked ||
    line.criteria !== expected.criteria
  ) {
    problems.push(
      `README status line says ${line.accepted} / ${line.features} features, ${line.ticked} / ${line.criteria} criteria; ` +
        `the files say ${expected.accepted} / ${expected.features} features, ${expected.ticked} / ${expected.criteria} criteria`,
    );
  }
  return problems;
}

// Command line

const root = join(import.meta.dir, "..");
const skippedFolders = new Set([
  "node_modules",
  "target",
  ".git",
  ".svelte-kit",
  "build",
  "dist",
  "coverage",
]);

function filesUnder(folder: string, keep: (path: string) => boolean): string[] {
  if (!existsSync(folder)) {
    return [];
  }
  const found: string[] = [];
  for (const entry of readdirSync(folder)) {
    if (skippedFolders.has(entry)) {
      continue;
    }
    const path = join(folder, entry);
    if (statSync(path).isDirectory()) {
      found.push(...filesUnder(path, keep));
    } else if (keep(path)) {
      found.push(path);
    }
  }
  return found;
}

function collectTests(): NamedTest[] {
  const tests: NamedTest[] = [];
  const isTypescriptTest = (path: string) => /\.(test|spec)\.(ts|js|mts)$/.test(path);
  for (const folder of ["scripts", "apps", "packages", "website", "crates"]) {
    for (const path of filesUnder(join(root, folder), isTypescriptTest)) {
      tests.push(...typescriptTests(relative(root, path), readFileSync(path, "utf8")));
    }
  }
  for (const path of filesUnder(join(root, "crates"), (file) => file.endsWith(".rs"))) {
    tests.push(...rustTests(relative(root, path), readFileSync(path, "utf8")));
  }
  return tests;
}

function main(args: string[]): number {
  const folder = join(root, "docs", "plans", "acceptance");
  const features = readdirSync(folder)
    .filter((name) => /^\d\d-.*\.md$/.test(name))
    .sort()
    .flatMap((name) => parseAcceptanceFile(name, readFileSync(join(folder, name), "utf8")));
  const readme = parseReadmeStatus(readFileSync(join(folder, "README.md"), "utf8"));
  const reportsIndex = args.indexOf("--reports");
  const reportsFolder = reportsIndex >= 0 ? args[reportsIndex + 1] : undefined;
  const results = reportsFolder
    ? filesUnder(reportsFolder, (path) => path.endsWith(".xml")).flatMap((path) =>
        junitResults(readFileSync(path, "utf8"), path),
      )
    : null;
  if (reportsFolder && (results ?? []).length === 0) {
    console.error(`No test results found in ${reportsFolder}`);
    return 1;
  }
  if (results) {
    console.log(`Results read: ${resultsPerSuite(results)}`);
  }
  const { problems, runProblems, reports } = checkAcceptance({
    features,
    readme,
    tests: collectTests(),
    results,
  });
  const showAll = args.includes("--all");
  for (const report of reports) {
    const withTests = report.criteria.filter((criterion) => criterion.tests > 0);
    if (!showAll && withTests.length === 0 && !report.status.startsWith("In progress")) {
      continue;
    }
    const passed = report.criteria.filter((criterion) => criterion.passed === true).length;
    const runPart = results === null ? "" : `, ${passed} passed in this run`;
    console.log(
      `${report.id} (${report.status || "no status"}): ${withTests.length} / ${report.criteria.length} criteria have tests${runPart}`,
    );
  }
  const total = reports.reduce((sum, report) => sum + report.criteria.length, 0);
  const tested = reports.reduce(
    (sum, report) => sum + report.criteria.filter((criterion) => criterion.tests > 0).length,
    0,
  );
  console.log(`${tested} / ${total} criteria have tests across ${reports.length} features.`);
  const reportedProblems = args.includes("--run-results-only") ? runProblems : problems;
  if (reportedProblems.length > 0) {
    console.error(`\nAcceptance problems:\n${reportedProblems.join("\n")}`);
    return 1;
  }
  return 0;
}

if (import.meta.main) {
  process.exit(main(process.argv.slice(2)));
}
