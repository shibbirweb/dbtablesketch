<script lang="ts">
  // The dashboard of a user with no diagrams yet (DM-01.4): what to do first, with New diagram and
  // Import (the launchpad with Import SQL chosen, DM-07.1).
  import FileInputIcon from "@lucide/svelte/icons/file-input";
  import PlusIcon from "@lucide/svelte/icons/plus";

  import { Button } from "@dbtablesketch/ui/components/ui/button/index.js";

  import { messages } from "#lib/i18n/en.ts";

  type Props = {
    onNewDiagram: () => void;
    onImport: () => void;
  };

  let { onNewDiagram, onImport }: Props = $props();
</script>

<div class="rounded-lg border border-dashed bg-card/60 p-8 text-center" data-dashboard-first-use>
  <p class="font-medium">{messages.dashboard.noDiagramsYet}</p>
  <p class="mt-1 text-sm text-muted-foreground">{messages.dashboard.firstUseHint}</p>
  <div class="mt-4 flex flex-wrap justify-center gap-2">
    <Button onclick={onNewDiagram}>
      <PlusIcon aria-hidden="true" />{messages.dashboard.newDiagram}
    </Button>
    <Button variant="outline" onclick={onImport}>
      <FileInputIcon aria-hidden="true" />{messages.dashboard.import}
    </Button>
  </div>
</div>
