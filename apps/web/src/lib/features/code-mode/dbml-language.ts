// DBML for CodeMirror (CM-06.1, CM-06.3): the grammar with what folds, how lines are indented and
// what a comment looks like. Part of the code editor's own chunk (CM-01.4).
import {
  LRLanguage,
  LanguageSupport,
  delimitedIndent,
  foldInside,
  foldNodeProp,
  foldService,
  indentNodeProp,
  syntaxTree,
} from "@codemirror/language";
import type { EditorState } from "@codemirror/state";

import { parser } from "./grammar/dbml-parser.ts";

const blockBodies = [
  "ProjectBody",
  "TableBody",
  "EnumBody",
  "TableGroupBody",
  "RelationshipBody",
  "NoteBody",
  "IndexesBody",
  "ChecksBody",
  "RecordsBody",
  "LaterBody",
].join(" ");

const dbmlLanguage = LRLanguage.define({
  name: "dbml",
  parser: parser.configure({
    props: [
      foldNodeProp.add({ [blockBodies]: foldInside }),
      indentNodeProp.add({
        [blockBodies]: delimitedIndent({ closing: "}", align: false }),
        Settings: delimitedIndent({ closing: "]", align: false }),
        "IndexParts RecordColumns EndpointColumns": delimitedIndent({ closing: ")", align: false }),
      }),
    ],
  }),
  languageData: {
    commentTokens: { line: "//", block: { open: "/*", close: "*/" } },
  },
});

/** Whether a line has a `//` comment and nothing before it. */
function isCommentLine(state: EditorState, lineNumber: number): boolean {
  if (lineNumber < 1 || lineNumber > state.doc.lines) {
    return false;
  }
  const line = state.doc.line(lineNumber);
  const start = line.from + line.text.search(/\S|$/);
  // Two slashes can stand in a string or a block comment too.
  return (
    state.sliceDoc(start, start + 2) === "//" &&
    syntaxTree(state).resolveInner(start, 1).name === "LineComment"
  );
}

/** Folds comment lines below each other, as the syntax on top has them (CM-14.3), at the first. */
const commentFolding = foldService.of((state, lineStart) => {
  const first = state.doc.lineAt(lineStart);
  if (!isCommentLine(state, first.number) || isCommentLine(state, first.number - 1)) {
    return null;
  }
  let lastNumber = first.number;
  while (isCommentLine(state, lastNumber + 1)) {
    lastNumber += 1;
  }
  return lastNumber > first.number ? { from: first.to, to: state.doc.line(lastNumber).to } : null;
});

export function dbml(): LanguageSupport {
  return new LanguageSupport(dbmlLanguage, commentFolding);
}
