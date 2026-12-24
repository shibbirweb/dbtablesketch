// What the code editor can do (CM-06.3): line numbers, folding, matching brackets, find and
// replace, comments and indentation. Part of the code editor's own chunk (CM-01.4).
import { autocompletion } from "@codemirror/autocomplete";
import {
  defaultKeymap,
  history,
  historyKeymap,
  indentWithTab,
  isolateHistory,
} from "@codemirror/commands";
import { bracketMatching, foldGutter, foldKeymap, indentUnit } from "@codemirror/language";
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

import type { TextChange } from "@dbtablesketch/core-protocol";

import { formatCodeShortcut, matchesShortcut } from "#lib/commands/shortcuts.ts";
import { focusRegionItself } from "#lib/features/shell/region-cycle.ts";
import { codeModeMessages } from "#lib/i18n/code-mode-messages.ts";

import { codeEditorDiagnostics } from "./code-editor-diagnostics.ts";
import { codeEditorTheme } from "./code-editor-theme.ts";
import { dbmlCompletionSource, type OfferedType } from "./dbml-completions.ts";
import { dbml } from "./dbml-language.ts";
import { indentClosingBracket } from "./indent-closing-bracket.ts";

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

/** Marks a formatting, which leaves the cursor in its block, so nothing is selected for it. */
const isFormatting = Annotation.define<boolean>();

/** Lays the text out: typed text as far as the core goes, and one undo step by itself (CM-08.2). */
export function replaceAsOneStep(view: EditorView, changes: readonly TextChange[]): void {
  view.dispatch({
    changes: [...changes],
    annotations: [isFormatting.of(true), isolateHistory.of("full")],
  });
}

/** Marks the cursor's move of a jump from the canvas, which starts none back (CM-07.2). */
const isCanvasJump = Annotation.define<boolean>();

/** A line this far from the top is where a jump puts a block that was out of sight. */
const jumpMargin = 48;

/** Puts the cursor at a position for a jump from the canvas; scrolls when it is not in sight. */
export function jumpFromCanvas(
  view: EditorView,
  position: number,
  { isFocused }: { isFocused: boolean },
): void {
  const anchor = Math.min(position, view.state.doc.length);
  const place = view.coordsAtPos(anchor);
  const shown = view.scrollDOM.getBoundingClientRect();
  const isInSight = place !== null && place.top >= shown.top && place.bottom <= shown.bottom;
  view.dispatch({
    selection: { anchor },
    annotations: isCanvasJump.of(true),
    effects: isInSight
      ? []
      : EditorView.scrollIntoView(anchor, { y: "start", yMargin: jumpMargin }),
  });
  if (isFocused) {
    view.focus();
  }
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
  /** The text changed, whoever did it. */
  onChange: (changes: ChangeSet) => void;
  /** The person moved the cursor, by itself or by typing. */
  onCursor: () => void;
  /** Shift+Alt+F was pressed; null where the code is only shown. */
  onFormat: (() => void) | null;
  /** The types autocomplete offers. */
  loadTypes: () => Promise<readonly OfferedType[]>;
}): Extension[] {
  return [
    lineNumbers(),
    codeEditorDiagnostics,
    foldGutter(),
    highlightActiveLine(),
    highlightActiveLineGutter(),
    history(),
    indentUnit.of("  "),
    indentClosingBracket,
    bracketMatching(),
    search({ top: true }),
    highlightSelectionMatches(),
    dbml(),
    autocompletion({
      override: [dbmlCompletionSource(options.loadTypes)],
      icons: false,
      maxRenderedOptions: 50,
    }),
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
      if (update.docChanged) {
        options.onChange(update.changes);
      }
      if (update.docChanged && !isFromCore) {
        options.onType(update.changes);
      }
      const isJump = update.transactions.some(
        (transaction) =>
          transaction.annotation(isCanvasJump) === true ||
          transaction.annotation(isFormatting) === true,
      );
      if ((update.selectionSet || update.docChanged) && !isFromCore && !isJump) {
        options.onCursor();
      }
    }),
    // A dropped file is imported by the page (IM-01.2); without this its text would go in here too.
    EditorView.domEventHandlers({
      drop: (event) => event.dataTransfer?.types.includes("Files") ?? false,
      // Not in the keymap, which takes Option with a letter for typing on macOS.
      keydown: (event) => {
        if (options.onFormat === null || !matchesShortcut(event, formatCodeShortcut)) {
          return false;
        }
        event.preventDefault();
        options.onFormat();
        return true;
      },
    }),
    // Escape closes the list of autocomplete and the search panel first, which have keys of their own.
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
