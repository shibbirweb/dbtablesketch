<script lang="ts">
  // The diagram list in static mode (11-ui-architecture.md, Routes; PG-08, PG-09): the diagrams
  // saved in this browser, the most recently saved first, with rename and delete (PG-08.2), Open
  // file and dropping a file (PG-09.1), New diagram with its dialect (DB-01.1), and in a build with
  // the design preview (vite.config.ts) its note and the sample diagram.
  import FileUpIcon from "@lucide/svelte/icons/file-up";
  import PlusIcon from "@lucide/svelte/icons/plus";
  import TriangleAlertIcon from "@lucide/svelte/icons/triangle-alert";
  import type { Dialect } from "@dbtablesketch/core-protocol";
  import { onMount } from "svelte";

  import { goto } from "$app/navigation";
  import { resolve } from "$app/paths";

  import { ThemeToggle } from "@dbtablesketch/ui/components/theme/index.js";
  import { Button } from "@dbtablesketch/ui/components/ui/button/index.js";
  import { toast } from "@dbtablesketch/ui/components/ui/sonner/index.js";

  import { appChannel, appVersion, sourceCodeUrl } from "#lib/app-info.ts";
  import AppLogo from "#lib/components/app-logo.svelte";
  import { startCoreWorker } from "#lib/core";
  import { createNewDiagram } from "#lib/features/diagrams/create-new-diagram.ts";
  import DeleteDiagramDialog from "#lib/features/diagrams/delete-diagram-dialog.svelte";
  import { provideDiagramListState } from "#lib/features/diagrams/diagram-list-state.svelte.ts";
  import FileDropTarget from "#lib/features/diagrams/file-drop-target.svelte";
  import NewDiagramDialog from "#lib/features/diagrams/new-diagram-dialog.svelte";
  import { openFileInEditor } from "#lib/features/diagrams/open-file-command.ts";
  import { useOpenedFileHandOff } from "#lib/features/diagrams/opened-files.ts";
  import RenameDiagramDialog from "#lib/features/diagrams/rename-diagram-dialog.svelte";
  import SampleDiagramCard from "#lib/features/diagrams/sample-diagram-card.svelte";
  import { sampleDiagrams } from "#lib/features/diagrams/sample-diagrams.ts";
  import SavedDiagramCard from "#lib/features/diagrams/saved-diagram-card.svelte";
  import { currentTimeIso } from "#lib/features/diagrams/saved-time.ts";
  import { messages } from "#lib/i18n/en.ts";
  import { CoreSession } from "#lib/state/core-session.svelte.ts";
  import type { OpenedFile } from "#lib/storage/file-storage.ts";
  import { storageProblemOf, type DiagramSummary } from "#lib/storage/storage-adapter.ts";
  import { useAppStorage } from "#lib/storage/storage-context.ts";

  const storage = useAppStorage();
  const handOff = useOpenedFileHandOff();
  const diagramList = provideDiagramListState(storage.diagrams, storage.fileLinks);

  let now = $state(new Date());
  let diagramToRename = $state<DiagramSummary | null>(null);
  let diagramToDelete = $state<DiagramSummary | null>(null);
  let isNewDiagramOpen = $state(false);

  /** Starts a short-lived core session, for a new diagram or an SQL file. */
  async function startSession(): Promise<CoreSession> {
    const session = new CoreSession(startCoreWorker());
    await session.start(appVersion);
    return session;
  }

  onMount(() => {
    void diagramList.load();
    // Keeps "saved 5 minutes ago" current while the page stays open.
    const clock = setInterval(() => (now = new Date()), 30_000);
    return () => clearInterval(clock);
  });

  async function createDiagram(diagramName: string, dialect: Dialect) {
    try {
      const diagramId = await createNewDiagram({
        diagramName,
        dialect,
        startSession,
        storage: storage.diagrams,
        now: currentTimeIso,
      });
      isNewDiagramOpen = false;
      await goto(resolve("/d/[id]", { id: diagramId }));
    } catch (error) {
      toast.error(messages.newDiagramDialog.notCreated, {
        description: (error as Error).message,
      });
    }
  }

  function openFile(file: OpenedFile | null) {
    void openFileInEditor(file, { handOff, startSession });
  }

  async function chooseFileToOpen() {
    try {
      openFile(await storage.files.chooseFile());
    } catch (error) {
      toast.error(messages.fileOpening.couldNotOpen, { description: (error as Error).message });
    }
  }

  async function renameDiagram(diagram: DiagramSummary, diagramName: string) {
    try {
      await diagramList.rename(diagram.id, diagramName);
      diagramToRename = null;
      toast.success(messages.diagramRenamed(diagramName.trim()));
    } catch (error) {
      toast.error(messages.renameFailed, {
        description: messages.storageProblems[storageProblemOf(error)],
      });
    }
  }

  async function deleteDiagram(diagram: DiagramSummary) {
    try {
      await diagramList.remove(diagram.id);
      diagramToDelete = null;
      toast.success(messages.diagramDeleted(diagram.name));
    } catch (error) {
      toast.error(messages.deleteFailed, {
        description: messages.storageProblems[storageProblemOf(error)],
      });
    }
  }
</script>

<svelte:head>
  <title>{messages.yourDiagrams} | {messages.appName}</title>
</svelte:head>

<div class="flex min-h-dvh flex-col">
  <header class="flex h-14 items-center gap-3 border-b bg-card px-4 sm:px-6">
    <AppLogo />
    <span class="font-semibold tracking-tight">{messages.appName}</span>
    <span
      class="hidden rounded-full border px-2 py-0.5 font-mono text-[11px] text-muted-foreground sm:inline"
      data-testid="app-version"
    >
      {messages.versionLabel(appVersion, appChannel)}
    </span>
    <div class="ml-auto flex items-center gap-2">
      <a
        class="hidden text-sm text-muted-foreground underline-offset-4 hover:text-foreground hover:underline sm:inline"
        href={sourceCodeUrl}
        rel="external noopener">{messages.sourceCode}</a
      >
      <ThemeToggle label={messages.toggleTheme} />
    </div>
  </header>

  <main class="relative flex-1">
    <div
      aria-hidden="true"
      class="blueprint-grid pointer-events-none absolute inset-x-0 top-0 h-72 [mask-image:linear-gradient(to_bottom,black,transparent)]"
    ></div>

    <div class="relative mx-auto w-full max-w-5xl px-4 py-10 sm:px-6 sm:py-14">
      {#if sampleDiagrams.length > 0}
        <p
          class="mb-6 inline-flex items-center gap-2 rounded-md border border-dashed border-blueprint/50 bg-card px-2.5 py-1 font-mono text-xs text-blueprint"
          data-testid="editor-coming-soon"
        >
          {messages.designPreviewNote}
        </p>
      {/if}

      <div class="flex flex-col gap-6 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 class="text-3xl font-semibold tracking-tight">{messages.yourDiagrams}</h1>
          <p class="mt-2 text-muted-foreground">{messages.diagramsStoredLocally}</p>
        </div>
        <div class="flex flex-wrap gap-2">
          <Button onclick={() => (isNewDiagramOpen = true)}>
            <PlusIcon aria-hidden="true" />{messages.newDiagram}
          </Button>
          <Button variant="outline" onclick={chooseFileToOpen}>
            <FileUpIcon aria-hidden="true" />{messages.openFile}
          </Button>
        </div>
      </div>
      <p class="mt-3 font-mono text-xs text-muted-foreground sm:text-right">
        {messages.dropFileHint}
      </p>

      <section class="mt-8" aria-labelledby="saved-diagrams-heading">
        <h2 id="saved-diagrams-heading" class="sr-only">{messages.yourDiagrams}</h2>
        {#if diagramList.status === "loading"}
          <p class="text-sm text-muted-foreground" role="status">{messages.loadingDiagrams}</p>
        {:else if diagramList.status === "failed"}
          <div
            class="flex gap-3 rounded-lg border border-destructive/40 bg-card p-4"
            role="alert"
            data-testid="storage-problem"
          >
            <TriangleAlertIcon aria-hidden="true" class="mt-0.5 size-4 shrink-0 text-destructive" />
            <div>
              <p class="font-medium">{messages.listProblemTitle}</p>
              <p class="mt-1 text-sm text-muted-foreground">
                {messages.storageProblems[diagramList.problem ?? "failed"]}
              </p>
            </div>
          </div>
        {:else if diagramList.diagrams.length === 0}
          <div class="rounded-lg border border-dashed bg-card/60 p-6 text-center">
            <p class="font-medium">{messages.noDiagramsYet}</p>
            <p class="mt-1 text-sm text-muted-foreground">{messages.noDiagramsHint}</p>
          </div>
        {:else}
          <ul class="grid gap-4 sm:grid-cols-2 lg:grid-cols-3" aria-label={messages.yourDiagrams}>
            {#each diagramList.diagrams as diagram (diagram.id)}
              <li>
                <SavedDiagramCard
                  {diagram}
                  {now}
                  linkedFile={diagramList.linkedFilePaths.get(diagram.id) ?? null}
                  onRename={(chosen) => (diagramToRename = chosen)}
                  onDelete={(chosen) => (diagramToDelete = chosen)}
                />
              </li>
            {/each}
          </ul>
        {/if}
      </section>

      {#if sampleDiagrams.length > 0}
        <section class="mt-12" aria-labelledby="design-previews-heading">
          <h2 id="design-previews-heading" class="text-lg font-semibold tracking-tight">
            {messages.designPreviews}
          </h2>
          <p class="mt-1 text-sm text-muted-foreground">{messages.designPreviewsHint}</p>
          <ul
            class="mt-4 grid gap-4 sm:grid-cols-2 lg:grid-cols-3"
            aria-label={messages.designPreviews}
          >
            {#each sampleDiagrams as diagram (diagram.id)}
              <li><SampleDiagramCard {diagram} /></li>
            {/each}
          </ul>
        </section>
      {/if}
    </div>
  </main>

  <footer class="border-t px-4 py-3 text-sm text-muted-foreground sm:px-6">
    {messages.tagline}
  </footer>
</div>

<FileDropTarget onFile={openFile} />

<NewDiagramDialog
  isOpen={isNewDiagramOpen}
  onClose={() => (isNewDiagramOpen = false)}
  onCreate={createDiagram}
/>
<RenameDiagramDialog
  diagram={diagramToRename}
  onClose={() => (diagramToRename = null)}
  onRename={renameDiagram}
/>
<DeleteDiagramDialog
  diagram={diagramToDelete}
  onClose={() => (diagramToDelete = null)}
  onDelete={deleteDiagram}
/>
