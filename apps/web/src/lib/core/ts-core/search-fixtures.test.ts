// The shared search fixtures (CR-03.9, packages/core-protocol/fixtures/search/): each query in
// `<case>.search.json` must give exactly its `expected` matches on `<case>.dbts.json`. The Rust
// core's test (crates/dbtablesketch-core/tests/search_fixtures.rs) reads the same files, so both
// cores return the same matches in the same order.
import { readdirSync, readFileSync } from "node:fs";

import type { Diagram, RequestPayload, RequestResult } from "@dbtablesketch/core-protocol";
import { inProcessTransport } from "@dbtablesketch/core-protocol/conformance";
import { describe, expect, test } from "vitest";

import { CoreClient } from "../core-client";
import { createTypescriptCore } from "./index";
import { searchDocument } from "./search";

type SearchCase = RequestPayload<"search"> & { expected: RequestResult<"search">["matches"] };

const fixturesFolder = new URL(
  "../../../../../../packages/core-protocol/fixtures/search/",
  import.meta.url,
);

const caseNames = readdirSync(fixturesFolder)
  .filter((fileName) => fileName.endsWith(".dbts.json"))
  .map((fileName) => fileName.slice(0, -".dbts.json".length))
  .sort();

function documentBytes(caseName: string): Uint8Array {
  return readFileSync(new URL(`${caseName}.dbts.json`, fixturesFolder));
}

function searchCases(caseName: string): SearchCase[] {
  return JSON.parse(readFileSync(new URL(`${caseName}.search.json`, fixturesFolder), "utf8"));
}

describe("shared search fixtures", () => {
  test("CR-03.9 every shared query gives the expected matches in the same order", () => {
    expect(caseNames.length).toBeGreaterThanOrEqual(2);
    for (const caseName of caseNames) {
      const document = JSON.parse(new TextDecoder().decode(documentBytes(caseName))) as Diagram;
      for (const { expected, ...payload } of searchCases(caseName)) {
        expect(
          searchDocument(document, payload.query, payload.limit, payload.match ?? "fuzzy"),
          `${caseName}: ${JSON.stringify(payload)}`,
        ).toEqual(expected);
      }
    }
  });

  test("CR-03.9 the search request answers every shared query after open", async () => {
    for (const caseName of caseNames) {
      const client = new CoreClient(inProcessTransport(createTypescriptCore()));
      await client.request("open", {
        bytes: documentBytes(caseName).slice().buffer as ArrayBuffer,
      });
      for (const { expected, ...payload } of searchCases(caseName)) {
        expect(
          (await client.request("search", payload)).matches,
          `${caseName}: ${JSON.stringify(payload)}`,
        ).toEqual(expected);
      }
    }
  });

  test("CR-03.9 the shared queries use every match rule and find something", () => {
    const allCases = caseNames.flatMap(searchCases);
    expect(new Set(allCases.map((searchCase) => searchCase.match ?? "fuzzy"))).toEqual(
      new Set(["fuzzy", "contains", "qualified"]),
    );
    expect(allCases.filter((searchCase) => searchCase.expected.length > 1).length).toBeGreaterThan(
      10,
    );
  });
});
