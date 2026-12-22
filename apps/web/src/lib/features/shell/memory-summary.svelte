<script lang="ts">
  // The memory and performance summary in the status bar (PF-02.1, PF-02.2, D12): core memory and
  // frame rate; clicking it opens a popover with every metric. A number the browser does not
  // expose reads "not available in this browser".
  import GaugeIcon from "@lucide/svelte/icons/gauge";

  import * as Popover from "@dbtablesketch/ui/components/ui/popover/index.js";

  import { editorMessages } from "#lib/i18n/editor-messages.ts";
  import type { MemorySnapshot } from "#lib/state/memory-monitor.svelte.ts";
  import type { MemoryLimit } from "#lib/state/memory-warning.ts";

  import { formatBytes } from "./memory-format.ts";

  type Props = {
    snapshot: MemorySnapshot;
    /** The limits past 80% (PF-02.3): the summary and those rows turn amber. */
    passedLimits?: MemoryLimit[];
  };

  let { snapshot, passedLimits = [] }: Props = $props();

  const isWarning = $derived(passedLimits.length > 0);

  const memoryMessages = editorMessages.memory;

  const coreMemory = $derived(
    snapshot.coreMemoryBytes === null ? null : formatBytes(snapshot.coreMemoryBytes),
  );
  const metricRows = $derived<{ label: string; value: string | null; limit?: MemoryLimit }[]>([
    { label: memoryMessages.coreMemory, value: coreMemory, limit: "coreMemory" },
    {
      label: memoryMessages.jsHeap,
      limit: "jsHeap",
      value:
        snapshot.jsHeap === null
          ? null
          : memoryMessages.usedOf(
              formatBytes(snapshot.jsHeap.usedBytes),
              formatBytes(snapshot.jsHeap.limitBytes),
            ),
    },
    {
      label: memoryMessages.deviceMemory,
      value:
        snapshot.deviceMemoryGigabytes === null
          ? null
          : memoryMessages.gigabytes(snapshot.deviceMemoryGigabytes),
    },
    {
      label: memoryMessages.storage,
      limit: "storage",
      value:
        snapshot.storage === null
          ? null
          : memoryMessages.usedOf(
              formatBytes(snapshot.storage.usedBytes),
              formatBytes(snapshot.storage.quotaBytes),
            ),
    },
    {
      label: memoryMessages.frameRate,
      value:
        snapshot.framesPerSecond === null
          ? null
          : memoryMessages.framesPerSecond(snapshot.framesPerSecond),
    },
    { label: memoryMessages.tables, value: String(snapshot.tables) },
    { label: memoryMessages.columns, value: String(snapshot.columns) },
    { label: memoryMessages.relationships, value: String(snapshot.relationships) },
    { label: memoryMessages.renderedObjects, value: String(snapshot.renderedObjects) },
  ]);
</script>

<Popover.Root>
  <Popover.Trigger
    data-testid="memory-summary"
    title={memoryMessages.summaryLabel}
    data-warning={isWarning ? "true" : undefined}
    class={[
      "flex items-center gap-1 hover:underline",
      isWarning ? "text-warning" : "hover:text-foreground",
    ]}
  >
    <GaugeIcon aria-hidden="true" class="size-3" />
    {memoryMessages.summary(coreMemory, snapshot.framesPerSecond)}
  </Popover.Trigger>
  <Popover.Content data-testid="memory-details" side="top" align="end" class="w-80 text-xs">
    <h2 class="font-medium text-foreground">{memoryMessages.title}</h2>
    <dl class="grid grid-cols-[auto_1fr] gap-x-4 gap-y-1">
      {#each metricRows as metricRow (metricRow.label)}
        <dt class="text-muted-foreground">{metricRow.label}</dt>
        {@const isRowWarning =
          metricRow.limit !== undefined && passedLimits.includes(metricRow.limit)}
        <dd
          data-warning={isRowWarning ? "true" : undefined}
          class={[
            "text-right font-mono",
            metricRow.value === null ? "text-muted-foreground italic" : "text-foreground",
            isRowWarning && "text-warning",
          ]}
        >
          {metricRow.value ?? memoryMessages.notAvailable}
        </dd>
      {/each}
    </dl>
  </Popover.Content>
</Popover.Root>
