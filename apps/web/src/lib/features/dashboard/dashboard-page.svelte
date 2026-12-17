<script lang="ts">
  // The server dashboard's list (DM-01): the signed-in user's diagrams from one list request, as
  // a grid of cards under the view and sort row (DM-10.3, DM-01.2), the first-use state when there
  // are none (DM-01.4), and the reason with Try again when the list cannot be read. The page
  // provides the state (provideDashboardState) and sets the view from the URL. A card's Delete asks
  // first and takes the card off only once the server has deleted the diagram (DM-01.5). Its Edit
  // saves the name and description and puts the changed card in place without a reload (DM-08.1).
  import TriangleAlertIcon from "@lucide/svelte/icons/triangle-alert";
  import { onMount } from "svelte";

  import { Button } from "@dbtablesketch/ui/components/ui/button/index.js";
  import { toast } from "@dbtablesketch/ui/components/ui/sonner/index.js";
  import * as Tooltip from "@dbtablesketch/ui/components/ui/tooltip/index.js";

  import DeleteDiagramDialog from "#lib/features/diagrams/delete-diagram-dialog.svelte";
  import { describeStorageProblem } from "#lib/features/diagrams/save-places.ts";
  import { messages } from "#lib/i18n/en.ts";
  import type { CoreSession } from "#lib/state/core-session.svelte.ts";
  import type { DashboardDiagram } from "#lib/storage/server-storage.ts";
  import { storageProblemOf } from "#lib/storage/storage-adapter.ts";

  import DashboardFirstUse from "./dashboard-first-use.svelte";
  import { useDashboardState } from "./dashboard-state.svelte.ts";
  import DashboardToolbar from "./dashboard-toolbar.svelte";
  import DiagramCard from "./diagram-card.svelte";
  import type { DiagramDetailsStorage } from "./edit-diagram-details.ts";

  type Props = {
    onNewDiagram: () => void;
    onImport: () => void;
    /** The server's storage, which Edit loads the diagram from and saves it to. */
    storage: DiagramDetailsStorage;
    /** Starts a core session on a new core worker, for Edit's change. */
    startSession: () => Promise<CoreSession>;
  };

  let { onNewDiagram, onImport, storage, startSession }: Props = $props();

  const dashboard = useDashboardState();
  let now = $state(new Date());
  let diagramToDelete = $state<DashboardDiagram | null>(null);
  let diagramToEdit = $state<DashboardDiagram | null>(null);
  // Edit's dialog and save load the first time Edit is chosen, so they stay out of the start
  // page's first load (PF-03.1).
  let EditDiagramDialog = $state<typeof import("./edit-diagram-dialog.svelte").default | null>(
    null,
  );

  async function startEdit(diagram: DashboardDiagram) {
    EditDiagramDialog ??= (await import("./edit-diagram-dialog.svelte")).default;
    diagramToEdit = diagram;
  }

  /** Saves Edit's name and description; throws the storage's error for the dialog to show. */
  async function saveDiagramDetails(diagramName: string, description: string) {
    if (!diagramToEdit) {
      return;
    }
    const { editDiagramDetails } = await import("./edit-diagram-details.ts");
    const updated = await editDiagramDetails({
      storage,
      startSession,
      diagram: diagramToEdit,
      diagramName,
      description,
    });
    dashboard.replace(updated);
    diagramToEdit = null;
  }

  async function deleteDiagram(diagram: DashboardDiagram) {
    try {
      await dashboard.remove(diagram.id);
      diagramToDelete = null;
      toast.success(messages.diagramDeleted(diagram.name));
    } catch (error) {
      // The state takes a card off only after the server deletes it, so the card is still there.
      diagramToDelete = null;
      toast.error(messages.dashboard.deleteFailed, {
        description: describeStorageProblem(storageProblemOf(error), true),
      });
    }
  }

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
      <!-- One provider for every card's name and description tooltips (DM-08.4, DM-08.5). -->
      <Tooltip.Provider>
        <ul
          class="grid gap-4 sm:grid-cols-2 lg:grid-cols-3"
          aria-label={messages.dashboard.yourDiagrams}
          data-dashboard-grid
        >
          {#each dashboard.shownDiagrams as diagram (diagram.id)}
            <li>
              <DiagramCard
                {diagram}
                {now}
                onDelete={(chosen) => (diagramToDelete = chosen)}
                onEdit={(chosen) => void startEdit(chosen)}
              />
            </li>
          {/each}
        </ul>
      </Tooltip.Provider>
    {/if}
  </div>
{/if}

<DeleteDiagramDialog
  diagram={diagramToDelete}
  description={messages.dashboard.deleteDescription}
  onClose={() => (diagramToDelete = null)}
  onDelete={deleteDiagram}
/>

{#if EditDiagramDialog}
  <EditDiagramDialog
    diagram={diagramToEdit}
    onClose={() => (diagramToEdit = null)}
    onSave={saveDiagramDetails}
  />
{/if}
