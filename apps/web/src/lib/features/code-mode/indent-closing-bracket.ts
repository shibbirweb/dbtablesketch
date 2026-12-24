// Puts a closing bracket typed at the start of a line under its block, as CodeMirror's
// `indentOnInput` does, but leaves a line alone that is as far in already: that one would write
// the tabs of a person's text as spaces.
import { getIndentation, indentString } from "@codemirror/language";
import { countColumn, EditorState, type ChangeSpec } from "@codemirror/state";

const closingBracketAlone = /^\s*[}\])]$/;

export const indentClosingBracket = EditorState.transactionFilter.of((transaction) => {
  if (!transaction.docChanged || !transaction.isUserEvent("input.type")) {
    return transaction;
  }
  const { head } = transaction.newSelection.main;
  const typedLine = transaction.newDoc.lineAt(head);
  if (!closingBracketAlone.test(typedLine.text.slice(0, head - typedLine.from))) {
    return transaction;
  }
  const { state } = transaction;
  const changes: ChangeSpec[] = [];
  const lineStarts = new Set(
    state.selection.ranges.map((range) => state.doc.lineAt(range.head).from),
  );
  for (const from of lineStarts) {
    const wanted = getIndentation(state, from);
    const [indentation] = /^\s*/.exec(state.doc.lineAt(from).text)!;
    if (wanted !== null && countColumn(indentation, state.tabSize) !== wanted) {
      changes.push({ from, to: from + indentation.length, insert: indentString(state, wanted) });
    }
  }
  return changes.length > 0 ? [transaction, { changes, sequential: true }] : transaction;
});
