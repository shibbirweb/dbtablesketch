// What the code editor can do (CM-06.3): line numbers, folding, matching brackets, find and
// replace, comments and indentation. Part of the code editor's own chunk (CM-01.4).
import { defaultKeymap, history, historyKeymap, indentWithTab } from "@codemirror/commands";
import {
  bracketMatching,
  foldGutter,
  foldKeymap,
  indentOnInput,
  indentUnit,
} from "@codemirror/language";
import { highlightSelectionMatches, search, searchKeymap } from "@codemirror/search";
import {
  Annotation,
  Compartment,
  EditorState,
  Transaction,
  type ChangeSet,
  type Extension,
} from "@codemirror/state";
import {
  EditorView,
  highlightActiveLine,
  highlightActiveLineGutter,
  keymap,
  lineNumbers,
} from "@codemirror/view";

import { focusRegionItself } from "#lib/features/shell/region-cycle.ts";
import { codeModeMessages } from "#lib/i18n/code-mode-messages.ts";

import { codeEditorDiagnostics } from "./code-editor-diagnostics.ts";
import { codeEditorTheme } from "./code-editor-theme.ts";
import { dbml } from "./dbml-language.ts";

/** Whether the text can be typed in, changed while the editor stays on the page. */
const readOnly = new Compartment();

function readOnlyExtension(isReadOnly: boolean): Extension {
  return EditorState.readOnly.of(isReadOnly);
}

export function setReadOnly(view: EditorView, isReadOnly: boolean): void {
  if (view.state.readOnly !== isReadOnly) {
    view.dispatch({ effects: readOnly.reconfigure(readOnlyExtension(isReadOnly)) });
  }
}

/** Marks an edit of the core, which is not typed and never undone in the editor. */
const isCoreEdit = Annotation.define<boolean>();

/** Makes an edit of the core: the cursor stays on its text, and the undo history leaves it out. */
export function applyCoreEdit(view: EditorView, changes: ChangeSet): void {
  view.dispatch({
    changes,
    annotations: [isCoreEdit.of(true), Transaction.addToHistory.of(false)],
  });
}

/** Escape: the focus goes to the region around the editor, from where Tab leaves it. */
function leaveEditor(view: EditorView): boolean {
  const region = view.dom.closest<HTMLElement>("[data-editor-region]");
  if (region === null) {
    return false;
  }
  focusRegionItself(region);
  return true;
}

export function codeEditorExtensions(options: {
  isReadOnly: boolean;
  /** The id of the text that says how to leave the editor. */
  helpId: string;
  /** What was typed, pasted, undone or replaced here. */
  onType: (changes: ChangeSet) => void;
}): Extension[] {
  return [
    lineNumbers(),
    codeEditorDiagnostics,
    foldGutter(),
    highlightActiveLine(),
    highlightActiveLineGutter(),
    history(),
    indentUnit.of("  "),
    indentOnInput(),
    bracketMatching(),
    search({ top: true }),
    highlightSelectionMatches(),
    dbml(),
    codeEditorTheme,
    readOnly.of(readOnlyExtension(options.isReadOnly)),
    EditorView.contentAttributes.of({
      "aria-label": codeModeMessages.editorLabel,
      "aria-describedby": options.helpId,
      // Editable text takes the focus anyway; this says so to tools that look for it.
      tabindex: "0",
    }),
    EditorView.updateListener.of((update) => {
      const isFromCore = update.transactions.some(
        (transaction) => transaction.annotation(isCoreEdit) === true,
      );
      if (update.docChanged && !isFromCore) {
        options.onType(update.changes);
      }
    }),
    // A dropped file is imported by the page (IM-01.2); without this its text would go in here too.
    EditorView.domEventHandlers({
      drop: (event) => event.dataTransfer?.types.includes("Files") ?? false,
    }),
    // Escape closes the search panel first, which is in its keys.
    keymap.of([
      ...searchKeymap,
      { key: "Escape", run: leaveEditor },
      ...foldKeymap,
      ...historyKeymap,
      ...defaultKeymap,
      indentWithTab,
    ]),
  ];
}
