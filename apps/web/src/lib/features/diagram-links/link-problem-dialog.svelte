<script lang="ts">
  // Says why a link that holds a schema opened nothing (PG-04.5): the message, with the line and
  // column when the text cannot be read, and what was skipped when the text has nothing to draw.
  // Open while `problem` is set; closing leaves the start page.
  import { Button } from "@dbtablesketch/ui/components/ui/button/index.js";
  import * as Dialog from "@dbtablesketch/ui/components/ui/dialog/index.js";

  import ImportLog from "#lib/features/canvas-ui/import-dialog/import-log.svelte";
  import { diagramLinkMessages } from "#lib/i18n/diagram-link-messages.ts";

  import type { DiagramLinkProblem } from "./open-diagram-link.ts";

  type Props = { problem: DiagramLinkProblem | null; onClose: () => void };

  let { problem, onClose }: Props = $props();

  function changeOpen(wantsOpen: boolean) {
    if (!wantsOpen) {
      onClose();
    }
  }
</script>

<Dialog.Root bind:open={() => problem !== null, changeOpen}>
  <Dialog.Content class="flex max-h-[calc(100dvh-2rem)] flex-col" data-link-problem-dialog>
    <Dialog.Header>
      <Dialog.Title class="pr-6">{diagramLinkMessages.problemTitle}</Dialog.Title>
      <Dialog.Description class="text-sm text-muted-foreground">
        {diagramLinkMessages.problemDescription}
      </Dialog.Description>
    </Dialog.Header>
    {#if problem}
      <p role="alert" class="text-sm wrap-anywhere" data-link-problem>{problem.message}</p>
      {#if problem.reading && problem.reading.warnings.length + problem.reading.skipped.length > 0}
        <ImportLog reading={problem.reading} />
      {/if}
    {/if}
    <Dialog.Footer>
      <Button onclick={onClose}>{diagramLinkMessages.close}</Button>
    </Dialog.Footer>
  </Dialog.Content>
</Dialog.Root>
