// The acceptance check (docs/plans/acceptance/README.md, DR-06). Reads the acceptance files,
// the tests that name criteria (`test("TB-11.1 ...")` in TypeScript, `// AC: TB-11.1` above a
// Rust test) and, with `--reports`, the JUnit reports of a test run, then reports per feature
// which criteria have (passing) tests and fails when the rules are broken.
//
//     bun scripts/acceptance.ts                  # names, ticks and the README status
//     bun scripts/acceptance.ts --reports <dir>  # plus "passed in this run" from JUnit XML
//     bun scripts/acceptance.ts --all            # list every feature, not only started ones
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

export type NamedTest = { id: string; name: string; file: string };

/**
 * TypeScript tests whose title starts with a criterion ID: `test("TB-11.1 ...")`, also
 * conditional ones (`test.if(isLive)("TB-11.1 ...")`, with a condition without parentheses).
 */
export function typescriptTests(file: string, source: string): NamedTest[] {
  const tests: NamedTest[] = [];
  for (const match of source.matchAll(
    /^\s*(?:test|it)(?:\.\w+)?(?:\([^()"'`]*\))?\(\s*(["'`])([A-Z]{2}-\d{2}\.\d+)\b(.*?)\1/gm,
  )) {
    const [, , id = "", rest = ""] = match;
    tests.push({ id, name: `${id}${rest}`, file });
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
      tests.push(...pending.map((id) => ({ id, name, file })));
      pending = [];
    }
  }
  return tests;
}

// JUnit reports

export type TestResult = { name: string; passed: boolean };

function decodeXml(text: string): string {
  return text
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&amp;/g, "&");
}

/** Test case results from a JUnit XML report: passed unless it has a failure, error or skip. */
export function junitResults(xml: string): TestResult[] {
  const results: TestResult[] = [];
  for (const match of xml.matchAll(/<testcase\b([^>]*?)(\/>|>([\s\S]*?)<\/testcase>)/g)) {
    const [, attributes = "", , body = ""] = match;
    const name = /\bname="([^"]*)"/.exec(attributes)?.[1];
    if (name !== undefined) {
      results.push({ name: decodeXml(name), passed: !/<(failure|error|skipped)\b/.test(body) });
    }
  }
  return results;
}

/**
 * Whether a named test passed in the reports. Bun reports the test title, Vitest prefixes it
 * with its describe blocks (`suite > title`), and Rust reports `module::function`.
 */
export function testPassed(test: NamedTest, results: TestResult[]): boolean {
  return results.some(
    (result) =>
      result.passed &&
      (result.name === test.name ||
        result.name.endsWith(` > ${test.name}`) ||
        result.name.endsWith(`::${test.name}`)),
  );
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

export type CheckResult = { problems: string[]; reports: FeatureReport[] };

export function checkAcceptance(input: CheckInput): CheckResult {
  const problems: string[] = [];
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
      const passed =
        input.results === null ? null : named.some((test) => testPassed(test, input.results ?? []));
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
          problems.push(
            `${feature.id} is Accepted but ${criterion.id} has no passing test in this run`,
          );
        }
      }
    }
    return { id: feature.id, status, criteria };
  });

  problems.push(...readmeProblems(input.features, input.readme));
  return { problems, reports };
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
  for (const folder of ["scripts", "apps", "packages", "website"]) {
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
        junitResults(readFileSync(path, "utf8")),
      )
    : null;
  if (reportsFolder && (results ?? []).length === 0) {
    console.error(`No test results found in ${reportsFolder}`);
    return 1;
  }
  const { problems, reports } = checkAcceptance({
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
  if (problems.length > 0) {
    console.error(`\nAcceptance problems:\n${problems.join("\n")}`);
    return 1;
  }
  return 0;
}

if (import.meta.main) {
  process.exit(main(process.argv.slice(2)));
}
