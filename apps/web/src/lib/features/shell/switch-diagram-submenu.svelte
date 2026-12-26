<script lang="ts">
  // File > Switch diagram (NV-08.1): the diagrams edited last but the open one, and All diagrams.
  // The list is read each time the submenu opens, never with the File menu.
  import * as DropdownMenu from "@dbtablesketch/ui/components/ui/dropdown-menu/index.js";

  import type { DiagramSwitch } from "#lib/features/diagrams/diagram-switch.ts";
  import { messages } from "#lib/i18n/en.ts";

  let { diagramSwitch, side }: { diagramSwitch: DiagramSwitch; side: "bottom" | "right" } =
    $props();
  const labels = messages.switchDiagram;

  const shownDiagramCount = 10;
</script>

{#snippet message(text: string)}
  <DropdownMenu.Label class="text-xs font-normal text-muted-foreground">{text}</DropdownMenu.Label>
{/snippet}

<DropdownMenu.Sub>
  <DropdownMenu.SubTrigger>{labels.title}</DropdownMenu.SubTrigger>
  <DropdownMenu.SubContent
    {side}
    class="max-h-(--bits-dropdown-menu-content-available-height) w-80 max-w-[calc(100vw-1rem)] overflow-auto"
  >
    {#await diagramSwitch.readOthers()}
      {@render message(messages.loadingDiagrams)}
    {:then diagrams}
      {#each diagrams.slice(0, shownDiagramCount) as diagram (diagram.id)}
        <DropdownMenu.Item
          data-switch-diagram={diagram.id}
          title={diagram.name}
          onSelect={() => diagramSwitch.open(diagram.id)}
        >
          <span class="min-w-0 flex-1 truncate" dir="auto">{diagram.name}</span>
          <span class="shrink-0 font-mono text-xs text-muted-foreground">{diagram.detail}</span>
        </DropdownMenu.Item>
      {:else}
        {@render message(labels.noOthers)}
      {/each}
    {:catch}
      {@render message(labels.couldNotRead)}
    {/await}
    <DropdownMenu.Separator />
    <DropdownMenu.Item onSelect={() => diagramSwitch.openList()}>
      {labels.allDiagrams}
    </DropdownMenu.Item>
  </DropdownMenu.SubContent>
</DropdownMenu.Sub>
