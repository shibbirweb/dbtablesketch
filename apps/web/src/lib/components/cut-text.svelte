<script lang="ts">
  // Text cut to its place with an ellipsis (`truncate` for one line, `line-clamp-*` for more),
  // with the full text in a tooltip on hover, shown only while the text is actually cut: a
  // diagram's name on its card and in the editor's top bar (DM-08.4) and its description on the
  // card (DM-08.5). The text element is the tooltip's trigger but never a tab stop of its own, so
  // inside a link the link stays the one thing to focus and click. Needs a Tooltip.Provider above.
  import type { HTMLAttributes } from "svelte/elements";

  import * as Tooltip from "@dbtablesketch/ui/components/ui/tooltip/index.js";

  type Props = HTMLAttributes<HTMLElement> & {
    /** The full text, shown cut in the element and whole in the tooltip. */
    text: string;
    /** The text element's tag. */
    tag?: "h1" | "h3" | "p";
    side?: "top" | "bottom";
    /**
     * Whether the tooltip renders at the end of the page (the default) or next to the text, which
     * keeps it inside the landmark that holds the text.
     */
    isPortalled?: boolean;
  };

  let { text, tag = "p", side = "top", isPortalled = true, ...attributes }: Props = $props();

  let textElement = $state<HTMLElement | null>(null);
  let isOpen = $state(false);

  function isCut(element: HTMLElement): boolean {
    return element.scrollWidth > element.clientWidth || element.scrollHeight > element.clientHeight;
  }

  function changeOpen(wantsOpen: boolean) {
    isOpen = wantsOpen && textElement !== null && isCut(textElement);
  }
</script>

<Tooltip.Root bind:open={() => isOpen, changeOpen}>
  <Tooltip.Trigger>
    {#snippet child({ props })}
      <svelte:element
        this={tag}
        bind:this={textElement}
        {...attributes}
        {...props}
        tabindex={undefined}
      >
        {text}
      </svelte:element>
    {/snippet}
  </Tooltip.Trigger>
  <Tooltip.Content
    {side}
    sideOffset={4}
    class="max-w-sm break-words whitespace-pre-line"
    portalProps={{ disabled: !isPortalled }}
    data-cut-text-tooltip
  >
    {text}
  </Tooltip.Content>
</Tooltip.Root>
