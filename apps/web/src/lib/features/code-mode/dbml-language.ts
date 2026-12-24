// DBML for CodeMirror (CM-06.1, CM-06.3): the grammar with what folds, how lines are indented and
// what a comment looks like. Part of the code editor's own chunk (CM-01.4).
import {
  LRLanguage,
  LanguageSupport,
  delimitedIndent,
  foldInside,
  foldNodeProp,
  indentNodeProp,
} from "@codemirror/language";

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
    indentOnInput: /^\s*[}\])]$/,
  },
});

export function dbml(): LanguageSupport {
  return new LanguageSupport(dbmlLanguage);
}
