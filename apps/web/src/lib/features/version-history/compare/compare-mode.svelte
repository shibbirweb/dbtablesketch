<script lang="ts">
  // Compare mode (VH-05): two versions of a diagram drawn as one read-only canvas with what was
  // added, changed and removed marked, under its bar. It works in a core session of its own on
  // the two files it is given, so the open diagram is not touched and nothing is saved. The same
  // changes are shown as a list too (VH-08.1); the canvas stays behind it with its view.
  import "#lib/features/canvas-ui/change-marks.css";

  import { onMount } from "svelte";

  import { appVersion } from "#lib/app-info.ts";
  import { startCoreWorker } from "#lib/core";
  import ReadOnlyCanvas, { type CanvasPlace } from "#lib/features/shell/read-only-canvas.svelte";
  import { editorMessages } from "#lib/i18n/editor-messages.ts";
  import { CoreSession } from "#lib/state/core-session.svelte.ts";

  import ChangeList from "./change-list.svelte";
  import CompareBar from "./compare-bar.svelte";
  import { compareSides, type Comparison } from "./compare-marks.ts";
  import type { CompareView } from "./compare-view.ts";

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
  let view = $state<CompareView>("canvas");
  let isUnchangedShown = $state(false);
  /** Where the list was, for when it is shown again. */
  let listScrollTop = $state(0);
  /** A change stepped to in the list, which the canvas goes to once it is shown. */
  let placeToShow: CanvasPlace | null = null;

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

  /** Goes to the next or the previous change, round at the ends, and shows it. */
  function step(direction: 1 | -1): void {
    const changeCount = comparison?.changes.length ?? 0;
    if (!comparison || changeCount === 0) {
      return;
    }
    const start = changeIndex ?? (direction === 1 ? -1 : 0);
    changeIndex = (start + direction + changeCount) % changeCount;
    placeToShow = comparison.placeOf(comparison.changes[changeIndex]!);
    if (view === "canvas") {
      showPlace();
    }
  }

  function showPlace(): void {
    if (placeToShow) {
      canvas?.locate(placeToShow);
      placeToShow = null;
    }
  }

  function showView(newView: CompareView): void {
    view = newView;
    if (newView === "canvas") {
      showPlace();
    }
  }

  /** A row's Show on canvas. Its button goes with the list, so focus goes to the screen. */
  function showOnCanvas(place: CanvasPlace, shownChangeIndex: number | null): void {
    changeIndex = shownChangeIndex;
    placeToShow = place;
    showView("canvas");
    screen?.focus();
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
    {view}
    onView={showView}
    {isUnchangedShown}
    onShowUnchanged={(isShown) => (isUnchangedShown = isShown)}
    onPrevious={() => step(-1)}
    onNext={() => step(1)}
    {onExit}
  />
  <main class="relative flex min-h-0 min-w-0 flex-1">
    {#if comparison}
      <!-- Covered by the list, not taken away, so its view is still there after it. The browser skips
           what is hidden this way, or `inert` would restyle every drawn table in one long task. -->
      <div
        class="isolate flex min-h-0 min-w-0 flex-1 {view === 'list'
          ? '[content-visibility:hidden]'
          : ''}"
        inert={view === "list"}
      >
        <ReadOnlyCanvas
          bind:this={canvas}
          {session}
          changeMarks={comparison.marks}
          isCovered={view === "list"}
        />
      </div>
      {#if view === "list"}
        <div class="absolute inset-0 z-10">
          <ChangeList
            {comparison}
            {baseName}
            {otherName}
            {isUnchangedShown}
            currentChangeIndex={changeIndex}
            startScrollTop={listScrollTop}
            onScroll={(scrollTop) => (listScrollTop = scrollTop)}
            onShowOnCanvas={showOnCanvas}
          />
        </div>
      {/if}
    {:else if problem !== null}
      <div role="alert" class="m-auto max-w-md p-6 text-center text-sm">
        <p class="font-medium">{labels.failed}</p>
        <p class="mt-1 wrap-anywhere text-muted-foreground">{problem}</p>
      </div>
    {/if}
  </main>
</div>
