<script lang="ts">
  // A presentation bar button with its name in a tooltip on hover and keyboard focus. The tooltip
  // is rendered in the bar, not portaled to the body, so it stays inside the canvas landmark.
  import type { Snippet } from "svelte";

  import * as Tooltip from "@dbtablesketch/ui/components/ui/tooltip/index.js";

  type Props = {
    label: string;
    /** The button, given the props that make it the tooltip's trigger. */
    children: Snippet<[Record<string, unknown>]>;
  };

  let { label, children }: Props = $props();
</script>

<Tooltip.Root>
  <Tooltip.Trigger>
    {#snippet child({ props })}
      {@render children(props)}
    {/snippet}
  </Tooltip.Trigger>
  <Tooltip.Content side="top" sideOffset={8} portalProps={{ disabled: true }}>
    {label}
  </Tooltip.Content>
</Tooltip.Root>
