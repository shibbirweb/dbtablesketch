<script lang="ts">
  // The shared view of a public diagram (SH-01.5): its name and the read-only canvas in a core
  // session of its own, kept up to date with the owner's saves (SH-03.6). It has no menus, toolbar,
  // Share or save state, keeps nothing in this browser and changes nothing on the server. Open in
  // editor is there for the owner only (SH-01.6), and asked for once the diagram shows. History
  // lists the versions (VH-06.1), and compare mode takes the view's place while it is open (VH-06.3).
  import { onMount, tick } from "svelte";

  import { replaceState } from "$app/navigation";
  import { page } from "$app/state";
  import type { ResolvedPathname } from "$app/types";

  import { Button } from "@dbtablesketch/ui/components/ui/button/index.js";
  import { toast } from "@dbtablesketch/ui/components/ui/sonner/index.js";

  import ReadOnlyCanvas from "#lib/features/shell/read-only-canvas.svelte";
  import { followShowOnCanvas } from "#lib/features/shell/show-on-canvas.svelte.ts";
  import type { CompareSide } from "#lib/features/version-history/compare/compare-side.ts";
  import { compareSearchParameter } from "#lib/features/version-history/version-addresses.ts";
  import { sharingMessages } from "#lib/i18n/sharing-messages.ts";
  import type { Viewport } from "#lib/state/viewport-state.svelte.ts";
  import { useDiagramPlace } from "#lib/storage/storage-context.ts";

  import { loadSharedCompareMode, loadSharedHistory } from "./load-shared-history.ts";
  import SharedDiagramPage from "./shared-diagram-page.svelte";
  import { SharedDiagramSession, type ReadSharedDiagram } from "./shared-diagram-session.svelte.ts";
  import SharedTablePanel from "./shared-table-panel.svelte";
  import { SharedVersions, type SharedVersionsSource } from "./shared-versions.svelte.ts";

  type Props = {
    readDiagram: ReadSharedDiagram;
    /** Whether the visitor owns the diagram. */
    isOwnDiagram: (diagramId: string) => Promise<boolean>;
    versions: SharedVersionsSource;
    /** The shared docs (DC-06.1). */
    docsAddress: ResolvedPathname;
  };

  let { readDiagram, isOwnDiagram, versions, docsAddress }: Props = $props();

  const place = useDiagramPlace();
  const opened = new SharedDiagramSession((entityTag) => readDiagram(entityTag));
  const { session } = opened;

  let editorAddress = $state<ReturnType<typeof place.diagramPath> | null>(null);

  const shown = $derived(opened.diagram.state);
  const shownDiagramId = $derived(shown.kind === "shown" ? shown.diagramId : null);
  $effect(() => {
    const diagramId = shownDiagramId;
    if (diagramId === null) {
      return;
    }
    let isOutdated = false;
    void isOwnDiagram(diagramId).then((isOwn) => {
      if (!isOutdated) {
        editorAddress = isOwn ? place.diagramPath(diagramId) : null;
      }
    });
    return () => {
      isOutdated = true;
    };
  });

  // --- History (VH-06.1) ---

  // svelte-ignore state_referenced_locally
  const shared = new SharedVersions(versions);
  let SharedHistory = $state.raw<Awaited<ReturnType<typeof loadSharedHistory>>["default"] | null>(
    null,
  );
  let isHistoryOpen = $state(false);
  let historyButton = $state<HTMLElement | null>(null);

  async function openHistory(): Promise<void> {
    isHistoryOpen = true;
    void shared.load();
    try {
      SharedHistory ??= (await loadSharedHistory()).default;
    } catch {
      isHistoryOpen = false;
      toast.error(sharingMessages.unreachable);
    }
  }

  function closeHistory(): void {
    isHistoryOpen = false;
    historyButton?.focus();
  }

  // --- Compare with current (VH-06.3) ---

  type ComparedVersion = {
    id: string;
    CompareMode: Awaited<ReturnType<typeof loadSharedCompareMode>>["default"];
  };
  let compared = $state.raw<ComparedVersion | null>(null);
  /** Where the canvas looked, for when it is drawn again after compare mode. */
  let viewBefore = $state.raw<Viewport | null>(null);
  let canvas = $state<ReadOnlyCanvas | null>(null);
  $effect(() => {
    opened.canvas = canvas;
  });
  let isClosed = false;

  // Show on canvas in the shared docs (DC-07.3) selects the table, or the column, and centers it.
  followShowOnCanvas({
    isReady: () => canvas !== null,
    show: ({ tableId, columnId }) =>
      canvas?.locate({ objectIds: [tableId], columnId: columnId ?? undefined }),
  });

  async function compareWithCurrent(versionId: string): Promise<void> {
    try {
      const [{ default: CompareMode }] = await Promise.all([
        loadSharedCompareMode(),
        // From a version's page the list was never asked for.
        shared.versions.length === 0 ? shared.load() : undefined,
      ]);
      if (isClosed) {
        return;
      }
      if (!shared.versions.some(({ id }) => id === versionId)) {
        toast.error(shared.problem ?? sharingMessages.versionNotSharedTitle);
        return;
      }
      viewBefore = canvas?.currentView() ?? null;
      compared = { id: versionId, CompareMode };
    } catch {
      toast.error(sharingMessages.unreachable);
    }
  }

  /** The current diagram is the one the server holds now, read again for each comparison. */
  async function readSide(side: CompareSide): Promise<ArrayBuffer | string> {
    if (side.kind === "version") {
      const version = await versions.read(side.versionId);
      return version?.bytes ?? sharingMessages.versionNotSharedTitle;
    }
    const answer = await readDiagram(null);
    return answer.kind === "diagram" ? answer.bytes : sharingMessages.notShared;
  }

  async function exitCompare(): Promise<void> {
    const versionId = compared?.id;
    compared = null;
    await tick();
    (document.getElementById(`version-row-${versionId}`) ?? historyButton)?.focus();
  }

  /** From a version's page; taken off the address, so a reload shows the diagram. */
  async function compareRequestedVersion(versionId: string): Promise<void> {
    await compareWithCurrent(versionId);
    if (!isClosed) {
      const address = new URL(page.url.href);
      address.searchParams.delete(compareSearchParameter);
      // eslint-disable-next-line svelte/no-navigation-without-resolve -- this page's own address, already resolved
      replaceState(address, page.state);
    }
  }

  onMount(() => {
    const requestedVersionId = page.url.searchParams.get(compareSearchParameter);
    if (requestedVersionId !== null) {
      void compareRequestedVersion(requestedVersionId);
    }
    return () => {
      isClosed = true;
    };
  });
</script>

<SharedDiagramPage {opened}>
  {#if compared}
    <compared.CompareMode
      versions={shared.versions}
      startSides={{
        base: { kind: "version", versionId: compared.id },
        other: { kind: "current" },
      }}
      {readSide}
      onExit={() => void exitCompare()}
    />
  {:else}
    <div class="flex h-dvh flex-col overflow-hidden">
      <header
        data-editor-region="shared-diagram-bar"
        aria-label={sharingMessages.bar}
        class="flex min-h-11 shrink-0 flex-wrap items-center gap-x-3 gap-y-1.5 border-b bg-card px-3 py-1.5 focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-ring"
      >
        <h1 class="min-w-0 text-sm font-medium wrap-anywhere" data-testid="shared-diagram-name">
          {session.diagramName}
        </h1>
        <p class="mr-auto text-sm text-muted-foreground">{sharingMessages.viewOnly}</p>
        {#if session.isReadOnly}
          <p class="text-sm text-muted-foreground">{sharingMessages.savedByNewerApp}</p>
        {/if}
        <Button variant="outline" size="sm" href={docsAddress}>{sharingMessages.docs}</Button>
        <Button
          bind:ref={historyButton}
          variant="outline"
          size="sm"
          aria-expanded={isHistoryOpen}
          onclick={() => (isHistoryOpen ? closeHistory() : void openHistory())}
        >
          {sharingMessages.history}
        </Button>
        {#if editorAddress !== null}
          <Button variant="outline" size="sm" href={editorAddress}>
            {sharingMessages.openInEditor}
          </Button>
        {/if}
      </header>
      <main class="flex min-h-0 min-w-0 flex-1 max-sm:flex-col">
        <ReadOnlyCanvas bind:this={canvas} {session} startView={viewBefore}>
          {#snippet beside()}
            <!-- A phone has room for one of the two. -->
            <div class="contents {isHistoryOpen ? 'max-sm:hidden' : ''}">
              <SharedTablePanel {session} />
            </div>
            {#if isHistoryOpen && SharedHistory}
              <SharedHistory
                {shared}
                onCompare={(versionId) => void compareWithCurrent(versionId)}
                onClose={closeHistory}
              />
            {/if}
          {/snippet}
        </ReadOnlyCanvas>
      </main>
    </div>
  {/if}
</SharedDiagramPage>
