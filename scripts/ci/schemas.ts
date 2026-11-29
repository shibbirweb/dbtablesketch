// Validates the GitHub config files against their SchemaStore schemas (vendored in
// scripts/ci/schemas/, Apache-2.0): issue forms, the issue template chooser, discussion
// forms and dependabot.yml. Also checks the pull request template exists (DR-01.2).
//
//     bun scripts/ci/schemas.ts
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";

import Ajv, { type ValidateFunction } from "ajv";
import addFormats from "ajv-formats";

const schemaFolder = join(import.meta.dir, "schemas");

export type SchemaName =
  "github-issue-forms" | "github-issue-config" | "github-discussion" | "dependabot-2.0";

/** The schema a repository path is checked against, or null when none applies. */
export function schemaFor(path: string): SchemaName | null {
  if (path === ".github/dependabot.yml") {
    return "dependabot-2.0";
  }
  if (path === ".github/ISSUE_TEMPLATE/config.yml") {
    return "github-issue-config";
  }
  if (/^\.github\/ISSUE_TEMPLATE\/[^/]+\.ya?ml$/.test(path)) {
    return "github-issue-forms";
  }
  if (/^\.github\/DISCUSSION_TEMPLATE\/[^/]+\.ya?ml$/.test(path)) {
    return "github-discussion";
  }
  return null;
}

const validators = new Map<SchemaName, ValidateFunction>();

function validatorFor(name: SchemaName): ValidateFunction {
  const cached = validators.get(name);
  if (cached) {
    return cached;
  }
  const ajv = new Ajv({ allErrors: true, strict: false });
  addFormats(ajv);
  const schema = JSON.parse(readFileSync(join(schemaFolder, `${name}.json`), "utf8")) as object;
  const validate = ajv.compile(schema);
  validators.set(name, validate);
  return validate;
}

/** Problems found in one YAML file checked against the named schema. */
export function validateYaml(path: string, yamlText: string, schema: SchemaName): string[] {
  let data: unknown;
  try {
    data = Bun.YAML.parse(yamlText);
  } catch (error) {
    return [`${path}: not valid YAML (${(error as Error).message})`];
  }
  const validate = validatorFor(schema);
  if (validate(data)) {
    return [];
  }
  return (validate.errors ?? []).map(
    (error) => `${path}: ${error.instancePath || "/"} ${error.message ?? "is invalid"}`,
  );
}

function githubConfigFiles(): string[] {
  const files = [".github/dependabot.yml"];
  for (const folder of [".github/ISSUE_TEMPLATE", ".github/DISCUSSION_TEMPLATE"]) {
    if (existsSync(folder)) {
      files.push(...readdirSync(folder).map((name) => `${folder}/${name}`));
    }
  }
  return files.filter((file) => schemaFor(file) !== null);
}

if (import.meta.main) {
  const problems: string[] = [];
  const files = githubConfigFiles();
  for (const file of files) {
    const schema = schemaFor(file);
    if (schema) {
      problems.push(...validateYaml(file, readFileSync(file, "utf8"), schema));
    }
  }
  if (!existsSync(".github/pull_request_template.md")) {
    problems.push(".github/pull_request_template.md: missing");
  }
  if (problems.length > 0) {
    console.error(`Schema problems:\n${problems.join("\n")}`);
    process.exit(1);
  }
  console.log(`${files.length} GitHub config files match their schemas.`);
}
