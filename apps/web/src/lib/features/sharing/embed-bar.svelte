<script lang="ts">
  // The embed's bar (SH-03.2): Fit, the zoom, Full screen where the page around the frame allows it,
  // and the way to the shared view. In a narrow frame the last one is only its icon.
  import ExternalLinkIcon from "@lucide/svelte/icons/external-link";
  import ExpandIcon from "@lucide/svelte/icons/expand";
  import MaximizeIcon from "@lucide/svelte/icons/maximize";
  import MinusIcon from "@lucide/svelte/icons/minus";
  import PlusIcon from "@lucide/svelte/icons/plus";
  import ShrinkIcon from "@lucide/svelte/icons/shrink";

  import type { ResolvedPathname } from "$app/types";

  import { useCommandRegistry } from "#lib/commands/command-registry.ts";
  import { canvasControlButton } from "#lib/features/canvas/canvas-control-button.ts";
  import { messages } from "#lib/i18n/en.ts";
  import { sharingMessages } from "#lib/i18n/sharing-messages.ts";

  let { sharedViewAddress }: { sharedViewAddress: ResolvedPathname } = $props();

  const commands = useCommandRegistry();
  const labels = sharingMessages.embed;
  /** False without `allow="fullscreen"` on the frame, and on phones that have none for pages. */
  const canGoFullScreen = document.fullscreenEnabled === true;

  let isFullScreen = $state(document.fullscreenElement !== null);
  const fullScreenLabel = $derived(isFullScreen ? labels.exitFullScreen : labels.fullScreen);

  function leaveFullScreen() {
    if (document.fullscreenElement !== null) {
      void document.exitFullscreen().catch(() => undefined);
    }
  }

  function toggleFullScreen() {
    if (document.fullscreenElement !== null) {
      leaveFullScreen();
    } else {
      // A refusal leaves the embed as it is.
      void document.documentElement.requestFullscreen().catch(() => undefined);
    }
  }

  /** Browsers leave full screen on Escape themselves; one that hands the key to the page does too. */
  function leaveOnEscape(event: KeyboardEvent) {
    if (event.key === "Escape") {
      leaveFullScreen();
    }
  }
</script>

<svelte:document onfullscreenchange={() => (isFullScreen = document.fullscreenElement !== null)} />
<svelte:window onkeydown={leaveOnEscape} />

<div
  role="toolbar"
  aria-label={labels.bar}
  class="flex items-center gap-0.5 rounded-lg border bg-card p-1 shadow-sm"
>
  <button
    type="button"
    class={canvasControlButton}
    aria-label={messages.fitToView}
    title={messages.fitToView}
    onclick={() => commands.run("view.fitToView")}
  >
    <MaximizeIcon aria-hidden="true" class="size-4" />
  </button>
  <button
    type="button"
    class={canvasControlButton}
    aria-label={messages.zoomOut}
    title={messages.zoomOut}
    onclick={() => commands.run("view.zoomOut")}
  >
    <MinusIcon aria-hidden="true" class="size-4" />
  </button>
  <button
    type="button"
    class={canvasControlButton}
    aria-label={messages.zoomIn}
    title={messages.zoomIn}
    onclick={() => commands.run("view.zoomIn")}
  >
    <PlusIcon aria-hidden="true" class="size-4" />
  </button>
  {#if canGoFullScreen}
    <button
      type="button"
      class={canvasControlButton}
      aria-label={fullScreenLabel}
      title={fullScreenLabel}
      onclick={toggleFullScreen}
    >
      {#if isFullScreen}
        <ShrinkIcon aria-hidden="true" class="size-4" />
      {:else}
        <ExpandIcon aria-hidden="true" class="size-4" />
      {/if}
    </button>
  {/if}
  <span aria-hidden="true" class="mx-0.5 h-5 w-px bg-border"></span>
  <!-- eslint-disable svelte/no-navigation-without-resolve -- resolved by the page -->
  <a
    href={sharedViewAddress}
    target="_blank"
    rel="noopener"
    title={labels.openInApp}
    class="inline-flex h-8 min-w-8 items-center justify-center gap-1.5 rounded-md px-2 text-xs font-medium text-muted-foreground hover:bg-accent hover:text-foreground focus-visible:ring-3 focus-visible:ring-ring/40 focus-visible:outline-none"
  >
    <ExternalLinkIcon aria-hidden="true" class="size-4" />
    <span class="max-sm:sr-only">{labels.openInApp}</span>
  </a>
  <!-- eslint-enable svelte/no-navigation-without-resolve -->
</div>
