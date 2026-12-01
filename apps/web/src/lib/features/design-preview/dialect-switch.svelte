<script lang="ts">
  // The sample's dialect in the status bar (feature 4): a menu with PostgreSQL and MySQL.
  // Switching maps the types and enums to the other dialect, as one undo step.
  import ChevronDownIcon from "@lucide/svelte/icons/chevron-down";

  import * as DropdownMenu from "@dbtablesketch/ui/components/ui/dropdown-menu/index.js";

  import { messages } from "#lib/i18n/en.ts";

  import { usePreviewDiagram } from "./preview-diagram.svelte.ts";
  import { dialectNames, type PreviewDialect, previewDialects } from "./preview-dialects.ts";

  const diagram = usePreviewDiagram();

  function isPreviewDialect(value: string): value is PreviewDialect {
    return (previewDialects as string[]).includes(value);
  }
</script>

<DropdownMenu.Root>
  <DropdownMenu.Trigger
    class="flex items-center gap-0.5 rounded border px-1.5 text-foreground hover:bg-accent focus-visible:ring-3 focus-visible:ring-ring/40 focus-visible:outline-none"
    aria-label={messages.dialectSwitch(dialectNames[diagram.dialect])}
    data-dialect={diagram.dialect}
  >
    {dialectNames[diagram.dialect]}
    <ChevronDownIcon aria-hidden="true" class="size-3" />
  </DropdownMenu.Trigger>
  <DropdownMenu.Content class="w-40" side="top" align="start">
    <DropdownMenu.RadioGroup
      value={diagram.dialect}
      onValueChange={(value) => {
        if (isPreviewDialect(value)) {
          diagram.setDialect(value);
        }
      }}
    >
      {#each previewDialects as dialect (dialect)}
        <DropdownMenu.RadioItem value={dialect} closeOnSelect>
          {dialectNames[dialect]}
        </DropdownMenu.RadioItem>
      {/each}
    </DropdownMenu.RadioGroup>
  </DropdownMenu.Content>
</DropdownMenu.Root>
