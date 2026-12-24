<script lang="ts">
  // The editor's top bar (11-ui-architecture.md, Editor layout): the logo, which goes back to the
  // diagram list with a tooltip saying so (PG-08.7), the menu bar, the diagram name and its save
  // state (a button that saves where the page gives `onSaveStatusClick`, PG-11.3), the linked file
  // between them where the page gives `linkedFile` (PG-09.8), the Canvas / Code / Split switch,
  // panel toggles and the theme toggle.
  import PanelLeftIcon from "@lucide/svelte/icons/panel-left";
  import PanelRightIcon from "@lucide/svelte/icons/panel-right";

  import type { Snippet } from "svelte";

  import { ThemeToggle } from "@dbtablesketch/ui/components/theme/index.js";
  import * as Tooltip from "@dbtablesketch/ui/components/ui/tooltip/index.js";

  import AppLogo from "#lib/components/app-logo.svelte";
  import CutText from "#lib/components/cut-text.svelte";
  import LinkedFileBadge from "#lib/features/diagrams/linked-file-badge.svelte";
  import type { LinkedFile } from "#lib/features/diagrams/save-places.ts";
  import { messages } from "#lib/i18n/en.ts";
  import { useLayoutState, type EditorView } from "#lib/state/layout-state.svelte.ts";
  import { useDiagramPlace } from "#lib/storage/storage-context.ts";

  import MenuBar from "./menu-bar.svelte";

  let {
    diagramName,
    savedState,
    linkedFile = null,
    saveStatusHint,
    saveProblem,
    onSaveStatusClick,
    afterName,
    afterViewSwitch,
  }: {
    diagramName: string;
    savedState: string;
    /** The file a linked diagram writes, shown between the name and the status (PG-09.8). */
    linkedFile?: LinkedFile | null;
    /**
     * Said after the save status, and as its tooltip, when the status asks for a click, for
     * example while a linked file waits for permission (PG-17.3).
     */
    saveStatusHint?: string;
    /**
     * Why the last save failed (SV-06.11, server mode): the status's tooltip, in the destructive
     * color, so "not saved" says why; a click saves again.
     */
    saveProblem?: string;
    /** When given, the save status is a button that saves (PG-11.3). */
    onSaveStatusClick?: () => void;
    /** Rendered after the diagram's name (the Public badge, DM-09.1). */
    afterName?: Snippet;
    /** Rendered beside the Canvas / Code / Split switch (the design preview's Present toggle). */
    afterViewSwitch?: Snippet;
  } = $props();
  const editor = useLayoutState();
  const place = useDiagramPlace();
  const views: EditorView[] = ["canvas", "code", "split"];

  const iconButton =
    "rounded-md p-1.5 text-muted-foreground hover:bg-accent hover:text-foreground focus-visible:ring-3 focus-visible:ring-ring/40 focus-visible:outline-none aria-pressed:text-blueprint";
</script>

<header
  data-editor-region="top-bar"
  class="flex h-11 shrink-0 items-center gap-1 border-b bg-card px-1.5 sm:gap-2 sm:px-2 focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-ring"
>
  <Tooltip.Provider>
    <Tooltip.Root>
      <Tooltip.Trigger>
        {#snippet child({ props })}
          <!-- eslint-disable svelte/no-navigation-without-resolve -- the place's address, resolved -->
          <a
            {...props}
            href={place.listPath}
            class="flex shrink-0 items-center rounded-md p-1 hover:bg-accent focus-visible:ring-3 focus-visible:ring-ring/40 focus-visible:outline-none"
            aria-label={messages.backToDiagrams}
          >
            <AppLogo class="size-6" />
          </a>
          <!-- eslint-enable svelte/no-navigation-without-resolve -->
        {/snippet}
      </Tooltip.Trigger>
      <!-- Rendered in the header, not portaled to the body, so it stays inside a landmark. -->
      <Tooltip.Content side="bottom" sideOffset={4} portalProps={{ disabled: true }}>
        {messages.backToDiagrams}
      </Tooltip.Content>
    </Tooltip.Root>
  </Tooltip.Provider>

  <MenuBar />

  <span aria-hidden="true" class="mx-1 hidden h-5 w-px bg-border md:block"></span>

  <div class="flex min-w-0 items-baseline gap-2">
    <!-- A long name is cut with the full name in a tooltip (DM-08.4), kept in the header. -->
    <Tooltip.Provider>
      <CutText
        tag="h1"
        text={diagramName}
        side="bottom"
        isPortalled={false}
        class="truncate text-sm font-semibold"
        data-testid="editor-title"
      />
    </Tooltip.Provider>
    {@render afterName?.()}
    {#if linkedFile}
      <div class="hidden max-w-64 min-w-0 self-center md:flex">
        <LinkedFileBadge {linkedFile} />
      </div>
    {/if}
    {#if onSaveStatusClick}
      <button
        type="button"
        class={[
          "hidden rounded px-1 font-mono text-xs whitespace-nowrap hover:bg-accent hover:text-foreground focus-visible:ring-3 focus-visible:ring-ring/40 focus-visible:outline-none lg:inline",
          saveProblem ? "text-destructive" : "text-muted-foreground",
        ]}
        title={saveProblem ?? saveStatusHint ?? messages.saveStatus.clickToSave}
        data-testid="saved-state"
        onclick={onSaveStatusClick}
      >
        {savedState}{#if saveStatusHint}<span data-save-status-hint>{` · ${saveStatusHint}`}</span
          >{/if}
      </button>
    {:else}
      <span
        class="hidden font-mono text-xs whitespace-nowrap text-muted-foreground lg:inline"
        data-testid="saved-state"
      >
        {savedState}
      </span>
    {/if}
  </div>

  <div class="ml-auto flex shrink-0 items-center gap-1 sm:gap-1.5">
    <div
      role="group"
      aria-label={messages.viewSwitch}
      class="mr-1 hidden items-center rounded-md border bg-background p-0.5 md:flex"
    >
      {#each views as view (view)}
        <button
          type="button"
          aria-pressed={editor.view === view}
          disabled={view !== "canvas"}
          title={view === "canvas" ? undefined : messages.codeViewLater}
          onclick={() => (editor.view = view)}
          class="rounded-[5px] px-2.5 py-0.5 text-xs text-muted-foreground disabled:cursor-not-allowed aria-pressed:bg-blueprint-soft aria-pressed:font-medium aria-pressed:text-blueprint"
        >
          {messages.views[view]}
        </button>
      {/each}
    </div>
    {@render afterViewSwitch?.()}
    <button
      type="button"
      class={iconButton}
      aria-label={messages.toggleLeftPanel}
      aria-pressed={editor.isLeftPanelOpen}
      onclick={() => editor.toggleLeftPanel()}
    >
      <PanelLeftIcon aria-hidden="true" class="size-4" />
    </button>
    <button
      type="button"
      class={iconButton}
      aria-label={messages.toggleRightPanel}
      aria-pressed={editor.isRightPanelOpen}
      onclick={() => editor.setRightPanelOpen(!editor.isRightPanelOpen)}
    >
      <PanelRightIcon aria-hidden="true" class="size-4" />
    </button>
    <span class="hidden sm:contents">
      <ThemeToggle label={messages.toggleTheme} />
    </span>
  </div>
</header>
