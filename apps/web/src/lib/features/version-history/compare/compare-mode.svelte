<script lang="ts">
  // Compare mode (VH-05): two versions of a diagram drawn as one read-only canvas with what was
  // added, changed and removed marked, under its bar. It works in a core session of its own on
  // the files it is given, so the open diagram is not touched and nothing is saved. The same
  // changes are shown as a list too (VH-08.1); the canvas stays behind it with its view. Each side
  // is chosen in the bar (VH-08.2), and another pair keeps the view, List or Canvas and the switch.
  import "#lib/features/canvas-ui/change-marks.css";

  import { flushSync, onMount } from "svelte";

  import { toast } from "@dbtablesketch/ui/components/ui/sonner/index.js";

  import { appVersion } from "#lib/app-info.ts";
  import { startCoreWorker } from "#lib/core";
  import ReadOnlyCanvas, { type CanvasPlace } from "#lib/features/shell/read-only-canvas.svelte";
  import { editorMessages } from "#lib/i18n/editor-messages.ts";
  import { CoreSession } from "#lib/state/core-session.svelte.ts";
  import type { Viewport } from "#lib/state/viewport-state.svelte.ts";
  import type { VersionSummary } from "#lib/storage/version-storage.ts";

  import ChangeList from "./change-list.svelte";
  import CompareBar from "./compare-bar.svelte";
  import type { Comparison } from "./compare-marks.ts";
  import {
    isCurrentASide,
    offeredVersions,
    sideChoices,
    sideName,
    type CompareSide,
    type CompareSides,
  } from "./compare-side.ts";
  import type { CompareView } from "./compare-view.ts";
  import { ComparedPair } from "./compared-pair.svelte.ts";

  type Props = {
    /** The versions to choose from, newest first. */
    versions: readonly VersionSummary[];
    /** The sides it opens with. */
    startSides: CompareSides;
    /** Reads a side's file, or says in words why it cannot be read. */
    readSide: (side: CompareSide) => Promise<ArrayBuffer | string>;
    /** Whether the current diagram is a side, each time that changes. */
    onCurrentCompared?: (isCompared: boolean) => void;
    onExit: () => void;
    class?: string;
  };

  let {
    versions,
    startSides,
    readSide,
    onCurrentCompared,
    onExit,
    class: extraClass = "",
  }: Props = $props();
  const labels = editorMessages.versionHistory.compare;

  const session = new CoreSession(startCoreWorker());
  const started = session.start(appVersion);
  // Told by the pair that waits for it.
  started.catch(() => undefined);
  const pair = new ComparedPair({
    session,
    started,
    readSide: (side) => readSide(side),
    onNewPair: startNewPair,
    onRefused: (reason) => toast.error(reason),
  });
  const comparison = $derived(pair.shown?.comparison ?? null);
  let changeIndex = $state<number | null>(null);
  let canvas = $state<ReadOnlyCanvas | null>(null);
  let screen = $state<HTMLElement | null>(null);
  let view = $state<CompareView>("canvas");
  let isUnchangedShown = $state(false);
  /** Where the list was, for when it is shown again. */
  let listScrollTop = $state(0);
  /** A change stepped to in the list, which the canvas goes to once it is shown. */
  let placeToShow: CanvasPlace | null = null;

  /** Where the canvas looked, for the next pair's canvas; null until one was drawn. */
  let canvasView = $state.raw<Viewport | null>(null);
  /** The comparison the canvas was mounted for: below the list it could not measure itself. */
  let drawnComparison = $state.raw<Comparison | null>(null);
  const isCanvasMounted = $derived(view === "canvas" || drawnComparison === comparison);

  // --- The two sides ---

  /** Every version seen here, so one deleted meanwhile keeps its name while it is compared. */
  // eslint-disable-next-line svelte/prefer-svelte-reactivity -- only read where `versions` is
  const knownVersions = new Map<string, VersionSummary>();
  const usedSides = $derived([
    ...Object.values(pair.chosen),
    ...Object.values(pair.shown?.sides ?? {}),
  ]);
  const versionsToOffer = $derived.by(() => {
    for (const version of versions) {
      knownVersions.set(version.id, version);
    }
    return offeredVersions(versions, knownVersions, usedSides);
  });
  const choices = $derived(sideChoices(versionsToOffer));
  /** The names of the pair on the screen, which stays while another is compared. */
  const shownSides = $derived(pair.shown?.sides ?? pair.chosen);
  const baseName = $derived(sideName(shownSides.base, versionsToOffer));
  const otherName = $derived(sideName(shownSides.other, versionsToOffer));

  const isCurrentCompared = $derived(isCurrentASide(pair.chosen) || isCurrentASide(shownSides));
  $effect(() => onCurrentCompared?.(isCurrentCompared));

  function startNewPair(): void {
    canvasView = canvas?.currentView() ?? canvasView;
    changeIndex = null;
    placeToShow = null;
    listScrollTop = 0;
  }

  $effect(() => {
    if (view === "canvas") {
      drawnComparison = comparison;
    }
  });

  const currentChange = $derived.by(() => {
    const change = changeIndex === null ? undefined : comparison?.changes[changeIndex];
    return change && comparison && changeIndex !== null
      ? { index: changeIndex, text: comparison.describe(change) }
      : null;
  });

  onMount(() => {
    screen?.focus();
    void pair.choose(startSides);
    return () => {
      pair.close();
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
    if (placeToShow && canvas) {
      canvas.locate(placeToShow);
      placeToShow = null;
    }
  }

  function showView(newView: CompareView): void {
    view = newView;
    if (newView === "canvas") {
      // After a new pair the canvas is mounted only now.
      flushSync();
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

  /** Whether Escape is for the choices of a selector, which it closes. */
  function isSelectorOpen(target: EventTarget | null): boolean {
    return (
      target instanceof HTMLSelectElement &&
      CSS.supports("selector(:open)") &&
      target.matches(":open")
    );
  }

  /**
   * Escape leaves, before the canvas would clear its selection, but first closes an open menu or a
   * question the editor behind asks, such as about a revision conflict, or a selector's choices.
   */
  function leaveOnEscape(event: KeyboardEvent): void {
    if (
      event.key === "Escape" &&
      !event.defaultPrevented &&
      !isMenuOrQuestionOpen() &&
      !isSelectorOpen(event.target)
    ) {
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
    {choices}
    chosen={pair.chosen}
    onChoose={(sides) => void pair.choose(sides)}
    isComparing={pair.isComparing}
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
        {#if isCanvasMounted}
          {#key comparison}
            <ReadOnlyCanvas
              bind:this={canvas}
              {session}
              changeMarks={comparison.marks}
              startView={canvasView}
              isCovered={view === "list"}
            />
          {/key}
        {/if}
      </div>
      {#if view === "list"}
        <div class="absolute inset-0 z-10">
          {#key comparison}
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
          {/key}
        </div>
      {/if}
    {:else if pair.problem !== null}
      <div role="alert" class="m-auto max-w-md p-6 text-center text-sm">
        <p class="font-medium">{labels.failed}</p>
        <p class="mt-1 wrap-anywhere text-muted-foreground">{pair.problem}</p>
      </div>
    {/if}
  </main>
</div>
