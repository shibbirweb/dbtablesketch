<script lang="ts">
  // The import log of a diagram opened from a link (PG-04.1), shown once in the editor when the
  // reading has a warning or a skipped statement: the counts and the log, as the import dialog's
  // Review shows them (IM-04.1). Open while `reading` is set.
  import { Button } from "@dbtablesketch/ui/components/ui/button/index.js";
  import * as Dialog from "@dbtablesketch/ui/components/ui/dialog/index.js";

  import ImportLog from "#lib/features/canvas-ui/import-dialog/import-log.svelte";
  import type { ImportReading } from "#lib/features/canvas-ui/import-dialog/import-source.ts";
  import { diagramLinkMessages } from "#lib/i18n/diagram-link-messages.ts";
  import { editorMessages } from "#lib/i18n/editor-messages.ts";

  type Props = { reading: ImportReading | null; onClose: () => void };

  let { reading, onClose }: Props = $props();

  function changeOpen(wantsOpen: boolean) {
    if (!wantsOpen) {
      onClose();
    }
  }
</script>

<Dialog.Root bind:open={() => reading !== null, changeOpen}>
  <Dialog.Content
    class="flex max-h-[min(36rem,calc(100dvh-2rem))] flex-col sm:max-w-2xl"
    data-opened-link-log
  >
    <Dialog.Header>
      <Dialog.Title class="pr-6">{diagramLinkMessages.logTitle}</Dialog.Title>
      <Dialog.Description class="text-sm text-muted-foreground">
        {diagramLinkMessages.logDescription}
      </Dialog.Description>
    </Dialog.Header>
    {#if reading}
      <p class="text-sm" data-import-counts>
        {editorMessages.importDialog.counts(reading.stats)}
      </p>
      <ImportLog {reading} />
    {/if}
    <Dialog.Footer>
      <Button onclick={onClose}>{diagramLinkMessages.close}</Button>
    </Dialog.Footer>
  </Dialog.Content>
</Dialog.Root>
