<script lang="ts">
  // The diagram's dialect in the status bar (DB-14.1), shared by the real editor and the design
  // preview: a menu with PostgreSQL and MySQL. Picking the other one switches the diagram, which
  // maps its types and enums to that dialect as one undo step.
  import ChevronDownIcon from "@lucide/svelte/icons/chevron-down";

  import * as DropdownMenu from "@dbtablesketch/ui/components/ui/dropdown-menu/index.js";

  import { messages } from "#lib/i18n/en.ts";

  import {
    isSwitchableDialect,
    type SwitchableDialect,
    switchableDialects,
  } from "./switchable-dialects.ts";

  type Props = {
    /** The diagram's dialect (any dialect; only PostgreSQL and MySQL are offered). */
    dialect: string;
    /** A read-only diagram shows the menu without letting it switch. */
    isDisabled?: boolean;
    onChangeDialect: (dialect: SwitchableDialect) => void;
  };

  let { dialect, isDisabled = false, onChangeDialect }: Props = $props();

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
        if (isSwitchableDialect(value) && value !== dialect) {
          onChangeDialect(value);
        }
      }}
    >
      {#each switchableDialects as switchableDialect (switchableDialect)}
        <DropdownMenu.RadioItem value={switchableDialect} closeOnSelect>
          {messages.dialectNames[switchableDialect]}
        </DropdownMenu.RadioItem>
      {/each}
    </DropdownMenu.RadioGroup>
  </DropdownMenu.Content>
</DropdownMenu.Root>
