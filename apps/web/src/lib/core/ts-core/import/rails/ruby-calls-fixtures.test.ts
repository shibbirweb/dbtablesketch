// The shared Ruby cases (packages/core-protocol/fixtures/rails-calls/): the calls each source
// makes, or how it is refused. The Rust core's test (crates/dbtablesketch-core/tests/rails_calls.rs)
// reads the same file. `WRITE_RAILS_CALLS_FIXTURES=1` rewrites the results from this core.
import { readFileSync, writeFileSync } from "node:fs";

import { describe, expect, test } from "vitest";

import { CoreFailure } from "../../core-failure";
import { readRubyCalls, type RubyCall } from "./ruby-calls";

type RubyFailure = { message: string; line: number; column: number };
type RubyCase = { name: string; source: string; calls?: RubyCall[]; failure?: RubyFailure };

const casesFile = new URL(
  "../../../../../../../../packages/core-protocol/fixtures/rails-calls/cases.json",
  import.meta.url,
);
const isWritingFixtures = process.env.WRITE_RAILS_CALLS_FIXTURES === "1";

function resultOf(source: string): Pick<RubyCase, "calls" | "failure"> {
  try {
    return { calls: readRubyCalls(source) };
  } catch (error) {
    if (!(error instanceof CoreFailure) || error.code !== "parse_error") {
      throw error;
    }
    const { line, column } = error.details as { line: number; column: number };
    return { failure: { message: error.message, line, column } };
  }
}

describe("shared Ruby cases", () => {
  const cases = JSON.parse(readFileSync(casesFile, "utf8")) as RubyCase[];
  if (isWritingFixtures) {
    const written = cases.map(({ name, source }) => ({ name, source, ...resultOf(source) }));
    writeFileSync(casesFile, `${JSON.stringify(written, null, 2)}\n`);
    cases.splice(0, cases.length, ...written);
  }

  test("there are cases", () => {
    expect(cases.length).toBeGreaterThan(40);
  });

  for (const { name, source, calls, failure } of cases) {
    test(failure === undefined ? `reads ${name}` : `IM-10.7 refuses ${name}`, () => {
      expect(resultOf(source)).toEqual(failure === undefined ? { calls } : { failure });
    });
  }
});
