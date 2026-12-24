<script lang="ts">
  // A design preview's card on the start page (a demo of the full editor on sample data), with a
  // Preview badge and a small drawing of its tables.
  import { messages } from "#lib/i18n/en.ts";
  import { useDiagramPlace } from "#lib/storage/storage-context.ts";

  import type { SampleDiagramSummary } from "./sample-diagrams.ts";

  let { diagram }: { diagram: SampleDiagramSummary } = $props();

  const place = useDiagramPlace();
</script>

<!-- eslint-disable svelte/no-navigation-without-resolve -- the place's address, resolved -->
<a
  href={place.diagramPath(diagram.id)}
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
            d="M{table.x + 3} {table.y + rowOffset}h{table.width - 6 - (rowOffset % 2) * 6}"
            class="stroke-muted-foreground/35"
            stroke-width="1"
          />
        {/each}
      {/each}
    </svg>
  </div>
  <div class="flex items-start gap-3 p-4">
    <div class="min-w-0 flex-1">
      <h3 class="truncate font-medium group-hover:text-blueprint">{diagram.name}</h3>
      <p class="mt-1 font-mono text-xs text-muted-foreground">
        {messages.tableCount(diagram.tableCount)}
      </p>
    </div>
    <span
      class="rounded border border-dashed border-blueprint/50 px-1.5 py-0.5 font-mono text-[11px] text-blueprint"
      data-testid="design-preview-badge"
    >
      {messages.designPreviewCardBadge}
    </span>
    <span class="rounded border px-1.5 py-0.5 font-mono text-[11px] text-muted-foreground">
      {diagram.dialect}
    </span>
  </div>
</a>
<!-- eslint-enable svelte/no-navigation-without-resolve -->
