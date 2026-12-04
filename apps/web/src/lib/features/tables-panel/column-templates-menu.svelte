<script lang="ts">
  // The Templates menu beside Add column (CO-21.1, the design preview's feature 30): common column
  // sets in the diagram's types. Shared by the real Tables list and the design preview; each
  // page adds the columns its own way and returns how many it added, and none added (the table
  // has them all) shows the preview's message.
  import LayoutTemplateIcon from "@lucide/svelte/icons/layout-template";

  import * as DropdownMenu from "@dbtablesketch/ui/components/ui/dropdown-menu/index.js";
  import { toast } from "@dbtablesketch/ui/components/ui/sonner/index.js";

  import { messages } from "#lib/i18n/en.ts";

  import { columnTemplateNames, type ColumnTemplateName } from "./column-templates.ts";

  let {
    tableName,
    isDisabled = false,
    onAddTemplate,
  }: {
    tableName: string;
    isDisabled?: boolean;
    /** Adds the template's missing columns; resolves to how many it added. */
    onAddTemplate: (template: ColumnTemplateName) => number | Promise<number>;
  } = $props();

  async function addTemplate(template: ColumnTemplateName) {
    if ((await onAddTemplate(template)) === 0) {
      toast(messages.columnTemplates.alreadyThere);
    }
  }
</script>

<DropdownMenu.Root>
  <DropdownMenu.Trigger
    class="inline-flex h-8 items-center gap-1.5 rounded-md border bg-background px-3 text-sm hover:bg-accent focus-visible:ring-3 focus-visible:ring-ring/40 focus-visible:outline-none disabled:pointer-events-none disabled:opacity-40"
    aria-label={messages.columnTemplates.menuOf(tableName)}
    disabled={isDisabled}
  >
    <LayoutTemplateIcon aria-hidden="true" class="size-3.5" />{messages.columnTemplates.title}
  </DropdownMenu.Trigger>
  <DropdownMenu.Content class="w-64" align="end">
    {#each columnTemplateNames as template (template)}
      <DropdownMenu.Item onSelect={() => void addTemplate(template)}>
        <span class="flex flex-col">
          <span>{messages.columnTemplates.names[template]}</span>
          <span class="font-mono text-[11px] text-muted-foreground">
            {messages.columnTemplates.details[template]}
          </span>
        </span>
      </DropdownMenu.Item>
    {/each}
  </DropdownMenu.Content>
</DropdownMenu.Root>
