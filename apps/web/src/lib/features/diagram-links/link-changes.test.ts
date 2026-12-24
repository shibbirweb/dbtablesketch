import { describe, expect, test } from "vitest";

import { CoreRequestError } from "#lib/core";

import { changesProblem, readLinkChanges } from "./link-changes.ts";

const messageOf = (text: string) => {
  const changes = readLinkChanges(text);
  return changes.ok ? null : changes.message;
};

describe("reading the text of a link with changes", () => {
  test("PG-04.3 its operations are taken as they are", () => {
    const operations = [{ op: "table.add", table: { id: "users", name: "users" } }];
    expect(readLinkChanges(JSON.stringify({ ops: operations }))).toEqual({ ok: true, operations });
  });

  test("PG-04.3 a text that is not JSON says so", () => {
    expect(messageOf('{ "ops": [')).toMatch(/^The changes in this link are not valid JSON: ./);
  });

  test("PG-04.3 anything but one list of at least one change is refused in words", () => {
    for (const text of [
      "null",
      "5",
      "[]",
      "{}",
      '{"ops":{}}',
      '{"ops":[]}',
      '{"ops":[{"op":"a"}],"label":"x"}',
    ]) {
      expect(messageOf(text), text).toContain('{ "ops": [...] }');
    }
  });

  test("PG-04.3 a change without a name is told by its place", () => {
    for (const change of ["null", "[]", "{}", '{"op":5}', '"table.add"']) {
      expect(messageOf(`{"ops":[{"op":"table.add"},${change}]}`), change).toBe(
        'Change 2 could not be made: it has no name in "op"',
      );
    }
  });

  test("PG-04.3 a text nested deeper than the core reads is refused, not left waiting", () => {
    const nested = `${"[".repeat(200)}${"]".repeat(200)}`;
    expect(messageOf(`{"ops":[{"op":"table.add","table":${nested}}]}`)).toBe(
      "The changes in this link are nested too deep.",
    );
  });

  test("PG-04.6 a text over the import limit is refused with its message", () => {
    expect(messageOf("x".repeat(10 * 1024 * 1024 + 1))).toBe(
      "The input is over the 10 MB import limit",
    );
  });

  test("PG-04.3 only a failure with the place of a change names one", () => {
    const failure = (details: Record<string, unknown>) =>
      new CoreRequestError("not_found", "Table a does not exist", "patch.apply", details);
    expect(changesProblem(failure({ op_index: 0 }))).toBe(
      "Change 1 could not be made: Table a does not exist",
    );
    expect(changesProblem(failure({}))).toBeNull();
    expect(changesProblem(new Error("x"))).toBeNull();
  });
});
