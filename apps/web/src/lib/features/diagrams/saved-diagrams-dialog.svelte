<script module lang="ts">
  import type { DiagramSummary } from "#lib/storage/storage-adapter.ts";

  /** A diagram saved in this browser, with the file it is linked to (PG-09.8). */
  export type SavedDiagramChoice = DiagramSummary & { linkedFileName: string | null };
</script>

<script lang="ts">
  // File > Open > Browser... (PG-09.10, D7 of the saving plan): the diagrams saved in this
  // browser with their dialect, table count, saved time and linked file name, the most recently
  // saved first. It renders props, so the design preview and the real editor share it; the page
  // that opens it opens the chosen diagram.
  import { Button } from "@dbtablesketch/ui/components/ui/button/index.js";
  import * as Dialog from "@dbtablesketch/ui/components/ui/dialog/index.js";

  import { messages } from "#lib/i18n/en.ts";

  import { describeSavedTime } from "./saved-time.ts";

  type Props = {
    isOpen: boolean;
    onOpenChange: (isOpen: boolean) => void;
    diagrams: SavedDiagramChoice[];
    now: Date;
    currentDiagramId: string;
    onOpen: (diagramId: string) => void;
    /** Server mode (D2 of the server-saving plan): the words name this server, not the browser. */
    isOnServer?: boolean;
  };

  let {
    isOpen,
    onOpenChange,
    diagrams,
    now,
    currentDiagramId,
    onOpen,
    isOnServer = false,
  }: Props = $props();
  const labels = messages.savedDiagramsDialog;
  const title = $derived(isOnServer ? labels.titleOnServer : labels.title);
  const description = $derived(isOnServer ? labels.descriptionOnServer : labels.description);
  const emptyText = $derived(isOnServer ? labels.emptyOnServer : labels.empty);
</script>

<Dialog.Root
  open={isOpen}
  onOpenChange={(open) => {
    if (!open) {
      onOpenChange(false);
    }
  }}
>
  <Dialog.Content
    data-saved-diagrams-dialog
    class="flex max-h-[calc(100dvh-2rem)] flex-col gap-0 overflow-hidden p-0 sm:max-w-lg"
  >
    <Dialog.Header class="border-b p-4 pr-12">
      <Dialog.Title>{title}</Dialog.Title>
      <Dialog.Description class="text-sm text-muted-foreground">
        {description}
      </Dialog.Description>
    </Dialog.Header>

    <div class="min-h-0 flex-1 p-2">
      {#if diagrams.length === 0}
        <p class="p-4 text-center text-sm text-muted-foreground">{emptyText}</p>
      {:else}
        <ul class="flex max-h-80 flex-col gap-1 overflow-y-auto">
          {#each diagrams as diagram (diagram.id)}
            {@const isOpenNow = diagram.id === currentDiagramId}
            <li>
              <button
                type="button"
                class="flex w-full items-start gap-3 rounded-md px-3 py-2 text-left hover:bg-accent focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none disabled:cursor-default disabled:opacity-60 disabled:hover:bg-transparent"
                data-saved-diagram-choice={diagram.id}
                disabled={isOpenNow}
                onclick={() => onOpen(diagram.id)}
              >
                <span class="min-w-0 flex-1">
                  <span class="block truncate font-medium">
                    {diagram.name}
                    {#if isOpenNow}
                      <span class="font-normal text-muted-foreground">{labels.isOpenNow}</span>
                    {/if}
                  </span>
                  <span class="mt-0.5 block truncate font-mono text-xs text-muted-foreground">
                    {messages.tableCount(diagram.tableCount)} ·
                    <time datetime={diagram.savedAt}>
                      {messages.savedAgo(describeSavedTime(diagram.savedAt, now))}
                    </time>
                    {#if diagram.linkedFileName}
                      · <span data-saved-diagram-file>{diagram.linkedFileName}</span>
                    {/if}
                  </span>
                </span>
                <span
                  class="shrink-0 rounded border px-1.5 py-0.5 font-mono text-[11px] text-muted-foreground"
                >
                  {messages.dialectNames[diagram.dialect]}
                </span>
              </button>
            </li>
          {/each}
        </ul>
      {/if}
    </div>

    <div class="flex shrink-0 justify-end gap-2 border-t bg-muted/40 p-4">
      <Dialog.Close>
        {#snippet child({ props })}
          <Button variant="outline" {...props}>{labels.cancel}</Button>
        {/snippet}
      </Dialog.Close>
    </div>
  </Dialog.Content>
</Dialog.Root>
