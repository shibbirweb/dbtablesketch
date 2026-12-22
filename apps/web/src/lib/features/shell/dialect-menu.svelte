<script lang="ts" generics="OfferedDialect extends SwitchableDialect">
  // The diagram's dialect in the status bar (DB-14.1), shared by the real editor and the design
  // preview: a menu with the dialects its caller offers. Picking another one switches the diagram,
  // which maps its types and enums to that dialect as one undo step.
  import ChevronDownIcon from "@lucide/svelte/icons/chevron-down";

  import * as DropdownMenu from "@dbtablesketch/ui/components/ui/dropdown-menu/index.js";

  import { messages } from "#lib/i18n/en.ts";

  import type { SwitchableDialect } from "./switchable-dialects.ts";

  type Props = {
    /** The diagram's dialect (any dialect, also one the menu does not offer). */
    dialect: string;
    /** The dialects the menu offers, in its order. */
    dialects: readonly OfferedDialect[];
    /** A read-only diagram shows the menu without letting it switch. */
    isDisabled?: boolean;
    onChangeDialect: (dialect: OfferedDialect) => void;
  };

  let { dialect, dialects, isDisabled = false, onChangeDialect }: Props = $props();

  const dialectName = $derived(
    messages.dialectNames[dialect as keyof typeof messages.dialectNames] ?? dialect,
  );
</script>

<DropdownMenu.Root>
  <DropdownMenu.Trigger
    class="flex items-center gap-0.5 rounded border px-1.5 text-foreground hover:bg-accent focus-visible:ring-3 focus-visible:ring-ring/40 focus-visible:outline-none disabled:pointer-events-none"
    aria-label={messages.dialectSwitch(dialectName)}
    data-dialect={dialect}
    disabled={isDisabled}
  >
    {dialectName}
    <ChevronDownIcon aria-hidden="true" class="size-3" />
  </DropdownMenu.Trigger>
  <DropdownMenu.Content class="w-40" side="top" align="start">
    <DropdownMenu.RadioGroup
      value={dialect}
      onValueChange={(value) => {
        const pickedDialect = dialects.find((offeredDialect) => offeredDialect === value);
        if (pickedDialect !== undefined && pickedDialect !== dialect) {
          onChangeDialect(pickedDialect);
        }
      }}
    >
      {#each dialects as offeredDialect (offeredDialect)}
        <DropdownMenu.RadioItem value={offeredDialect} closeOnSelect>
          {messages.dialectNames[offeredDialect]}
        </DropdownMenu.RadioItem>
      {/each}
    </DropdownMenu.RadioGroup>
  </DropdownMenu.Content>
</DropdownMenu.Root>
