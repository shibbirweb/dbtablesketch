<script lang="ts">
  // The CodeMirror editor on a DBML text (CM-06). It follows `text` with the smallest change, so
  // the cursor, the folds and the scroll position stay, and gives them back when it leaves the
  // page (CM-01.3).
  import { EditorState, Transaction } from "@codemirror/state";
  import { EditorView } from "@codemirror/view";
  import { onMount } from "svelte";

  import { codeEditorAttribute } from "#lib/commands/shortcuts.ts";
  import { codeModeMessages } from "#lib/i18n/code-mode-messages.ts";

  import { codeEditorExtensions, setReadOnly } from "./code-editor-extensions.ts";
  import type { EditorPlace } from "./code-pane-state.svelte.ts";
  import { changeBetween } from "./code-text-change.ts";

  type Props = {
    text: string;
    isReadOnly: boolean;
    /** What the last editor of this document had, or null for the start of the text. */
    place: EditorPlace | null;
    onLeave: (place: EditorPlace) => void;
  };

  let { text, isReadOnly, place, onLeave }: Props = $props();

  const editorId = $props.id();
  const helpId = `code-editor-help-${editorId}`;
  let container: HTMLDivElement;
  let view = $state.raw<EditorView | null>(null);

  onMount(() => {
    const state =
      place?.state ??
      EditorState.create({
        doc: text,
        extensions: [
          // The text stays as it is, Windows line ends too, so its positions are the core's.
          EditorState.lineSeparator.of("\n"),
          codeEditorExtensions({ isReadOnly, helpId }),
        ],
      });
    const editorView = new EditorView({ state, parent: container, scrollTo: place?.scroll });
    // Read while the editor is on the page: when it leaves, its elements are gone first.
    let scroll = place?.scroll ?? editorView.scrollSnapshot();
    editorView.scrollDOM.addEventListener("scroll", () => {
      if (editorView.dom.isConnected) {
        scroll = editorView.scrollSnapshot();
      }
    });
    view = editorView;
    return () => {
      onLeave({ state: editorView.state, scroll });
      editorView.destroy();
    };
  });

  $effect(() => {
    const change = view && changeBetween(view.state.doc.toString(), text);
    if (view && change) {
      view.dispatch({ changes: change, annotations: Transaction.addToHistory.of(false) });
    }
  });

  $effect(() => {
    if (view) {
      setReadOnly(view, isReadOnly);
    }
  });
</script>

<div bind:this={container} {...{ [codeEditorAttribute]: "" }} class="min-h-0 flex-1"></div>
<p id={helpId} class="sr-only">{codeModeMessages.editorHelp}</p>
