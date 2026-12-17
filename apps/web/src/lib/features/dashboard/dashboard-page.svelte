<script lang="ts">
  // The server dashboard's list (DM-01): the signed-in user's diagrams from one list request, as
  // a grid of cards under the view and sort row (DM-10.3, DM-01.2), the first-use state when there
  // are none (DM-01.4), and the reason with Try again when the list cannot be read. The page
  // provides the state (provideDashboardState) and sets the view from the URL.
  import TriangleAlertIcon from "@lucide/svelte/icons/triangle-alert";
  import { onMount } from "svelte";

  import { Button } from "@dbtablesketch/ui/components/ui/button/index.js";

  import { describeStorageProblem } from "#lib/features/diagrams/save-places.ts";
  import { messages } from "#lib/i18n/en.ts";

  import DashboardFirstUse from "./dashboard-first-use.svelte";
  import { useDashboardState } from "./dashboard-state.svelte.ts";
  import DashboardToolbar from "./dashboard-toolbar.svelte";
  import DiagramCard from "./diagram-card.svelte";

  type Props = {
    onNewDiagram: () => void;
    onImport: () => void;
  };

  let { onNewDiagram, onImport }: Props = $props();

  const dashboard = useDashboardState();
  let now = $state(new Date());

  onMount(() => {
    void dashboard.loadOnce();
    // Keeps "Edited 5 minutes ago" current while the page stays open.
    const clock = setInterval(() => (now = new Date()), 30_000);
    return () => clearInterval(clock);
  });
</script>

{#if dashboard.status === "loading"}
  <p class="text-sm text-muted-foreground" role="status">{messages.dashboard.loading}</p>
{:else if dashboard.status === "failed"}
  <div
    class="flex gap-3 rounded-lg border border-destructive/40 bg-card p-4"
    role="alert"
    data-testid="storage-problem"
  >
    <TriangleAlertIcon aria-hidden="true" class="mt-0.5 size-4 shrink-0 text-destructive" />
    <div>
      <p class="font-medium">{messages.dashboard.loadFailedTitle}</p>
      <p class="mt-1 text-sm text-muted-foreground">
        {describeStorageProblem(dashboard.problem ?? "failed", true)}
      </p>
      <Button class="mt-3" variant="outline" size="sm" onclick={() => void dashboard.load()}>
        {messages.dashboard.tryAgain}
      </Button>
    </div>
  </div>
{:else if dashboard.diagrams.length === 0}
  <DashboardFirstUse {onNewDiagram} {onImport} />
{:else}
  <div class="flex flex-col gap-4">
    <DashboardToolbar />
    {#if dashboard.view === "favorites" && dashboard.shownDiagrams.length === 0}
      <!-- Never the first-use state: this user has diagrams, just none starred (DM-10.3). -->
      <p class="text-sm text-muted-foreground" data-dashboard-no-favorites>
        {messages.dashboard.noFavorites}
      </p>
    {:else}
      <ul
        class="grid gap-4 sm:grid-cols-2 lg:grid-cols-3"
        aria-label={messages.dashboard.yourDiagrams}
        data-dashboard-grid
      >
        {#each dashboard.shownDiagrams as diagram (diagram.id)}
          <li><DiagramCard {diagram} {now} /></li>
        {/each}
      </ul>
    {/if}
  </div>
{/if}
