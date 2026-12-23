<script lang="ts">
  // The right panel's History tab (NV-04, VH-02): the diagram's versions. Only the empty state so
  // far.
  import HistoryIcon from "@lucide/svelte/icons/history";

  import { editorMessages } from "#lib/i18n/editor-messages.ts";
</script>

<div class="flex h-full flex-col items-center justify-center gap-2 p-6 text-center">
  <HistoryIcon aria-hidden="true" class="size-6 text-muted-foreground" />
  <p class="text-sm text-muted-foreground">{editorMessages.versionHistory.noVersions}</p>
</div>
