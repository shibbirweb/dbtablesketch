// The shared issue fixtures (CR-03.4, packages/core-protocol/fixtures/issues/): each
// `<case>.dbts.json` must give exactly the issues in `<case>.issues.json`. The Rust core's test
// (crates/dbtablesketch-core/tests/validation_issue_fixtures.rs) reads the same files, so both
// cores report the same codes, messages and object ids.
import { readdirSync, readFileSync } from "node:fs";

import type { Diagram, IssueList } from "@dbtablesketch/core-protocol";
import { inProcessTransport } from "@dbtablesketch/core-protocol/conformance";
import { describe, expect, test } from "vitest";

import { CoreClient } from "../../core-client";
import { createTypescriptCore } from "../index";
import { validateDocument, validationRules } from "./index";

const fixturesFolder = new URL(
  "../../../../../../../packages/core-protocol/fixtures/issues/",
  import.meta.url,
);

const caseNames = readdirSync(fixturesFolder)
  .filter((fileName) => fileName.endsWith(".dbts.json"))
  .map((fileName) => fileName.slice(0, -".dbts.json".length))
  .sort();

function documentBytes(caseName: string): Uint8Array {
  return readFileSync(new URL(`${caseName}.dbts.json`, fixturesFolder));
}

function expectedIssues(caseName: string): IssueList {
  return JSON.parse(readFileSync(new URL(`${caseName}.issues.json`, fixturesFolder), "utf8"));
}

describe("shared issue fixtures", () => {
  test("CR-03.4 every issue fixture gives the expected codes, messages and object ids", () => {
    expect(caseNames.length).toBeGreaterThanOrEqual(8);
    for (const caseName of caseNames) {
      const document = JSON.parse(new TextDecoder().decode(documentBytes(caseName))) as Diagram;
      expect(validateDocument(document), caseName).toEqual(expectedIssues(caseName));
    }
  });

  test("CR-03.4 opening each issue fixture pushes its issues and validate answers them", async () => {
    for (const caseName of caseNames) {
      const client = new CoreClient(inProcessTransport(createTypescriptCore()));
      const pushedIssues: IssueList[] = [];
      client.on("issues", (issues) => {
        pushedIssues.push(issues);
      });
      const bytes = documentBytes(caseName);
      await client.request("open", { bytes: bytes.slice().buffer as ArrayBuffer });
      expect(pushedIssues.at(-1), caseName).toEqual(expectedIssues(caseName));
      expect(await client.request("validate", {}), caseName).toEqual(expectedIssues(caseName));
    }
  });

  test("CR-03.4 the issue fixtures cover every rule and a clean document", () => {
    const issueLists = caseNames.map(expectedIssues);
    const seenCodes = new Set(
      issueLists
        .flatMap((issues) => [...issues.errors, ...issues.warnings])
        .map((issue) => issue.code),
    );
    expect(issueLists.some((issues) => issues.errors.length + issues.warnings.length === 0)).toBe(
      true,
    );
    expect(validationRules.map((rule) => rule.code).filter((code) => !seenCodes.has(code))).toEqual(
      [],
    );
  });
});
