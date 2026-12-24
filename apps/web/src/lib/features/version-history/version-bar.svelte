<script lang="ts">
  // The bar above a version's canvas (VH-03.1): which version it is, Restore and Compare with
  // current, which go to the editor, since only the editor holds the open diagram and saves it (D5
  // of the version history plan). A version of a newer app cannot be restored and says so (VH-04.4).
  // On a shared diagram's version there is no Restore, and Compare goes to the shared view (VH-06.3).
  import HistoryIcon from "@lucide/svelte/icons/history";

  import { Button } from "@dbtablesketch/ui/components/ui/button/index.js";

  import ViewSwitch from "#lib/features/shell/view-switch.svelte";
  import { editorMessages } from "#lib/i18n/editor-messages.ts";
  import type { LayoutState } from "#lib/state/layout-state.svelte.ts";
  import type { VersionSummary } from "#lib/storage/version-storage.ts";

  import { describeTaggedTime } from "./version-time.ts";

  type Props = {
    version: VersionSummary;
    /** The editor's address that asks whether to restore the version; null for no Restore. */
    restoreAddress: string | null;
    /** The address that compares the version with the diagram as it is now. */
    compareAddress: string;
    isFromNewerApp: boolean;
    /** Holds the shown view, canvas or code (CM-02.4). */
    layout: Pick<LayoutState, "shownView" | "setView">;
  };

  let { version, restoreAddress, compareAddress, isFromNewerApp, layout }: Props = $props();
  const labels = editorMessages.versionHistory;
</script>

<header
  data-editor-region="version-bar"
  aria-label={labels.versionBar}
  class="flex shrink-0 flex-wrap items-center gap-x-3 gap-y-1.5 border-b bg-card px-3 py-1.5 focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-ring"
>
  <HistoryIcon aria-hidden="true" class="size-4 shrink-0 text-muted-foreground" />
  <h1 class="min-w-0 flex-1 text-sm font-medium wrap-anywhere" data-testid="version-title">
    {labels.versionTitle(version.name, describeTaggedTime(version.taggedAt))}
  </h1>
  <ViewSwitch {layout} />
  <Button variant="outline" size="sm" href={compareAddress}>{labels.compareWithCurrent}</Button>
  {#if isFromNewerApp}
    <p id="newer-version-reason" class="text-sm text-muted-foreground">{labels.newerVersion}</p>
  {/if}
  {#if restoreAddress !== null && isFromNewerApp}
    <Button size="sm" disabled aria-describedby="newer-version-reason">{labels.restore}</Button>
  {:else if restoreAddress !== null}
    <Button size="sm" href={restoreAddress}>{labels.restore}</Button>
  {/if}
</header>
