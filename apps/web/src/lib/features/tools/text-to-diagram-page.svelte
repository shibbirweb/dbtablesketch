<script lang="ts">
  // SQL to diagram and DBML to diagram (IM-12.1, IM-12.2): a text area, the database with
  // Auto-detect, what the text holds or why it cannot be read, and Create diagram. The app and the
  // design preview render it; what Create diagram does is theirs.
  import LoaderCircleIcon from "@lucide/svelte/icons/loader-circle";
  import { onDestroy, untrack } from "svelte";

  import { Button } from "@dbtablesketch/ui/components/ui/button/index.js";
  import { toast } from "@dbtablesketch/ui/components/ui/sonner/index.js";

  import ImportLog from "#lib/features/canvas-ui/import-dialog/import-log.svelte";
  import { editorMessages } from "#lib/i18n/editor-messages.ts";
  import { messages } from "#lib/i18n/en.ts";
  import { toolsMessages } from "#lib/i18n/tools-messages.ts";
  import type { CoreSession } from "#lib/state/core-session.svelte.ts";

  import { TextToDiagramState } from "./text-to-diagram-state.svelte.ts";
  import {
    formatOfPage,
    toolDialects,
    type TextToDiagramPageName,
    type ToolText,
  } from "./tool-pages.ts";
  import ToolsPageFrame from "./tools-page-frame.svelte";

  type Props = {
    pageName: TextToDiagramPageName;
    /** The resolved address of the tools list. */
    toolsHref: string;
    /** Starts a core session to read the text with. */
    startSession: () => Promise<CoreSession>;
    /** Makes the diagram; an error it throws is shown and the text stays. */
    onCreate: (toolText: ToolText) => Promise<void>;
    initialText?: ToolText | null;
    /** Whether to say that Create diagram asks for signing in first. */
    needsSigningIn?: boolean;
  };

  let {
    pageName,
    toolsHref,
    startSession,
    onCreate,
    initialText = null,
    needsSigningIn = false,
  }: Props = $props();

  const labels = $derived(toolsMessages.pages[pageName]);
  const importLabels = editorMessages.importDialog;
  // A page has one format, and each route renders its own page.
  const toolState = untrack(
    () => new TextToDiagramState({ format: formatOfPage(pageName), startSession, initialText }),
  );
  onDestroy(() => toolState.close());

  let isCreating = $state(false);
  const reading = $derived(toolState.reading);
  const hasLog = $derived(reading !== null && reading.warnings.length + reading.skipped.length > 0);

  function chooseDialect(value: string) {
    toolState.chooseDialect(toolDialects.find((toolDialect) => toolDialect === value) ?? null);
  }

  async function create(event: SubmitEvent) {
    event.preventDefault();
    if (!toolState.canCreate || isCreating) {
      return;
    }
    isCreating = true;
    try {
      await onCreate({ text: toolState.text, dialect: toolState.dialect });
    } catch (error) {
      toast.error(toolsMessages.notCreated, { description: (error as Error).message });
    } finally {
      isCreating = false;
    }
  }
</script>

<ToolsPageFrame
  title={labels.title}
  line={labels.line}
  metaDescription={labels.metaDescription}
  back={{ href: toolsHref, label: toolsMessages.allTools }}
>
  <form class="mt-6 flex flex-col gap-4" onsubmit={create}>
    <label class="flex flex-col gap-1.5 text-sm">
      <span class="font-medium">{labels.textLabel}</span>
      <textarea
        class="h-72 resize-y rounded-md border bg-background px-2.5 py-2 font-mono text-xs focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none sm:h-80"
        spellcheck="false"
        autocapitalize="off"
        autocomplete="off"
        placeholder={labels.placeholder}
        readonly={isCreating}
        data-tool-text
        bind:value={() => toolState.text, (text) => toolState.changeText(text)}></textarea>
    </label>
    <div class="flex flex-wrap items-center gap-x-4 gap-y-3">
      <label class="flex flex-wrap items-center gap-2 text-sm">
        <span>{toolsMessages.database}</span>
        <select
          class="h-8 rounded-md border bg-background px-2 text-sm focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none"
          value={toolState.dialect ?? ""}
          disabled={isCreating}
          onchange={(event) => chooseDialect(event.currentTarget.value)}
        >
          <option value="">{toolsMessages.autoDetect}</option>
          {#each toolDialects as toolDialect (toolDialect)}
            <option value={toolDialect}>{messages.dialectNames[toolDialect]}</option>
          {/each}
        </select>
      </label>
      <Button
        type="submit"
        class="sm:ml-auto"
        disabled={!toolState.canCreate || isCreating}
        aria-busy={isCreating}
      >
        {#if isCreating}
          <LoaderCircleIcon aria-hidden="true" class="animate-spin" />{toolsMessages.creating}
        {:else}
          {toolsMessages.createDiagram}
        {/if}
      </Button>
    </div>
    {#if needsSigningIn}
      <p class="text-sm text-muted-foreground" role="note" data-needs-signing-in>
        {toolsMessages.needsSigningIn}
      </p>
    {/if}
  </form>

  <section
    aria-labelledby="tool-result-heading"
    aria-busy={toolState.isReading}
    class="mt-6 flex max-h-96 flex-col gap-2 rounded-lg border bg-card p-4"
  >
    <h2
      id="tool-result-heading"
      class="text-xs font-semibold tracking-wide text-muted-foreground uppercase"
    >
      {toolsMessages.resultHeading}
    </h2>
    {#if toolState.problem !== null}
      <p
        class="text-sm wrap-anywhere whitespace-pre-line text-destructive"
        role="alert"
        data-tool-problem
      >
        {toolState.problem}
      </p>
    {:else if reading !== null}
      <div role="status" class="flex flex-col gap-1 text-sm">
        <p data-import-counts>{importLabels.counts(reading.stats)}</p>
        <p class="text-muted-foreground" data-tool-dialect>
          {toolsMessages.readAs(messages.dialectNames[reading.dialect])}
        </p>
        {#if !toolState.hasContent}
          <p class="text-muted-foreground">{importLabels.nothingToImport}</p>
        {/if}
      </div>
      {#if hasLog}
        <ImportLog {reading} />
      {:else}
        <p class="text-sm text-muted-foreground">{importLabels.noLog}</p>
      {/if}
    {:else}
      <p class="text-sm text-muted-foreground" role="status">
        {toolState.isReading ? importLabels.reading : toolsMessages.nothingYet}
      </p>
    {/if}
  </section>
</ToolsPageFrame>
