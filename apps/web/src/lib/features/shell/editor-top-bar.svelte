<script lang="ts">
  // The editor's top bar (11-ui-architecture.md, Editor layout): the menu bar, the diagram name
  // and its save state, the Canvas / Code / Split switch, panel toggles and the theme toggle.
  import PanelLeftIcon from "@lucide/svelte/icons/panel-left";
  import PanelRightIcon from "@lucide/svelte/icons/panel-right";

  import { resolve } from "$app/paths";

  import { ThemeToggle } from "@dbtablesketch/ui/components/theme/index.js";

  import AppLogo from "#lib/components/app-logo.svelte";
  import { useEditorPreviewState } from "#lib/features/design-preview/editor-preview-state.svelte.ts";
  import type { EditorView } from "#lib/features/design-preview/editor-preview-state.svelte.ts";
  import { messages } from "#lib/i18n/en.ts";

  import MenuBar from "./menu-bar.svelte";

  let { diagramName, savedState }: { diagramName: string; savedState: string } = $props();
  const editor = useEditorPreviewState();
  const views: EditorView[] = ["canvas", "code", "split"];

  const iconButton =
    "rounded-md p-1.5 text-muted-foreground hover:bg-accent hover:text-foreground focus-visible:ring-3 focus-visible:ring-ring/40 focus-visible:outline-none aria-pressed:text-blueprint";
</script>

<header class="flex h-11 shrink-0 items-center gap-1 border-b bg-card px-1.5 sm:gap-2 sm:px-2">
  <a
    href={resolve("/")}
    class="flex shrink-0 items-center rounded-md p-1 hover:bg-accent focus-visible:ring-3 focus-visible:ring-ring/40 focus-visible:outline-none"
    aria-label={messages.backToDiagrams}
  >
    <AppLogo class="size-6" />
  </a>

  <MenuBar />

  <span aria-hidden="true" class="mx-1 hidden h-5 w-px bg-border md:block"></span>

  <div class="flex min-w-0 items-baseline gap-2">
    <h1 class="truncate text-sm font-semibold" data-testid="editor-title">{diagramName}</h1>
    <span
      class="hidden font-mono text-xs whitespace-nowrap text-muted-foreground lg:inline"
      data-testid="saved-state"
    >
      {savedState}
    </span>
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
