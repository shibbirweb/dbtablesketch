<script lang="ts">
  // "How to get your schema" on the import dialog's Source step (IM-08): one command for each
  // database and tool with a Copy button. It starts closed and stays as it is left while the dialog
  // is open, so the flow holds that. When the browser refuses the clipboard, the command is
  // selected to copy by hand.
  import ChevronRightIcon from "@lucide/svelte/icons/chevron-right";

  import type { Dialect } from "@dbtablesketch/core-protocol";
  import { Button } from "@dbtablesketch/ui/components/ui/button/index.js";

  import { editorMessages } from "#lib/i18n/editor-messages.ts";

  import type { ImportFlow } from "./import-flow.svelte.ts";
  import { schemaCommandsFor, type SchemaCommandId } from "./schema-commands.ts";

  type Props = { flow: ImportFlow; diagramDialect: Dialect };

  let { flow, diagramDialect }: Props = $props();
  const labels = editorMessages.importDialog.schemaHelp;
  const dialectNames = editorMessages.importDialog.dialects;

  /** How long a button shows Copied. */
  const copiedMilliseconds = 2000;

  const listedCommands = $derived(schemaCommandsFor(diagramDialect));
  const commandElements: Partial<Record<SchemaCommandId, HTMLElement>> = {};
  let copyResult = $state<{ id: SchemaCommandId; isCopied: boolean } | null>(null);
  let copiedTimer: ReturnType<typeof setTimeout> | undefined;

  $effect(() => () => clearTimeout(copiedTimer));

  async function copyCommand(id: SchemaCommandId, command: string) {
    clearTimeout(copiedTimer);
    // Emptied first, so copying again is said again.
    copyResult = null;
    try {
      await navigator.clipboard.writeText(command);
      copyResult = { id, isCopied: true };
      copiedTimer = setTimeout(() => (copyResult = null), copiedMilliseconds);
    } catch {
      copyResult = { id, isCopied: false };
      const commandElement = commandElements[id];
      if (commandElement) {
        getSelection()?.selectAllChildren(commandElement);
      }
    }
  }
</script>

<section class="shrink-0 rounded-md border text-sm" data-schema-help>
  <h3>
    <button
      type="button"
      class="flex w-full items-center gap-1.5 rounded-md px-3 py-2 text-left font-medium hover:bg-accent focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none"
      aria-expanded={flow.isSchemaHelpOpen}
      onclick={() => (flow.isSchemaHelpOpen = !flow.isSchemaHelpOpen)}
    >
      <ChevronRightIcon
        aria-hidden="true"
        class="size-4 shrink-0 text-muted-foreground {flow.isSchemaHelpOpen ? 'rotate-90' : ''}"
      />
      {labels.title}
    </button>
  </h3>
  <p class="sr-only" aria-live="polite" data-schema-copy-announcement>
    {#if copyResult !== null}
      {copyResult.isCopied ? labels.copied : labels.copyByHand}
    {/if}
  </p>
  {#if flow.isSchemaHelpOpen}
    <ul class="flex flex-col divide-y border-t">
      {#each listedCommands as { id, dialects, command } (id)}
        <li class="flex min-w-0 flex-col gap-1.5 px-3 py-2.5" data-schema-command={id}>
          <p class="flex flex-wrap items-baseline gap-x-2">
            <span class="font-medium">{labels.sources[id].name}</span>
            <span class="text-xs text-muted-foreground" data-schema-command-dialects>
              {dialects.map((dialect) => dialectNames[dialect]).join(", ")}
            </span>
          </p>
          {#if command !== null}
            <div class="flex min-w-0 items-start gap-2">
              <code
                bind:this={commandElements[id]}
                class="min-w-0 flex-1 rounded border bg-muted/40 px-2 py-1.5 font-mono text-xs wrap-anywhere"
                >{command}</code
              >
              <Button variant="outline" size="sm" onclick={() => copyCommand(id, command)}>
                {copyResult?.id === id && copyResult.isCopied ? labels.copied : labels.copy}
                <span class="sr-only">{labels.sources[id].name}</span>
              </Button>
            </div>
            {#if copyResult?.id === id && !copyResult.isCopied}
              <p class="text-xs" aria-hidden="true">{labels.copyByHand}</p>
            {/if}
          {/if}
          <p class="text-xs text-muted-foreground">{labels.sources[id].detail}</p>
        </li>
      {/each}
    </ul>
  {/if}
</section>
