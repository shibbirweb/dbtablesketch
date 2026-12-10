<script lang="ts">
  // An info tooltip that opens on click and keyboard activation, not only on hover (NV-06.1, D4 of
  // the notes export and tooltips plan): hover and keyboard focus open it as the shared tooltip
  // does; a click (touch included) toggles it; Enter or Space on the focused trigger toggles it;
  // Escape, a click outside and blur close it. A press on the trigger never reaches what holds it,
  // so a click on an icon in a table card does not select or drag the table. It renders props: the
  // caller draws its own trigger and spreads `props` on it, so the design preview and the real
  // editor share it.
  import type { Snippet } from "svelte";

  import * as Tooltip from "@dbtablesketch/ui/components/ui/tooltip/index.js";

  type TriggerProps = Record<string, unknown>;
  type EventHandler = (event: Event) => void;

  type Props = {
    /** What the tooltip says. */
    text: string;
    side?: "top" | "right" | "bottom" | "left";
    contentClass?: string;
    /** The element that opens the tooltip; spread `props` on it. */
    trigger: Snippet<[{ props: TriggerProps }]>;
  };

  let { text, side = "bottom", contentClass, trigger }: Props = $props();

  let isOpen = $state(false);
  /**
   * Whether the tooltip was open when the current press began, read before the shared tooltip's
   * own press handler closes it, so the click that ends the press toggles from the right state.
   */
  let wasOpenAtPress: boolean | null = null;

  function runHandler(handler: unknown, event: Event) {
    if (typeof handler === "function") {
      (handler as EventHandler)(event);
    }
  }

  function handlePointerDown(event: PointerEvent, sharedHandler: unknown) {
    wasOpenAtPress = isOpen;
    event.stopPropagation();
    // The shared tooltip closes an open tooltip here and cancels a pending hover open, so a
    // hover timer never opens it again after a click closed it.
    runHandler(sharedHandler, event);
  }

  function handleClick(event: MouseEvent, sharedHandler: unknown) {
    event.stopPropagation();
    runHandler(sharedHandler, event);
    isOpen = !(wasOpenAtPress ?? isOpen);
    wasOpenAtPress = null;
  }

  function handleKeyDown(event: KeyboardEvent, sharedHandler: unknown) {
    runHandler(sharedHandler, event);
    if (event.key === "Enter" || event.key === " ") {
      event.preventDefault();
      event.stopPropagation();
      isOpen = !isOpen;
    } else if (event.key === "Escape" && isOpen) {
      event.stopPropagation();
      isOpen = false;
    }
  }

  function infoTriggerProps(sharedProps: TriggerProps): TriggerProps {
    return {
      ...sharedProps,
      onpointerdown: (event: PointerEvent) => handlePointerDown(event, sharedProps.onpointerdown),
      onclick: (event: MouseEvent) => handleClick(event, sharedProps.onclick),
      onkeydown: (event: KeyboardEvent) => handleKeyDown(event, sharedProps.onkeydown),
    };
  }
</script>

<Tooltip.Provider>
  <Tooltip.Root bind:open={isOpen}>
    <Tooltip.Trigger>
      {#snippet child({ props })}
        {@render trigger({ props: infoTriggerProps(props) })}
      {/snippet}
    </Tooltip.Trigger>
    <!-- Rendered beside the trigger, not portaled to the body, so it stays inside its landmark. -->
    <Tooltip.Content {side} sideOffset={4} portalProps={{ disabled: true }} class={contentClass}>
      {text}
    </Tooltip.Content>
  </Tooltip.Root>
</Tooltip.Provider>
