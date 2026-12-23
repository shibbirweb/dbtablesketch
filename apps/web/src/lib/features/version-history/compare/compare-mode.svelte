<script lang="ts">
  // Compare mode (VH-05): two versions of a diagram drawn as one read-only canvas with what was
  // added, changed and removed marked, under its bar. It works in a core session of its own on
  // the two files it is given, so the open diagram is not touched and nothing is saved.
  import "#lib/features/canvas-ui/change-marks.css";

  import { onMount } from "svelte";

  import { appVersion } from "#lib/app-info.ts";
  import { startCoreWorker } from "#lib/core";
  import ReadOnlyCanvas from "#lib/features/shell/read-only-canvas.svelte";
  import { editorMessages } from "#lib/i18n/editor-messages.ts";
  import { CoreSession } from "#lib/state/core-session.svelte.ts";

  import CompareBar from "./compare-bar.svelte";
  import { compareSides, type Comparison } from "./compare-marks.ts";

  type Props = {
    /** The older side's name. */
    baseName: string;
    otherName: string;
    /** Reads both files, the older one first. */
    readSides: () => Promise<{ base: ArrayBuffer; other: ArrayBuffer }>;
    onExit: () => void;
    class?: string;
  };

  let { baseName, otherName, readSides, onExit, class: extraClass = "" }: Props = $props();
  const labels = editorMessages.versionHistory.compare;

  const session = new CoreSession(startCoreWorker());
  let comparison = $state.raw<Comparison | null>(null);
  let problem = $state.raw<string | null>(null);
  let changeIndex = $state<number | null>(null);
  let canvas = $state<ReadOnlyCanvas | null>(null);
  let screen = $state<HTMLElement | null>(null);

  const currentChange = $derived.by(() => {
    const change = changeIndex === null ? undefined : comparison?.changes[changeIndex];
    return change && comparison && changeIndex !== null
      ? { index: changeIndex, text: comparison.describe(change) }
      : null;
  });

  async function compare(): Promise<void> {
    const starting = session.start(appVersion);
    starting.catch(() => undefined);
    const { base, other } = await readSides();
    await starting;
    const compared = compareSides(base, other, await session.diff(base, other));
    await session.open(
      new TextEncoder().encode(JSON.stringify(compared.document)).buffer as ArrayBuffer,
    );
    comparison = compared;
  }

  onMount(() => {
    let isClosed = false;
    screen?.focus();
    compare().catch((error: unknown) => {
      if (!isClosed) {
        problem = error instanceof Error ? error.message : String(error);
      }
    });
    return () => {
      isClosed = true;
      session.close();
    };
  });

  /** Goes to the next or the previous change, round at the ends, and shows it on the canvas. */
  function step(direction: 1 | -1): void {
    const changeCount = comparison?.changes.length ?? 0;
    if (!comparison || changeCount === 0) {
      return;
    }
    const start = changeIndex ?? (direction === 1 ? -1 : 0);
    changeIndex = (start + direction + changeCount) % changeCount;
    canvas?.locate(comparison.placeOf(comparison.changes[changeIndex]!));
  }

  /** A line's popup is a dialog too, on this canvas or the one behind, but no question. */
  function isMenuOrQuestionOpen(): boolean {
    return [...document.querySelectorAll("[role=menu], [role=dialog]")].some(
      (element) => element.closest("[inert], [data-compare-mode]") === null,
    );
  }

  /**
   * Escape leaves, before the canvas would clear its selection, but first closes an open menu or a
   * question the editor behind asks, such as about a revision conflict.
   */
  function leaveOnEscape(event: KeyboardEvent): void {
    if (event.key === "Escape" && !event.defaultPrevented && !isMenuOrQuestionOpen()) {
      event.preventDefault();
      event.stopPropagation();
      onExit();
    }
  }
</script>

<svelte:window onkeydowncapture={leaveOnEscape} />

<div
  bind:this={screen}
  tabindex="-1"
  data-compare-mode
  class="flex h-dvh flex-col overflow-hidden bg-background outline-none {extraClass}"
>
  <CompareBar
    {baseName}
    {otherName}
    isComparing={comparison === null && problem === null}
    counts={comparison?.counts ?? null}
    {currentChange}
    onPrevious={() => step(-1)}
    onNext={() => step(1)}
    {onExit}
  />
  <main class="flex min-h-0 min-w-0 flex-1">
    {#if comparison}
      <ReadOnlyCanvas bind:this={canvas} {session} changeMarks={comparison.marks} />
    {:else if problem !== null}
      <div role="alert" class="m-auto max-w-md p-6 text-center text-sm">
        <p class="font-medium">{labels.failed}</p>
        <p class="mt-1 wrap-anywhere text-muted-foreground">{problem}</p>
      </div>
    {/if}
  </main>
</div>
