<script lang="ts">
  // The code side of an open diagram (CM-01, CM-02): a header with Read only (CM-02.4), what can be
  // done with the code (CM-08, CM-10, CM-11) and the button that goes back to the canvas (CM-01.3), and the editor, whose chunk loads with the first
  // pane (CM-01.4). The editor, the design preview and a version's page show this same pane.
  import ChevronsLeftIcon from "@lucide/svelte/icons/chevrons-left";
  import ChevronsRightIcon from "@lucide/svelte/icons/chevrons-right";
  import { onDestroy, untrack, type Snippet } from "svelte";

  import { Button } from "@dbtablesketch/ui/components/ui/button/index.js";

  import type { CodeEditorSide } from "#lib/features/diagrams/view-preferences.svelte.ts";
  import { leaveRegionOnTab } from "#lib/features/shell/focus-outside-region.ts";
  import { codeModeMessages } from "#lib/i18n/code-mode-messages.ts";

  import type { CodeActions } from "./code-actions.ts";
  import CodeActionButtons from "./code-action-buttons.svelte";
  import CodeErrorList from "./code-error-list.svelte";
  import type { CodePaneState } from "./code-pane-state.svelte.ts";
  import type { CodeJump } from "./code-jump.svelte.ts";
  import { loadCodeEditor } from "./load-code-editor.ts";

  type Props = {
    code: CodePaneState;
    /** The jumps between the code and the canvas (CM-07), where the page has them. */
    jump?: CodeJump | null;
    /** Format, Download and Copy DBML link, where the page has them. */
    actions?: CodeActions | null;
    /** Counts the opened documents; the text is read for each, and not before the first. */
    documentVersion: number;
    /** Whether the diagram cannot be changed here, which the header says. */
    isReadOnly: boolean;
    /** The docs show in front of the page: no editor, and nothing is asked of the core. */
    isResting?: boolean;
    /** Where the editor is in Split: the collapse button points there, the divider is opposite. */
    editorSide: CodeEditorSide;
    onCollapse: () => void;
    /** The divider of Split (code-split.svelte), empty in Code. */
    divider: Snippet;
  };

  let {
    code,
    jump = null,
    actions = null,
    documentVersion,
    isReadOnly,
    isResting = false,
    editorSide,
    onCollapse,
    divider,
  }: Props = $props();

  /** The failure is shown once the text is there too, so until then nobody hears of it. */
  function startLoading() {
    const loading = loadCodeEditor();
    loading.catch(() => undefined);
    return loading;
  }

  let editorLoading = $state.raw(startLoading());

  $effect(() => {
    if (isResting) {
      // What was typed is sent; the cursor, the folds and the place come back with the editor.
      untrack(() => code.hide());
    } else if (documentVersion > 0) {
      untrack(() => void code.show());
    }
  });
  onDestroy(() => code.hide());

  // Another tab took over, or the diagram is presented: what was typed is not left behind.
  $effect(() => {
    if (isReadOnly) {
      untrack(() => code.sync.sendNow());
    }
  });

  const errorCount = $derived(code.sync.errorCount);
  /** Told to screen readers when the number of errors changes, once for each change. */
  let errorsSaid = $state("");
  $effect(() => {
    const count = errorCount;
    untrack(() => {
      if (count > 0) {
        errorsSaid = codeModeMessages.errorCountSaid(count);
      } else if (errorsSaid !== "") {
        errorsSaid = codeModeMessages.noErrorsSaid;
      }
    });
  });

  function tryAgain() {
    editorLoading = startLoading();
    void code.show();
  }
</script>

{#snippet failure(reason: string)}
  <div role="alert" class="flex flex-col items-start gap-3 p-4 text-sm">
    <p>{codeModeMessages.notLoaded}</p>
    <p class="text-muted-foreground">{reason}</p>
    <Button size="sm" variant="outline" onclick={tryAgain}>{codeModeMessages.tryAgain}</Button>
  </div>
{/snippet}

{#snippet loading()}
  <p role="status" class="p-4 text-sm text-muted-foreground">{codeModeMessages.loading}</p>
{/snippet}

<!-- The region takes Tab only while F6 or Escape has focused it (TH-04.5). -->
<!-- svelte-ignore a11y_no_noninteractive_element_interactions -->
<section
  aria-label={codeModeMessages.region}
  data-editor-region="code"
  class="flex h-full min-w-0 flex-1 flex-col bg-card focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-ring"
  onkeydown={leaveRegionOnTab}
>
  <!-- In the document the divider is where it is on the page, so Tab goes from left to right. -->
  {#if editorSide === "right"}
    {@render divider()}
  {/if}
  <div class="flex h-10 shrink-0 items-center gap-2 border-b px-3">
    <h2 class="text-sm font-medium">{codeModeMessages.region}</h2>
    {#if isReadOnly}
      <span
        class="rounded border px-1.5 text-xs text-muted-foreground"
        data-testid="code-read-only"
      >
        {codeModeMessages.readOnly}
      </span>
    {/if}
    {#if errorCount > 0}
      <span class="text-xs text-destructive" data-testid="code-error-count">
        {codeModeMessages.errorCount(errorCount)}
      </span>
    {/if}
    <div class="ml-auto flex shrink-0 items-center">
      {#if actions !== null}
        <CodeActionButtons {actions} isTextReady={code.isTextReady} {isReadOnly} />
      {/if}
      <button
        type="button"
        class="rounded-md p-1.5 text-muted-foreground hover:bg-accent hover:text-foreground focus-visible:ring-3 focus-visible:ring-ring/40 focus-visible:outline-none"
        aria-label={codeModeMessages.hideEditor}
        title={codeModeMessages.hideEditor}
        onclick={onCollapse}
      >
        {#if editorSide === "left"}
          <ChevronsLeftIcon aria-hidden="true" class="size-4" />
        {:else}
          <ChevronsRightIcon aria-hidden="true" class="size-4" />
        {/if}
      </button>
    </div>
  </div>
  {#if code.problem !== null}
    {@render failure(code.problem)}
  {:else if !code.isTextReady}
    {@render loading()}
  {:else}
    {#await editorLoading}
      {@render loading()}
    {:then { default: CodeEditor }}
      <CodeEditor
        sync={code.sync}
        {jump}
        {isReadOnly}
        onFormat={actions && (() => void actions.format())}
        place={code.place}
        onLeave={code.placeKeeper()}
      />
      <CodeErrorList sync={code.sync} />
    {:catch error}
      {@render failure((error as Error).message)}
    {/await}
  {/if}
  <p class="sr-only" aria-live="polite" data-testid="code-errors-said">{errorsSaid}</p>
  {#if editorSide === "left"}
    {@render divider()}
  {/if}
</section>
