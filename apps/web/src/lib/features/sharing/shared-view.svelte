<script lang="ts">
  // The shared view of a public diagram (SH-01.5): its name and the read-only canvas in a core
  // session of its own, kept up to date with the owner's saves (SH-03.6). It has no menus, toolbar,
  // Share or save state, keeps nothing in this browser and changes nothing on the server. Open in
  // editor is there for the owner only (SH-01.6), and asked for once the diagram shows.
  import { Button } from "@dbtablesketch/ui/components/ui/button/index.js";

  import ReadOnlyCanvas from "#lib/features/shell/read-only-canvas.svelte";
  import { sharingMessages } from "#lib/i18n/sharing-messages.ts";
  import { useDiagramPlace } from "#lib/storage/storage-context.ts";

  import SharedDiagramPage from "./shared-diagram-page.svelte";
  import { SharedDiagramSession, type ReadSharedDiagram } from "./shared-diagram-session.svelte.ts";
  import SharedTablePanel from "./shared-table-panel.svelte";

  type Props = {
    readDiagram: ReadSharedDiagram;
    /** Whether the visitor owns the diagram. */
    isOwnDiagram: (diagramId: string) => Promise<boolean>;
  };

  let { readDiagram, isOwnDiagram }: Props = $props();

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
</script>

<SharedDiagramPage {opened}>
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
      {#if editorAddress !== null}
        <Button variant="outline" size="sm" href={editorAddress}>
          {sharingMessages.openInEditor}
        </Button>
      {/if}
    </header>
    <main class="flex min-h-0 min-w-0 flex-1 max-sm:flex-col">
      <ReadOnlyCanvas bind:this={opened.canvas} {session}>
        {#snippet beside()}<SharedTablePanel {session} />{/snippet}
      </ReadOnlyCanvas>
    </main>
  </div>
</SharedDiagramPage>
