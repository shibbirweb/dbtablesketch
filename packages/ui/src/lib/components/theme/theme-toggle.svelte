<script lang="ts">
  import MoonIcon from "@lucide/svelte/icons/moon";
  import SunIcon from "@lucide/svelte/icons/sun";
  import { mode, toggleMode } from "mode-watcher";

  import { Button } from "@dbtablesketch/ui/components/ui/button/index.js";

  type Props = {
    /** Accessible name, from the app's messages. */
    label: string;
  };

  let { label }: Props = $props();
  const isDark = $derived(mode.current === "dark");
</script>

<Button
  variant="outline"
  size="icon"
  onclick={toggleMode}
  aria-label={label}
  aria-pressed={isDark}
  data-theme={mode.current}
>
  {#if isDark}
    <MoonIcon aria-hidden="true" />
  {:else}
    <SunIcon aria-hidden="true" />
  {/if}
</Button>
