<script lang="ts">
  // The start page around a list of diagrams (11-ui-architecture.md, Routes): the bar, the heading
  // with New diagram, Open file (PG-09.1) and Tools, the list, and in a build with the design
  // preview (vite.config.ts) its note and the sample diagram. The browser's list
  // (browser-diagram-list.svelte) and the server's dashboard (dashboard-start-page.svelte) fill it.
  import FileUpIcon from "@lucide/svelte/icons/file-up";
  import PlusIcon from "@lucide/svelte/icons/plus";
  import type { Snippet } from "svelte";

  import { resolve } from "$app/paths";

  import { ThemeToggle } from "@dbtablesketch/ui/components/theme/index.js";
  import { Button } from "@dbtablesketch/ui/components/ui/button/index.js";
  import { toast } from "@dbtablesketch/ui/components/ui/sonner/index.js";

  import { appChannel, appVersion, isServerMode, sourceCodeUrl } from "#lib/app-info.ts";
  import AppLogo from "#lib/components/app-logo.svelte";
  import { loadLinkProblemDialog } from "#lib/features/diagram-links/load-diagram-links.ts";
  import SourceCodeFooter from "#lib/features/source-code/source-code-footer.svelte";
  import { sourceLink } from "#lib/features/source-code/source-link.svelte.ts";
  import { messages } from "#lib/i18n/en.ts";
  import type { OpenedFile } from "#lib/storage/file-storage.ts";
  import { useAppStorage } from "#lib/storage/storage-context.ts";

  import FileDropTarget from "./file-drop-target.svelte";
  import SampleDiagramCard from "./sample-diagram-card.svelte";
  import { sampleDiagrams } from "./sample-diagrams.ts";
  import type { StartPageArrival } from "./start-page-arrival.svelte.ts";

  type Props = {
    arrival: StartPageArrival;
    /** Where the diagrams are kept, said under the heading. */
    placeLine: string;
    onNewDiagram: () => void;
    /** Open file's choice; null when its window was cancelled. */
    onFileChosen: (file: OpenedFile | null) => void;
    onFileDropped: (file: OpenedFile | null, options: { isShiftHeld: boolean }) => void;
    /** Another dialog is asking first, so a link's problem waits. */
    isLinkProblemHeld?: boolean;
    /** The bar's button before the theme toggle. */
    barButton: Snippet;
    /** Shown under the heading's buttons. */
    note?: Snippet;
    /** The list. */
    children: Snippet;
  };

  let {
    arrival,
    placeLine,
    onNewDiagram,
    onFileChosen,
    onFileDropped,
    isLinkProblemHeld = false,
    barButton,
    note,
    children,
  }: Props = $props();

  const storage = useAppStorage();
  /** The dialog is loaded with the first problem, and then stays on the page. */
  let isLinkProblemDialogNeeded = $state(false);
  $effect(() => {
    if (arrival.linkProblem !== null) {
      isLinkProblemDialogNeeded = true;
    }
  });

  async function chooseFileToOpen() {
    try {
      onFileChosen(await storage.files.chooseFile());
    } catch (error) {
      toast.error(messages.fileOpening.couldNotOpen, { description: (error as Error).message });
    }
  }
</script>

<!-- A link typed or pasted while the page is open changes only the hash. -->
<svelte:window onhashchange={() => arrival.openLinkInHash()} />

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
        href={isServerMode ? sourceLink.url : sourceCodeUrl}
        rel="external noopener">{messages.sourceCode}</a
      >
      {@render barButton()}
      <ThemeToggle label={messages.toggleTheme} />
    </div>
  </header>

  <main class="relative flex-1">
    <div
      aria-hidden="true"
      class="blueprint-grid pointer-events-none absolute inset-x-0 top-0 h-72 [mask-image:linear-gradient(to_bottom,black,transparent)]"
    ></div>

    <div class="relative mx-auto w-full max-w-5xl px-4 py-10 sm:px-6 sm:py-14">
      {#if arrival.linkStatus !== null}
        <p class="mb-6 text-sm text-muted-foreground" role="status" data-link-opening>
          {arrival.linkStatus}
        </p>
      {/if}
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
          <p class="mt-2 text-muted-foreground">
            {placeLine}
          </p>
        </div>
        <div class="flex flex-wrap gap-2">
          <Button onclick={onNewDiagram}>
            <PlusIcon aria-hidden="true" />{messages.newDiagram}
          </Button>
          <Button variant="outline" onclick={chooseFileToOpen}>
            <FileUpIcon aria-hidden="true" />{messages.openFile}
          </Button>
          <Button variant="ghost" href={resolve("/tools")}>{messages.tools}</Button>
        </div>
      </div>
      <p class="mt-3 font-mono text-xs text-muted-foreground sm:text-right">
        {messages.dropFileHint}
      </p>
      {@render note?.()}

      <section class="mt-8" aria-labelledby="saved-diagrams-heading">
        <h2 id="saved-diagrams-heading" class="sr-only">{messages.yourDiagrams}</h2>
        {@render children()}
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

  {#if isServerMode}
    <!-- Server mode links the running server's source here too (SV-09.2). -->
    <SourceCodeFooter class="justify-between border-t px-4 py-3 sm:px-6">
      <span>{messages.tagline}</span>
    </SourceCodeFooter>
  {:else}
    <footer class="border-t px-4 py-3 text-sm text-muted-foreground sm:px-6">
      {messages.tagline}
    </footer>
  {/if}
</div>

<FileDropTarget onFile={onFileDropped} />
{#if isLinkProblemDialogNeeded}
  {#await loadLinkProblemDialog() then { default: LinkProblemDialog }}
    <LinkProblemDialog
      problem={isLinkProblemHeld ? null : arrival.linkProblem}
      onClose={() => (arrival.linkProblem = null)}
    />
  {/await}
{/if}
