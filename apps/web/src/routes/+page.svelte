<script lang="ts">
  // The diagram list in static mode (11-ui-architecture.md, Routes; PG-08, PG-09): diagrams kept in
  // this browser, New diagram, Open file and dropping a file. A design preview on sample data
  // until browser storage lands in Phase 1.
  import FileUpIcon from "@lucide/svelte/icons/file-up";
  import PlusIcon from "@lucide/svelte/icons/plus";

  import { resolve } from "$app/paths";

  import { ThemeToggle } from "@dbtablesketch/ui/components/theme/index.js";
  import { Button } from "@dbtablesketch/ui/components/ui/button/index.js";
  import { toast } from "@dbtablesketch/ui/components/ui/sonner/index.js";

  import { appChannel, appVersion, sourceCodeUrl } from "#lib/app-info.ts";
  import AppLogo from "#lib/components/app-logo.svelte";
  import { sampleDiagrams } from "#lib/features/diagrams/sample-diagrams.ts";
  import { messages } from "#lib/i18n/en.ts";

  function showNotBuiltYet() {
    toast(messages.diagramListNotBuiltYet);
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
      <p
        class="mb-6 inline-flex items-center gap-2 rounded-md border border-dashed border-blueprint/50 bg-card px-2.5 py-1 font-mono text-xs text-blueprint"
        data-testid="editor-coming-soon"
      >
        {messages.designPreviewNote}
      </p>

      <div class="flex flex-col gap-6 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 class="text-3xl font-semibold tracking-tight">{messages.yourDiagrams}</h1>
          <p class="mt-2 text-muted-foreground">{messages.diagramsStoredLocally}</p>
        </div>
        <div class="flex flex-wrap gap-2">
          <Button onclick={showNotBuiltYet}>
            <PlusIcon aria-hidden="true" />{messages.newDiagram}
          </Button>
          <Button variant="outline" onclick={showNotBuiltYet}>
            <FileUpIcon aria-hidden="true" />{messages.openFile}
          </Button>
        </div>
      </div>
      <p class="mt-3 font-mono text-xs text-muted-foreground sm:text-right">
        {messages.dropFileHint}
      </p>

      <ul class="mt-8 grid gap-4 sm:grid-cols-2 lg:grid-cols-3" aria-label={messages.yourDiagrams}>
        {#each sampleDiagrams as diagram (diagram.id)}
          <li>
            <a
              href={resolve("/d/[id]", { id: diagram.id })}
              class="group block overflow-hidden rounded-lg border bg-card shadow-sm transition hover:border-blueprint/60 hover:shadow-md focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none"
            >
              <div class="blueprint-grid border-b bg-canvas px-6 py-5">
                <svg viewBox="0 0 120 64" class="h-24 w-full" aria-hidden="true">
                  {#each diagram.thumbnailTables as table, index (index)}
                    <rect
                      x={table.x}
                      y={table.y}
                      width={table.width}
                      height={table.height}
                      rx="2"
                      class="fill-card stroke-border"
                      stroke-width="0.75"
                    />
                    <rect
                      x={table.x}
                      y={table.y}
                      width={table.width}
                      height="4"
                      rx="1"
                      style="fill: var(--table-{table.color});"
                    />
                    {#each [9, 14, 19, 24].filter((rowOffset) => rowOffset < table.height - 3) as rowOffset (rowOffset)}
                      <path
                        d="M{table.x + 3} {table.y + rowOffset}h{table.width -
                          6 -
                          (rowOffset % 2) * 6}"
                        class="stroke-muted-foreground/35"
                        stroke-width="1"
                      />
                    {/each}
                  {/each}
                </svg>
              </div>
              <div class="flex items-start gap-3 p-4">
                <div class="min-w-0 flex-1">
                  <h2 class="truncate font-medium group-hover:text-blueprint">{diagram.name}</h2>
                  <p class="mt-1 font-mono text-xs text-muted-foreground">
                    {messages.tableCount(diagram.tableCount)} · {messages.editedAgo(
                      diagram.editedWhen,
                    )}
                  </p>
                </div>
                <span
                  class="rounded border px-1.5 py-0.5 font-mono text-[11px] text-muted-foreground"
                >
                  {diagram.dialect}
                </span>
              </div>
            </a>
          </li>
        {/each}
      </ul>
    </div>
  </main>

  <footer class="border-t px-4 py-3 text-sm text-muted-foreground sm:px-6">
    {messages.tagline}
  </footer>
</div>
