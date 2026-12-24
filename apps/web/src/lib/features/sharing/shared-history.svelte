<script lang="ts">
  // History in the shared view (VH-06.1): the versions' names and dates in the editor's own list,
  // without Tag a version, Restore and Delete version, since it gets no callback for them.
  import XIcon from "@lucide/svelte/icons/x";

  import HistoryPanel from "#lib/features/version-history/history-panel.svelte";
  import { openVersionPage } from "#lib/features/version-history/version-addresses.ts";
  import { sharingMessages } from "#lib/i18n/sharing-messages.ts";

  import type { SharedVersions } from "./shared-versions.svelte.ts";

  type Props = {
    shared: SharedVersions;
    onCompare: (versionId: string) => void;
    onClose: () => void;
  };

  let { shared, onCompare, onClose }: Props = $props();
</script>

<section
  aria-label={sharingMessages.history}
  data-editor-region="shared-history"
  class="flex w-72 shrink-0 flex-col border-l bg-card focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-ring max-sm:max-h-[45%] max-sm:w-full max-sm:border-t max-sm:border-l-0"
>
  <div class="flex shrink-0 items-center gap-2 border-b px-3 py-2">
    <h2 class="min-w-0 flex-1 text-sm font-semibold">{sharingMessages.history}</h2>
    <button
      type="button"
      class="rounded-md p-1 text-muted-foreground hover:bg-accent hover:text-foreground focus-visible:ring-3 focus-visible:ring-ring/40 focus-visible:outline-none"
      aria-label={sharingMessages.closeHistory}
      onclick={onClose}
    >
      <XIcon aria-hidden="true" class="size-4" />
    </button>
  </div>
  <div class="min-h-0 flex-1">
    <HistoryPanel
      versions={shared.versions}
      isLoading={shared.isLoading}
      problem={shared.problem}
      onOpenPreview={({ id }) => openVersionPage(shared.source.addressOf(id))}
      onCompare={({ id }) => onCompare(id)}
    />
  </div>
</section>
