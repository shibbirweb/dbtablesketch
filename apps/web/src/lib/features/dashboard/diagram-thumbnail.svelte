<script lang="ts">
  // A dashboard card's picture (DM-01.7): the diagram's thumbnail when the list gives a revision,
  // loaded with that revision in the address (SV-06.14), else a placeholder with the dialect and
  // the table count. An image that fails to load shows the placeholder too. It loads at once: the
  // grid draws only the cards in view and the next row (DM-01.8), so the grid decides what loads.
  import type { Dialect } from "@dbtablesketch/core-protocol";

  import { messages } from "#lib/i18n/en.ts";
  import { thumbnailAddress } from "#lib/storage/server-storage.ts";

  type Props = {
    diagramId: string;
    /** The thumbnail's revision from the list, or null when the diagram has none. */
    thumbnailRevision: number | null;
    dialect: Dialect;
    tableCount: number;
  };

  let { diagramId, thumbnailRevision, dialect, tableCount }: Props = $props();

  /** The address that failed to load, so a newer revision tries again. */
  let failedAddress = $state<string | null>(null);
  const address = $derived(
    thumbnailRevision === null ? null : thumbnailAddress(diagramId, thumbnailRevision),
  );
  const isImageShown = $derived(address !== null && address !== failedAddress);
</script>

<div class="aspect-[16/10] w-full overflow-hidden border-b bg-canvas" data-diagram-thumbnail>
  {#if isImageShown && address !== null}
    <img
      src={address}
      alt=""
      loading="eager"
      decoding="async"
      class="size-full object-contain"
      onerror={() => (failedAddress = address)}
    />
  {:else}
    <div
      class="blueprint-grid flex size-full flex-col items-center justify-center gap-1 font-mono text-xs text-muted-foreground"
      data-thumbnail-placeholder
    >
      <span class="text-blueprint">{messages.dialectNames[dialect]}</span>
      <span>{messages.dashboard.tableCount(tableCount)}</span>
    </div>
  {/if}
</div>
