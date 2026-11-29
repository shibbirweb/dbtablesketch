import { describe, expect, test } from "bun:test";
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";

import { schemaFor, validateYaml } from "./schemas";

const root = join(import.meta.dir, "..", "..");

function repositoryFile(path: string): string {
  return readFileSync(join(root, path), "utf8");
}

describe("GitHub config schemas", () => {
  test("DR-01.2 every issue form, discussion form and dependabot.yml passes its schema", () => {
    const files = [
      ".github/dependabot.yml",
      ...readdirSync(join(root, ".github/ISSUE_TEMPLATE")).map(
        (name) => `.github/ISSUE_TEMPLATE/${name}`,
      ),
      ...readdirSync(join(root, ".github/DISCUSSION_TEMPLATE")).map(
        (name) => `.github/DISCUSSION_TEMPLATE/${name}`,
      ),
    ];
    expect(files.length).toBeGreaterThanOrEqual(8);
    for (const file of files) {
      const schema = schemaFor(file);
      expect(schema).not.toBeNull();
      expect(validateYaml(file, repositoryFile(file), schema!)).toEqual([]);
    }
  });

  test("DR-01.2 the pull request template exists", () => {
    expect(existsSync(join(root, ".github/pull_request_template.md"))).toBe(true);
  });

  test("DR-01.2 a broken issue form fails the check", () => {
    const broken =
      "name: Bug\ndescription: x\nbody:\n  - type: not-a-type\n    attributes:\n      label: A\n";
    expect(validateYaml("bug.yml", broken, "github-issue-forms").length).toBeGreaterThan(0);
  });

  test("DR-01.2 a broken dependabot.yml and invalid YAML fail the check", () => {
    expect(
      validateYaml("d.yml", "version: 2\nupdates:\n  - directory: /\n", "dependabot-2.0").length,
    ).toBeGreaterThan(0);
    expect(validateYaml("d.yml", "version: [2\n", "dependabot-2.0")[0]).toContain("not valid YAML");
  });

  test("files outside the checked folders have no schema", () => {
    expect(schemaFor("README.md")).toBeNull();
    expect(schemaFor(".github/workflows/ci.yml")).toBeNull();
  });
});
