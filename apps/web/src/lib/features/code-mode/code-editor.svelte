<script lang="ts">
  // The CodeMirror editor on a DBML text (CM-06). What is typed goes to `sync`, which gives back the
  // edits of the core; the cursor, the folds and the scroll position stay around them, and are given
  // back when the editor leaves the page (CM-01.3).
  import { ChangeSet, EditorState } from "@codemirror/state";
  import { EditorView } from "@codemirror/view";
  import { onMount } from "svelte";

  import { codeEditorAttribute } from "#lib/commands/shortcuts.ts";
  import { codeModeMessages } from "#lib/i18n/code-mode-messages.ts";

  import { markDiagnostics } from "./code-editor-diagnostics.ts";
  import {
    applyCoreEdit,
    codeEditorExtensions,
    jumpFromCanvas,
    replaceAsOneStep,
    setReadOnly,
  } from "./code-editor-extensions.ts";
  import type { CodeJump } from "./code-jump.svelte.ts";
  import type { EditorPlace } from "./code-pane-state.svelte.ts";
  import type { CodeSync } from "./code-sync.svelte.ts";
  import { changeBetween } from "./code-text-change.ts";
  import { lineSeparator } from "./typed-changes.ts";

  type Props = {
    sync: CodeSync;
    /** The jumps between the code and the canvas (CM-07); none where no canvas follows. */
    jump: CodeJump | null;
    isReadOnly: boolean;
    /** Shift+Alt+F (CM-08.2); null where the code is only shown. */
    onFormat: (() => void) | null;
    /** What the last editor of this document had, or null for the start of the text. */
    place: EditorPlace | null;
    onLeave: (place: EditorPlace) => void;
  };

  let { sync, jump, isReadOnly, onFormat, place, onLeave }: Props = $props();

  const editorId = $props.id();
  const helpId = `code-editor-help-${editorId}`;
  let container: HTMLDivElement;
  let view = $state.raw<EditorView | null>(null);

  onMount(() => {
    const text = sync.text();
    const state =
      place?.state ??
      EditorState.create({
        doc: text,
        extensions: [
          // The text stays as it is, Windows line ends too, so its positions are the core's.
          EditorState.lineSeparator.of(lineSeparator),
          codeEditorExtensions({
            isReadOnly,
            helpId,
            onType: (changes) => sync.type(changes),
            onChange: (changes) => jump?.textChanged(changes),
            onCursor: () => jump?.cursorMoved(() => view?.state.selection.main.head ?? 0),
            onFormat,
            loadTypes: () => sync.types(),
          }),
        ],
      });
    const editorView = new EditorView({ state, parent: container, scrollTo: place?.scroll });
    // What changed while no editor was here.
    const change = changeBetween(editorView.state.doc.toString(), text);
    if (change) {
      applyCoreEdit(editorView, ChangeSet.of(change, editorView.state.doc.length, lineSeparator));
    }
    const detach = sync.attach({
      applyEdit: (changes) => applyCoreEdit(editorView, changes),
      replace: (changes) => replaceAsOneStep(editorView, changes),
      showDiagnostics: (diagnostics) => markDiagnostics(editorView, diagnostics),
      goTo: (position) => {
        const anchor = Math.min(position, editorView.state.doc.length);
        editorView.dispatch({
          selection: { anchor },
          effects: EditorView.scrollIntoView(anchor, { y: "center" }),
        });
        editorView.focus();
      },
      jumpTo: (position, options) => jumpFromCanvas(editorView, position, options),
    });
    markDiagnostics(editorView, sync.diagnostics);
    // Read while the editor is on the page: when it leaves, its elements are gone first.
    let scroll = place?.scroll ?? editorView.scrollSnapshot();
    editorView.scrollDOM.addEventListener("scroll", () => {
      if (editorView.dom.isConnected) {
        scroll = editorView.scrollSnapshot();
      }
    });
    view = editorView;
    return () => {
      detach();
      onLeave({ state: editorView.state, scroll });
      editorView.destroy();
    };
  });

  $effect(() => {
    if (view) {
      setReadOnly(view, isReadOnly);
    }
  });
</script>

<div bind:this={container} {...{ [codeEditorAttribute]: "" }} class="min-h-0 flex-1"></div>
<p id={helpId} class="sr-only">{codeModeMessages.editorHelp}</p>
