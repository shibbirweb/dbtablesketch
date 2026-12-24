<script lang="ts">
  // The right panel's History tab (NV-04, VH-02): the diagram's versions, newest first as they are
  // given, with Tag a version above them. It takes data and callbacks, so the design preview and
  // the real editor share it; an action without its callback is not shown.
  import HistoryIcon from "@lucide/svelte/icons/history";
  import TagIcon from "@lucide/svelte/icons/tag";

  import { Button } from "@dbtablesketch/ui/components/ui/button/index.js";

  import { editorMessages } from "#lib/i18n/editor-messages.ts";
  import type { VersionSummary } from "#lib/storage/version-storage.ts";

  import { tabStopIndex, type ActiveVersion } from "./version-list-keys.ts";
  import VersionRow from "./version-row.svelte";

  type Props = {
    versions?: VersionSummary[];
    isLoading?: boolean;
    /** Why the versions could not be read, in words. */
    problem?: string | null;
    /**
     * Why the diagram is read-only here, in words: Tag a version, Restore and Delete version are
     * then disabled and the tab says why. Null when it can be changed.
     */
    readOnlyReason?: string | null;
    /** The versions known to be a newer app's: their Restore is disabled and says so (VH-04.4). */
    newerVersionIds?: readonly string[];
    onTag?: () => void;
    onOpenPreview?: (version: VersionSummary) => void;
    onRestore?: (version: VersionSummary) => void;
    onCompare?: (version: VersionSummary) => void;
    onDelete?: (version: VersionSummary) => void;
  };

  let {
    versions = [],
    isLoading = false,
    problem = null,
    readOnlyReason = null,
    newerVersionIds,
    onTag,
    onOpenPreview,
    onRestore,
    onCompare,
    onDelete,
  }: Props = $props();
  const labels = editorMessages.versionHistory;

  let activeVersion = $state<ActiveVersion | null>(null);
  const tabStop = $derived(
    tabStopIndex(
      versions.map((version) => version.id),
      activeVersion,
    ),
  );

  function focusVersionAt(index: number) {
    const version = versions[index];
    if (version) {
      document.getElementById(`version-row-${version.id}`)?.focus();
    }
  }
</script>

{#snippet tagButton()}
  {#if onTag}
    <Button
      variant="outline"
      size="sm"
      disabled={readOnlyReason !== null}
      onclick={onTag}
      data-version-tab-stop={versions.length === 0 ? "" : undefined}
    >
      <TagIcon aria-hidden="true" class="size-3.5" />
      {labels.tagVersion}
    </Button>
  {/if}
{/snippet}

{#snippet readOnlyNote()}
  {#if readOnlyReason !== null}
    <p class="text-xs wrap-anywhere text-muted-foreground" data-history-read-only>
      {readOnlyReason}
    </p>
  {/if}
{/snippet}

{#if versions.length > 0}
  <div class="flex h-full flex-col">
    {#if onTag}
      <div class="flex shrink-0 flex-col items-start gap-1.5 border-b p-2">
        {@render tagButton()}
        {@render readOnlyNote()}
      </div>
    {/if}
    {#if problem !== null}
      <p role="alert" class="shrink-0 px-3 pt-2 text-sm wrap-anywhere text-destructive">
        {problem}
      </p>
    {/if}
    <ul
      aria-label={labels.versions}
      class="flex min-h-0 flex-1 flex-col gap-0.5 overflow-y-auto p-2"
    >
      {#each versions as version, index (version.id)}
        <VersionRow
          {version}
          {index}
          versionCount={versions.length}
          isTabStop={index === tabStop}
          onActivate={() => (activeVersion = { id: version.id, index })}
          onMoveTo={focusVersionAt}
          isReadOnly={readOnlyReason !== null}
          isFromNewerApp={newerVersionIds?.includes(version.id) ?? false}
          {onOpenPreview}
          {onRestore}
          {onCompare}
          {onDelete}
        />
      {/each}
    </ul>
  </div>
{:else}
  <div class="flex h-full flex-col items-center justify-center gap-2 p-6 text-center">
    <HistoryIcon aria-hidden="true" class="size-6 text-muted-foreground" />
    {#if problem !== null}
      <p role="alert" class="text-sm wrap-anywhere text-destructive">{problem}</p>
    {:else if isLoading}
      <p role="status" class="text-sm text-muted-foreground">{labels.loading}</p>
    {:else}
      <p class="text-sm text-muted-foreground">{labels.noVersions}</p>
      {@render tagButton()}
      {@render readOnlyNote()}
    {/if}
  </div>
{/if}
