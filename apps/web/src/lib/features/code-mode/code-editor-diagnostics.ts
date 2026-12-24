// Errors and notices in the text (CM-05.4, CM-05.6): each is underlined with a mark in the gutter
// beside its line, and the pointer on it shows its sentence. The marks move with the text until the
// next reading. Part of the code editor's own chunk (CM-01.4).
import {
  RangeSet,
  RangeSetBuilder,
  StateEffect,
  StateField,
  type EditorState,
  type Extension,
} from "@codemirror/state";
import {
  Decoration,
  EditorView,
  GutterMarker,
  gutter,
  hoverTooltip,
  type DecorationSet,
} from "@codemirror/view";
import type { DbmlDiagnostic } from "@dbtablesketch/core-protocol";

import { codeModeMessages } from "#lib/i18n/code-mode-messages.ts";

type Severity = DbmlDiagnostic["severity"];
type Marks = { underlines: DecorationSet; gutterMarks: RangeSet<GutterMarker> };

const showDiagnostics = StateEffect.define<readonly DbmlDiagnostic[]>();

/** The classes and the sentence of one underline, which its tooltip reads back. */
type UnderlineSpec = { severity: Severity; message: string };

class LineMark extends GutterMarker {
  constructor(
    readonly severity: Severity,
    readonly messages: string,
  ) {
    super();
  }

  override eq(other: LineMark): boolean {
    return other.severity === this.severity && other.messages === this.messages;
  }

  override toDOM(): Node {
    const mark = document.createElement("span");
    mark.className = `code-gutter-mark code-gutter-${this.severity}`;
    mark.title = this.messages;
    mark.dataset.codeGutterMark = this.severity;
    return mark;
  }
}

/** An underline has at least one character, except on an empty line, which has only its mark. */
function underlinedRange(
  state: EditorState,
  diagnostic: DbmlDiagnostic,
): { from: number; to: number } {
  const from = Math.min(diagnostic.from, state.doc.length);
  const to = Math.min(Math.max(diagnostic.to, from), state.doc.length);
  if (to > from) {
    return { from, to };
  }
  const line = state.doc.lineAt(from);
  return from < line.to
    ? { from, to: from + 1 }
    : { from: Math.max(line.from, from - 1), to: from };
}

function marksOf(state: EditorState, diagnostics: readonly DbmlDiagnostic[]): Marks {
  const underlines = [];
  const lines = new Map<number, { severity: Severity; messages: string[] }>();
  for (const diagnostic of diagnostics) {
    const { severity, message } = diagnostic;
    const { from, to } = underlinedRange(state, diagnostic);
    if (to > from) {
      const spec: UnderlineSpec = { severity, message };
      underlines.push(
        Decoration.mark({ class: `code-problem code-problem-${severity}`, ...spec }).range(
          from,
          to,
        ),
      );
    }
    const lineStart = state.doc.lineAt(Math.min(diagnostic.from, state.doc.length)).from;
    const line = lines.get(lineStart);
    if (line) {
      line.messages.push(message);
      line.severity = severity === "error" ? severity : line.severity;
    } else {
      lines.set(lineStart, { severity, messages: [message] });
    }
  }
  const gutterMarks = new RangeSetBuilder<GutterMarker>();
  for (const [lineStart, line] of [...lines].sort(([first], [second]) => first - second)) {
    gutterMarks.add(lineStart, lineStart, new LineMark(line.severity, line.messages.join("\n")));
  }
  return { underlines: Decoration.set(underlines, true), gutterMarks: gutterMarks.finish() };
}

const marksField = StateField.define<Marks>({
  create: () => ({ underlines: Decoration.none, gutterMarks: RangeSet.empty }),
  update(marks, transaction) {
    let current = marks;
    if (transaction.docChanged) {
      current = {
        underlines: marks.underlines.map(transaction.changes),
        gutterMarks: marks.gutterMarks.map(transaction.changes),
      };
    }
    for (const effect of transaction.effects) {
      if (effect.is(showDiagnostics)) {
        current = marksOf(transaction.state, effect.value);
      }
    }
    return current;
  },
  provide: (field) => EditorView.decorations.from(field, (marks) => marks.underlines),
});

const sentenceTooltip = hoverTooltip((view, position) => {
  const found: ({ from: number; to: number } & UnderlineSpec)[] = [];
  view.state.field(marksField).underlines.between(position, position, (from, to, decoration) => {
    found.push({ from, to, ...(decoration.spec as UnderlineSpec) });
  });
  if (found.length === 0) {
    return null;
  }
  return {
    pos: Math.min(...found.map(({ from }) => from)),
    end: Math.max(...found.map(({ to }) => to)),
    create: () => {
      const dom = document.createElement("div");
      dom.className = "code-problem-tooltip";
      dom.role = "tooltip";
      for (const { severity, message } of found) {
        const sentence = document.createElement("p");
        sentence.className = `code-sentence-${severity}`;
        sentence.textContent = `${codeModeMessages.severities[severity]}: ${message}`;
        dom.append(sentence);
      }
      return { dom };
    },
  };
});

const underline = (color: string) => ({
  textDecoration: `underline wavy ${color}`,
  textDecorationSkipInk: "none",
  textUnderlineOffset: "3px",
});

const look = EditorView.theme({
  ".code-problem-error": underline("var(--destructive)"),
  ".code-problem-notice": { ...underline("var(--warning)"), textDecorationStyle: "dotted" },
  ".code-gutter": { width: "12px" },
  ".code-gutter-mark": {
    display: "inline-block",
    width: "8px",
    height: "8px",
    marginLeft: "3px",
  },
  // A dot and a square, so they differ without their colors.
  ".code-gutter-error": { backgroundColor: "var(--destructive)", borderRadius: "50%" },
  ".code-gutter-notice": { border: "2px solid var(--warning)" },
  ".cm-tooltip": {
    backgroundColor: "var(--popover)",
    border: "1px solid var(--border)",
    borderRadius: "calc(var(--radius) - 4px)",
    color: "var(--popover-foreground)",
  },
  ".code-problem-tooltip": { maxWidth: "28rem", padding: "4px 8px", fontSize: "12px" },
});

/** Marks the errors and notices, in the place of the ones before. */
export function markDiagnostics(view: EditorView, diagnostics: readonly DbmlDiagnostic[]): void {
  view.dispatch({ effects: showDiagnostics.of(diagnostics) });
}

export const codeEditorDiagnostics: Extension = [
  marksField,
  gutter({ class: "code-gutter", markers: (view) => view.state.field(marksField).gutterMarks }),
  sentenceTooltip,
  look,
];
