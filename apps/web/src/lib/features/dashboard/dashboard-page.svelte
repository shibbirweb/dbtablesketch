<script lang="ts">
  // The server dashboard's list (DM-01): the signed-in user's diagrams from one list request, as
  // a grid of cards under the view and sort row (DM-10.3, DM-01.2), the first-use state when there
  // are none (DM-01.4), and the reason with Try again when the list cannot be read. The page
  // provides the state (provideDashboardState) and sets the view from the URL. A card's Delete asks
  // first and takes the card off only once the server has deleted the diagram (DM-01.5). Its Edit
  // saves the name and description and puts the changed card in place without a reload (DM-08.1).
  // Its Make a copy makes "Copy of <name>" on the server and shows its card, or adds the diagram
  // into another of the user's diagrams; the page stays (DM-11.4, DM-11.6). With many diagrams the
  // grid draws only the card rows in view and one more on each side (DM-01.8,
  // dashboard-grid-window.ts); the window scrolls, so the grid follows the window's scroll.
  import TriangleAlertIcon from "@lucide/svelte/icons/triangle-alert";
  import { onDestroy, onMount, untrack } from "svelte";

  import { Button } from "@dbtablesketch/ui/components/ui/button/index.js";
  import { toast } from "@dbtablesketch/ui/components/ui/sonner/index.js";
  import * as Tooltip from "@dbtablesketch/ui/components/ui/tooltip/index.js";

  import DeleteDiagramDialog from "#lib/features/diagrams/delete-diagram-dialog.svelte";
  import type { MakeCopyChoice } from "#lib/features/diagrams/make-copy-dialog.svelte";
  import type { SavedDiagramChoice } from "#lib/features/diagrams/saved-diagrams-dialog.svelte";
  import { describeStorageProblem } from "#lib/features/diagrams/save-places.ts";
  import { messages } from "#lib/i18n/en.ts";
  import type { CoreSession } from "#lib/state/core-session.svelte.ts";
  import type { DashboardDiagram } from "#lib/storage/server-storage.ts";
  import { StorageError, storageProblemOf } from "#lib/storage/storage-adapter.ts";

  import type { DashboardCopyStorage } from "./copy-dashboard-diagram.ts";
  import DashboardFirstUse from "./dashboard-first-use.svelte";
  import {
    cardRowOffsets,
    cardRows,
    columnsFor,
    dashboardGridWindow,
    estimatedRowHeight,
  } from "./dashboard-grid-window.ts";
  import { useDashboardState } from "./dashboard-state.svelte.ts";
  import DashboardToolbar from "./dashboard-toolbar.svelte";
  import DiagramCard from "./diagram-card.svelte";
  import type { DiagramDetailsStorage } from "./edit-diagram-details.ts";

  type Props = {
    onNewDiagram: () => void;
    onImport: () => void;
    /** The server's storage, which Edit and Make a copy load diagrams from and save them to. */
    storage: DiagramDetailsStorage & DashboardCopyStorage;
    /** Starts a core session on a new core worker, for Edit's change and Make a copy. */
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

  // Make a copy's dialog and copy functions load the first time Make a copy is chosen, as Edit's do.
  let MakeCopyDialog = $state<
    typeof import("#lib/features/diagrams/make-copy-dialog.svelte").default | null
  >(null);
  let diagramToCopy = $state<DashboardDiagram | null>(null);
  let isMakeCopyOpen = $state(false);
  // Every diagram of the user can take the copy, not only the ones the view shows.
  const copyTargets: SavedDiagramChoice[] = $derived(
    dashboard.diagrams.map((diagram) => ({
      id: diagram.id,
      name: diagram.name,
      dialect: diagram.dialect,
      tableCount: diagram.tableCount,
      savedAt: diagram.editedAt,
      linkedFileName: null,
    })),
  );

  // The virtual grid (DM-01.8). The part of the grid in view, from the grid's top, and the
  // columns, followed on scroll and resize. Until the grid is first read the view is empty, so the
  // first render draws only the first two rows, which are in view or next to it at the top, and
  // never starts thumbnails for cards the window then takes off.
  let gridElement = $state<HTMLUListElement | null>(null);
  let columns = $state(3);
  let gridWidth = $state(976);
  let viewTop = $state(0);
  let viewHeight = $state(0);
  /**
   * Measured row heights by row index, each with the row it was measured for (its columns and
   * diagrams), so a row that changed is estimated again until drawn. `heightsVersion` says when
   * they changed.
   */
  // Not reactive itself: `heightsVersion` is.
  // eslint-disable-next-line svelte/prefer-svelte-reactivity
  const measuredRows = new Map<number, { rowKey: string; height: number }>();
  let heightsVersion = $state(0);

  const rows = $derived(cardRows(dashboard.shownDiagrams, columns));
  const rowKeys = $derived(
    rows.map((row) => `${columns}:${row.map((diagram) => diagram.id).join(" ")}`),
  );
  const offsets = $derived.by(() => {
    void heightsVersion;
    const heights: (number | undefined)[] = rowKeys.map((rowKey, rowIndex) => {
      const measured = measuredRows.get(rowIndex);
      return measured && measured.rowKey === rowKey ? measured.height : undefined;
    });
    const measuredHeights = heights.filter((height) => height !== undefined);
    // Rows not drawn yet take the average measured row, else the estimate of a card without a
    // description.
    const typicalHeight =
      measuredHeights.length > 0
        ? measuredHeights.reduce((total, height) => total + height, 0) / measuredHeights.length
        : estimatedRowHeight(gridWidth, columns);
    return cardRowOffsets(rows.length, (rowIndex) => heights[rowIndex] ?? typicalHeight);
  });
  const gridWindow = $derived(
    dashboardGridWindow({
      offsets,
      cardCount: dashboard.shownDiagrams.length,
      viewTop,
      viewHeight,
    }),
  );
  const firstDrawnPosition = $derived(gridWindow.startRow * columns);
  const drawnDiagrams = $derived(
    dashboard.shownDiagrams.slice(firstDrawnPosition, gridWindow.endRow * columns),
  );

  /** Reads the part of the grid in view and its columns. */
  function followWindow() {
    if (!gridElement) {
      return;
    }
    const gridBox = gridElement.getBoundingClientRect();
    columns = columnsFor(window.innerWidth);
    if (gridBox.width > 0) {
      gridWidth = gridBox.width;
    }
    viewTop = Math.max(0, -gridBox.top);
    viewHeight = Math.max(0, window.innerHeight - Math.max(0, gridBox.top));
  }

  /** Keeps a drawn card's row height; the cards of one row share it. True when it changed. */
  function measureRow(item: Element): boolean {
    const rowIndex = Number((item as HTMLElement).dataset.rowIndex);
    const rowKey = rowKeys[rowIndex];
    const height = item.getBoundingClientRect().height;
    // A card being taken off, or a page not laid out, measures nothing to keep.
    if (rowKey === undefined || height === 0) {
      return false;
    }
    const known = measuredRows.get(rowIndex);
    if (known && known.rowKey === rowKey && Math.abs(known.height - height) < 0.5) {
      return false;
    }
    measuredRows.set(rowIndex, { rowKey, height });
    return true;
  }

  const cardObserver =
    typeof ResizeObserver === "undefined"
      ? null
      : new ResizeObserver((entries) => {
          let hasChanged = false;
          for (const entry of entries) {
            if (entry.target === gridElement) {
              followWindow();
            } else if (measureRow(entry.target)) {
              hasChanged = true;
            }
          }
          if (hasChanged) {
            heightsVersion += 1;
          }
        });

  onDestroy(() => cardObserver?.disconnect());

  /** Measures a drawn card (an attachment), so the rows not drawn keep the right space. */
  function measured(element: HTMLElement) {
    cardObserver?.observe(element);
    return () => cardObserver?.unobserve(element);
  }

  $effect(() => {
    if (gridElement) {
      const observedGrid = gridElement;
      untrack(followWindow);
      cardObserver?.observe(observedGrid);
      return () => cardObserver?.unobserve(observedGrid);
    }
  });

  // A card that moved to another row (a new sort, a card added or taken off) keeps its size, so
  // the observer stays quiet: measure the drawn rows again after each change.
  $effect(() => {
    void drawnDiagrams;
    void rowKeys;
    untrack(() => {
      if (!gridElement) {
        return;
      }
      let hasChanged = false;
      for (const item of gridElement.children) {
        hasChanged = measureRow(item) || hasChanged;
      }
      if (hasChanged) {
        heightsVersion += 1;
      }
    });
  });

  /**
   * A card's link, star or menu button that gets keyboard focus scrolls into view, so Tab past the
   * last row drawn draws the next one.
   */
  function revealFocusedCard(event: FocusEvent) {
    if (event.target instanceof HTMLElement && event.target.matches(":focus-visible")) {
      event.target.scrollIntoView({ block: "nearest" });
    }
  }

  async function startMakeCopy(diagram: DashboardDiagram) {
    MakeCopyDialog ??= (await import("#lib/features/diagrams/make-copy-dialog.svelte")).default;
    diagramToCopy = diagram;
    isMakeCopyOpen = true;
  }

  /** Makes the copy or adds into the chosen diagram; the cards change only once the server saved. */
  async function makeCopy(diagram: DashboardDiagram, choice: MakeCopyChoice) {
    try {
      const { copyIntoDashboardDiagram, makeDashboardCopy } =
        await import("./copy-dashboard-diagram.ts");
      if (choice.target === "new") {
        dashboard.add(await makeDashboardCopy({ storage, startSession, diagram }));
        toast.success(messages.makeCopy.madeOnServer);
        return;
      }
      const target = dashboard.diagrams.find((current) => current.id === choice.diagramId);
      if (!target) {
        throw new StorageError("not_found", "The chosen diagram is no longer listed.");
      }
      // Snapping as this browser remembers it from the editor; loaded here, since the start page
      // needs none of the editor's layout.
      const { LayoutState } = await import("#lib/state/layout-state.svelte.ts");
      dashboard.replace(
        await copyIntoDashboardDiagram({
          storage,
          startSession,
          diagram,
          target,
          onConflict: choice.onConflict,
          gridStep: new LayoutState().gridStep,
        }),
      );
      toast.success(messages.makeCopyDialog.addedTo(target.name));
    } catch (error) {
      toast.error(messages.makeCopy.notMade, {
        description:
          error instanceof StorageError
            ? describeStorageProblem(error.problem, true)
            : (error as Error).message,
      });
    }
  }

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
        <!-- The rows not drawn are the grid's padding; overflow-anchor stays off so the browser
             never moves the scroll when the drawn rows change (DM-01.8). -->
        <ul
          bind:this={gridElement}
          class="grid gap-4 [overflow-anchor:none] sm:grid-cols-2 lg:grid-cols-3"
          style:padding-top="{gridWindow.spaceAbove}px"
          style:padding-bottom="{gridWindow.spaceBelow}px"
          aria-label={messages.dashboard.yourDiagrams}
          data-dashboard-grid
          onfocusin={revealFocusedCard}
        >
          {#each drawnDiagrams as diagram, drawnPosition (diagram.id)}
            {@const position = firstDrawnPosition + drawnPosition}
            <li
              aria-setsize={dashboard.shownDiagrams.length}
              aria-posinset={position + 1}
              data-row-index={Math.floor(position / columns)}
              {@attach measured}
            >
              <DiagramCard
                {diagram}
                {now}
                onDelete={(chosen) => (diagramToDelete = chosen)}
                onEdit={(chosen) => void startEdit(chosen)}
                onMakeCopy={(chosen) => void startMakeCopy(chosen)}
              />
            </li>
          {/each}
        </ul>
      </Tooltip.Provider>
    {/if}
  </div>
{/if}

<svelte:window onscroll={followWindow} onresize={followWindow} />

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

{#if MakeCopyDialog && diagramToCopy}
  {@const copySource = diagramToCopy}
  <MakeCopyDialog
    isOpen={isMakeCopyOpen}
    onOpenChange={(isOpen) => (isMakeCopyOpen = isOpen)}
    diagramName={copySource.name}
    diagrams={copyTargets}
    currentDiagramId={copySource.id}
    onMakeCopy={(choice) => {
      isMakeCopyOpen = false;
      void makeCopy(copySource, choice);
    }}
  />
{/if}
