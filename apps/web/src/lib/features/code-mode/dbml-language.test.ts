// What folds and what is a comment in the code editor (CM-06.3), and the kind of each token
// (CM-06.1), without a browser: CodeMirror's state needs none.
import { toggleComment } from "@codemirror/commands";
import { ensureSyntaxTree, foldable, matchBrackets } from "@codemirror/language";
import { EditorSelection, EditorState } from "@codemirror/state";
import { highlightTree } from "@lezer/highlight";
import { describe, expect, test } from "vitest";

import { tokenClasses } from "./code-editor-theme.ts";
import { dbml } from "./dbml-language.ts";

const everyBlock = `Project shop {
  database_type: 'PostgreSQL'
}
Enum status {
  created [note: 'new']
}
Table orders [headercolor: #3498DB] {
  id bigint [pk, increment] // counted
  total decimal(12, 2) [default: 0]
  indexes {
    (id, total) [unique]
  }
  checks {
    \`total >= 0\`
  }
  Note {
    'Every order'
  }
}
Records orders(id, total) {
  1, 9.5
}
TableGroup sales {
  orders
}
Ref {
  orders.id > orders.id
}
Note reminder {
  'Ask'
}
`;

function stateOf(text: string, anchor = 0, head = anchor): EditorState {
  const state = EditorState.create({
    doc: text,
    selection: EditorSelection.single(anchor, head),
    extensions: [dbml()],
  });
  ensureSyntaxTree(state, text.length, 5_000);
  return state;
}

describe("DBML in the code editor", () => {
  test("CM-06.3 every kind of block folds from its brace to the closing one", () => {
    const state = stateOf(everyBlock);
    const foldedHeaders: string[] = [];
    for (let number = 1; number <= state.doc.lines; number += 1) {
      const line = state.doc.line(number);
      const range = foldable(state, line.from, line.to);
      if (range) {
        expect(state.sliceDoc(range.from - 1, range.from)).toBe("{");
        expect(state.sliceDoc(range.to, range.to + 1)).toBe("}");
        foldedHeaders.push(line.text.trim().split(" ")[0]!);
      }
    }
    expect(foldedHeaders).toEqual([
      "Project",
      "Enum",
      "Table",
      "indexes",
      "checks",
      "Note",
      "Records",
      "TableGroup",
      "Ref",
      "Note",
    ]);
  });

  test("CM-14.3 comment lines below each other fold at the first of them", () => {
    const text = [
      "// The syntax",
      "// Table a {",
      "// }",
      "",
      "// alone",
      "Table a { // counted",
      "  // one",
      "  // two",
      "  id int // the key",
      "}",
      "/*",
      "// in a block",
      "// comment",
      "*/",
    ].join("\n");
    const state = stateOf(text);
    const folded = Array.from({ length: state.doc.lines }, (_, index) => {
      const line = state.doc.line(index + 1);
      const range = foldable(state, line.from, line.to);
      return range && [line.number, state.sliceDoc(range.from, range.to)];
    }).filter((fold) => fold !== null);
    expect(folded).toEqual([
      [1, "\n// Table a {\n// }"],
      [6, " // counted\n  // one\n  // two\n  id int // the key\n"],
      [7, "\n  // two"],
    ]);
  });

  test("CM-06.3 a bracket matches its other one, and none inside a string", () => {
    const text = "Table a {\n  note text [note: 'a } in it']\n}\n";
    const state = stateOf(text);
    const opening = text.indexOf("{");
    expect(matchBrackets(state, opening, 1)).toMatchObject({
      matched: true,
      end: { from: text.lastIndexOf("}") },
    });
  });

  test("CM-06.3 toggling a comment puts // before the selected lines and takes it away", () => {
    const text = "Table a {\n  id int\n  name text\n}\n";
    let state = stateOf(text, text.indexOf("id"), text.indexOf("name") + 2);
    const toggle = () =>
      toggleComment({ state, dispatch: (transaction) => (state = transaction.state) });
    expect(toggle()).toBe(true);
    expect(state.doc.toString()).toBe("Table a {\n  // id int\n  // name text\n}\n");
    toggle();
    expect(state.doc.toString()).toBe(text);
  });

  test("CM-06.1 keywords, names, types, strings, numbers, settings and comments have a class each", () => {
    const state = stateOf(everyBlock);
    const classes = new Map<string, string>();
    highlightTree(ensureSyntaxTree(state, everyBlock.length)!, tokenClasses, (from, to, name) => {
      classes.set(everyBlock.slice(from, to), name);
    });
    expect(classes.get("Table")).toBe("code-keyword");
    expect(classes.get("indexes")).toBe("code-keyword");
    expect(classes.get("total")).toBe("code-name");
    expect(classes.get("bigint")).toBe("code-type");
    expect(classes.get("'Every order'")).toBe("code-string");
    expect(classes.get("9.5")).toBe("code-number");
    expect(classes.get("#3498DB")).toBe("code-number");
    expect(classes.get("increment")).toBe("code-setting");
    expect(classes.get("// counted")).toBe("code-comment");
  });
});
