import { EditorState } from "@codemirror/state";
import { describe, expect, test } from "vitest";

import { dbml } from "./dbml-language.ts";
import { indentClosingBracket } from "./indent-closing-bracket.ts";

/** The text once a `}` is typed between the two. */
function typeBrace(before: string, after = ""): string {
  const position = before.length;
  const state = EditorState.create({
    doc: before + after,
    selection: { anchor: position },
    extensions: [dbml(), indentClosingBracket],
  });
  return state
    .update({
      changes: { from: position, insert: "}" },
      selection: { anchor: position + 1 },
      userEvent: "input.type",
    })
    .state.doc.toString();
}

describe("a closing bracket typed at the start of a line", () => {
  test("CM-06.3 goes under its block", () => {
    expect(typeBrace("Table a {\n  id int\n  ")).toBe("Table a {\n  id int\n}");
    expect(typeBrace("Table a {\n  indexes {\n    id\n    ", "\n}")).toBe(
      "Table a {\n  indexes {\n    id\n  }\n}",
    );
  });

  test("CM-06.3 keeps the tabs of a line that is as far in already", () => {
    const before = "Table a {\n\tid int\n\n\tindexes {\n\t\tid\n\t";
    const after = "\n}\n";
    expect(typeBrace(before, after)).toBe(`${before}}${after}`);
  });
});
