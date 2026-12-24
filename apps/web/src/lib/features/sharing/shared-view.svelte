<script lang="ts">
  // The shared view of a public diagram (SH-01.5): its name and the read-only canvas in a core
  // session of its own, kept up to date with the owner's saves (SH-03.6). It has no menus, toolbar,
  // Share or save state, keeps nothing in this browser and changes nothing on the server. Open in
  // editor is there for the owner only (SH-01.6), and asked for once the diagram shows.
  import { onMount } from "svelte";

  import { Button } from "@dbtablesketch/ui/components/ui/button/index.js";

  import { appVersion } from "#lib/app-info.ts";
  import { CoreRequestError, startCoreWorker } from "#lib/core";
  import ReadOnlyCanvas from "#lib/features/shell/read-only-canvas.svelte";
  import { messages } from "#lib/i18n/en.ts";
  import { sharingMessages } from "#lib/i18n/sharing-messages.ts";
  import type { SharedDiagramAnswer } from "#lib/server-api/sharing-client.ts";
  import { CoreSession } from "#lib/state/core-session.svelte.ts";
  import { useDiagramPlace } from "#lib/storage/storage-context.ts";

  import { SharedDiagram } from "./shared-diagram.svelte.ts";
  import SharedMessagePage from "./shared-message-page.svelte";
  import SharedTablePanel from "./shared-table-panel.svelte";

  type Props = {
    /** Reads the diagram from the server, or the design preview's sample. */
    readDiagram: (entityTag: string | null) => Promise<SharedDiagramAnswer>;
    /** Whether the visitor owns the diagram. */
    isOwnDiagram: (diagramId: string) => Promise<boolean>;
  };

  let { readDiagram, isOwnDiagram }: Props = $props();

  const place = useDiagramPlace();
  const session = new CoreSession(startCoreWorker());
  const started = session.start(appVersion);
  // Told by the first document that waits for it.
  started.catch(() => undefined);

  let canvas = $state<ReadOnlyCanvas | null>(null);
  let editorAddress = $state<ReturnType<typeof place.diagramPath> | null>(null);

  const sharedDiagram = new SharedDiagram({
    read: (entityTag) => readDiagram(entityTag),
    draw: drawDocument,
  });
  const shown = $derived(sharedDiagram.state);

  /** Opened anew rather than changed, so a page left open keeps no undo steps of every save. */
  async function drawDocument(bytes: ArrayBuffer): Promise<void> {
    await started;
    try {
      await session.open(bytes);
    } catch (error) {
      if (error instanceof CoreRequestError && error.code === "unsupported") {
        throw new Error(sharingMessages.tooNewToOpen, { cause: error });
      }
      throw error;
    }
    await canvas?.showReopenedDocument();
  }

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

  onMount(() => {
    sharedDiagram.open();
    return () => {
      sharedDiagram.close();
      session.close();
    };
  });

  const pageTitle = $derived.by(() => {
    if (shown.kind === "shown") {
      return session.diagramName;
    }
    return shown.kind === "not_shared" ? sharingMessages.notSharedPageTitle : sharingMessages.bar;
  });
</script>

<svelte:head>
  <title>{pageTitle} | {messages.appName}</title>
</svelte:head>

{#if shown.kind === "opening"}
  <main class="flex min-h-dvh items-center justify-center p-6">
    <p class="text-muted-foreground" role="status">{messages.editorStates.loading}</p>
  </main>
{:else if shown.kind === "not_shared"}
  <SharedMessagePage title={sharingMessages.notShared} />
{:else if shown.kind === "not_opened"}
  <SharedMessagePage
    title={sharingMessages.notOpenedTitle}
    text={`${shown.reason} ${sharingMessages.triedAgain}`}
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
      {#if editorAddress !== null}
        <Button variant="outline" size="sm" href={editorAddress}>
          {sharingMessages.openInEditor}
        </Button>
      {/if}
    </header>
    <main class="flex min-h-0 min-w-0 flex-1 max-sm:flex-col">
      <ReadOnlyCanvas bind:this={canvas} {session}>
        {#snippet beside()}<SharedTablePanel {session} />{/snippet}
      </ReadOnlyCanvas>
    </main>
  </div>
{/if}
