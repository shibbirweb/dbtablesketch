// ViewportState (11-ui-architecture.md, State): where the canvas looks (x, y, zoom) and how big
// it is, saved per diagram in browser storage. The canvas owns the real viewport (Svelte Flow);
// it reports every move here and attaches a driver, so commands (zoom keys, fit to view, locate)
// can move the view without knowing Svelte Flow.
import type { Rect } from "@dbtablesketch/core-protocol";
import { getContext, setContext } from "svelte";

export type Viewport = { x: number; y: number; zoom: number };

export type ViewportDriver = {
  /** Moves the view, gliding over `duration` milliseconds (0 moves at once). */
  setViewport(viewport: Viewport, duration: number): void;
  /** Whether the whole diagram has too many tables to glide past whole screens of them. */
  isLargeDiagram(): boolean;
};

/** Pinch and wheel zoom anywhere between these (CV-01.2). */
export const minimumZoom = 0.1;
export const maximumZoom = 2;
/** Zoom steps for the buttons and the `=` and `-` keys (CV-17.2). */
export const zoomSteps = [0.1, 0.25, 0.33, 0.5, 0.67, 0.75, 0.9, 1, 1.1, 1.25, 1.5, 2];
/**
 * Space fit to view leaves around the diagram, in screen pixels, as in the design preview: 40 on
 * each side across and 64 above and below (CV-17.1).
 */
const fitMarginAcross = 40;
const fitMarginDown = 64;
/**
 * Fit to view puts the diagram this many diagram units above the middle of the view, as the
 * design preview does (CV-17.1).
 */
const fitCentreLift = 24;
/**
 * Fit to view (and zoom to selection) never zooms out below this, as in the design preview, so
 * names stay readable; a larger diagram is centred and the rest is a pan away (CV-17.1).
 */
export const lowestFitZoom = 0.45;
const glideMilliseconds = 180;
/**
 * In a large diagram a box further away than this many screens is gone to at once: a glide would
 * pass whole screens of tables in each frame, all drawn for nothing (CM-03.6).
 */
const longestGlideInScreens = 2;
const contextKey = Symbol("viewport-state");

function storageKey(diagramId: string): string {
  return `dbtablesketch.viewport.${diagramId}`;
}

export function clampZoom(zoom: number): number {
  return Math.min(maximumZoom, Math.max(minimumZoom, zoom));
}

function prefersReducedMotion(): boolean {
  return (
    typeof window !== "undefined" && window.matchMedia("(prefers-reduced-motion: reduce)").matches
  );
}

export class ViewportState {
  x = $state(0);
  y = $state(0);
  zoom = $state(1);
  /** The canvas size in screen pixels. */
  width = $state(0);
  height = $state(0);
  readonly #diagramId: string | null;
  readonly #startView: Viewport | null;
  #driver: ViewportDriver | null = null;
  #saveTimer: ReturnType<typeof setTimeout> | null = null;
  /** Where a glide is heading, so a key pressed during it steps on from there. */
  #glideTarget: Viewport | null = null;
  #glideTimer: ReturnType<typeof setTimeout> | null = null;

  /**
   * Without a diagram id the view is not saved: every opening starts at `startView`, or fits the
   * diagram (VH-03.2).
   */
  constructor(diagramId: string | null, startView: Viewport | null = null) {
    this.#diagramId = diagramId;
    this.#startView = startView;
  }

  /** Without a driver (the canvas left the page) the view is saved at once, so it comes back. */
  attach(driver: ViewportDriver | null): void {
    this.#driver = driver;
    if (driver === null && this.#saveTimer) {
      clearTimeout(this.#saveTimer);
      this.#save();
    }
  }

  /** The viewport saved for this diagram, or null the first time it is opened. */
  restore(): Viewport | null {
    if (this.#diagramId === null) {
      return this.#startView;
    }
    try {
      const saved = JSON.parse(
        localStorage.getItem(storageKey(this.#diagramId)) ?? "null",
      ) as Viewport | null;
      if (saved && [saved.x, saved.y, saved.zoom].every(Number.isFinite)) {
        return { x: saved.x, y: saved.y, zoom: clampZoom(saved.zoom) };
      }
    } catch {
      // Blocked or broken storage: start with fit to view.
    }
    return null;
  }

  /** The canvas reports where it looks; the viewport is saved shortly after it stops moving. */
  update(viewport: Viewport): void {
    this.x = viewport.x;
    this.y = viewport.y;
    this.zoom = viewport.zoom;
    if (this.#diagramId === null) {
      return;
    }
    if (this.#saveTimer) {
      clearTimeout(this.#saveTimer);
    }
    this.#saveTimer = setTimeout(() => this.#save(), 300);
  }

  resize(width: number, height: number): void {
    this.width = width;
    this.height = height;
  }

  /** The diagram rectangle on screen, or the one a running glide ends on. */
  viewRect(): Rect {
    const { x, y, zoom } = this.#glideTarget ?? this;
    return { x: -x / zoom, y: -y / zoom, w: this.width / zoom, h: this.height / zoom };
  }

  /** The zoom on screen, or the one a running glide ends on. */
  #currentZoom(): number {
    return this.#glideTarget?.zoom ?? this.zoom;
  }

  /** The diagram point in the middle of the view, where keyboard adds go. */
  viewCenter(): { x: number; y: number } {
    const rect = this.viewRect();
    return { x: rect.x + rect.w / 2, y: rect.y + rect.h / 2 };
  }

  zoomIn(): void {
    const next = zoomSteps.find((step) => step > this.#currentZoom() + 0.001);
    if (next !== undefined) {
      this.zoomTo(next);
    }
  }

  zoomOut(): void {
    const next = [...zoomSteps].reverse().find((step) => step < this.#currentZoom() - 0.001);
    if (next !== undefined) {
      this.zoomTo(next);
    }
  }

  /** Zooms around the middle of the view. */
  zoomTo(zoom: number): void {
    const center = this.viewCenter();
    const nextZoom = clampZoom(zoom);
    this.#move({
      x: this.width / 2 - center.x * nextZoom,
      y: this.height / 2 - center.y * nextZoom,
      zoom: nextZoom,
    });
  }

  /**
   * Shows the whole box with the design preview's margins, at 100% at most and `lowestFitZoom` at
   * least, centred as the preview centres it (CV-17.1). Opening a diagram fits at once (`isInstant`), so a glide never runs into the first
   * pan or zoom.
   */
  fitTo(bounds: Rect | null, isInstant = false): void {
    const move = (viewport: Viewport) => (isInstant ? this.#jump(viewport) : this.#move(viewport));
    if (!bounds || this.width === 0 || this.height === 0) {
      move({ x: this.width / 2, y: this.height / 2, zoom: 1 });
      return;
    }
    const zoom = clampZoom(
      Math.min(
        1,
        Math.max(
          lowestFitZoom,
          Math.min(
            (this.width - fitMarginAcross * 2) / Math.max(bounds.w, 1),
            (this.height - fitMarginDown * 2) / Math.max(bounds.h, 1),
          ),
        ),
      ),
    );
    move({
      x: this.width / 2 - (bounds.x + bounds.w / 2) * zoom,
      y: this.height / 2 - (bounds.y + bounds.h / 2 + fitCentreLift) * zoom,
      zoom,
    });
  }

  /**
   * Puts a box in the middle of the view at the current zoom. It glides at any distance, as the
   * design preview does, except to a box far away in a large diagram.
   */
  centerOn(box: Rect): void {
    const zoom = this.#currentZoom();
    const target = {
      x: this.width / 2 - (box.x + box.w / 2) * zoom,
      y: this.height / 2 - (box.y + box.h / 2) * zoom,
      zoom,
    };
    const isFar =
      Math.abs(target.x - this.x) > this.width * longestGlideInScreens ||
      Math.abs(target.y - this.y) > this.height * longestGlideInScreens;
    if (isFar && this.#driver?.isLargeDiagram()) {
      // The canvas takes its drawing away first; until then the view counts as being there.
      this.#headFor(target, 0);
    } else {
      this.#move(target);
    }
  }

  /**
   * Puts a diagram point in the middle of the view at once, at the current zoom: the minimap's
   * click and drag (CV-04.2), which follows the pointer, so it never glides.
   */
  jumpTo(diagramX: number, diagramY: number): void {
    const zoom = this.#currentZoom();
    this.#jump({
      x: this.width / 2 - diagramX * zoom,
      y: this.height / 2 - diagramY * zoom,
      zoom,
    });
  }

  #move(viewport: Viewport): void {
    const duration = prefersReducedMotion() ? 0 : glideMilliseconds;
    if (duration === 0) {
      this.#jump(viewport);
      return;
    }
    this.#headFor(viewport, duration);
  }

  #headFor(viewport: Viewport, duration: number): void {
    this.#glideTarget = viewport;
    if (this.#glideTimer) {
      clearTimeout(this.#glideTimer);
    }
    this.#glideTimer = setTimeout(() => (this.#glideTarget = null), glideMilliseconds + 50);
    this.#driver?.setViewport(viewport, duration);
  }

  #jump(viewport: Viewport): void {
    this.#glideTarget = null;
    this.#driver?.setViewport(viewport, 0);
  }

  #save(): void {
    this.#saveTimer = null;
    if (this.#diagramId === null) {
      return;
    }
    try {
      localStorage.setItem(
        storageKey(this.#diagramId),
        JSON.stringify({ x: this.x, y: this.y, zoom: this.zoom }),
      );
    } catch {
      // Storage can be blocked; the view then starts with fit to view next time.
    }
  }
}

export function provideViewportState(viewport: ViewportState): ViewportState {
  return setContext(contextKey, viewport);
}

export function useViewportState(): ViewportState {
  return getContext<ViewportState>(contextKey);
}
