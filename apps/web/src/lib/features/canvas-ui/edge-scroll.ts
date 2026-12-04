// Scrolling at the view's edge, the design preview's: while an object, a new line or the lasso is
// dragged within `edgeScrollZone` screen pixels of an edge of the view (or past it), the view
// scrolls that way by `edgeScrollSpeed` pixels a frame, so objects can go anywhere. Shared by
// both canvases; the real canvas runs it through `EdgeScroller`.
export const edgeScrollZone = 40;
export const edgeScrollSpeed = 14;

export type ScreenPointer = { clientX: number; clientY: number };
export type ScreenRectangle = { left: number; right: number; top: number; bottom: number };
export type EdgeScrollDirection = { horizontal: -1 | 0 | 1; vertical: -1 | 0 | 1 };

/** Which way the view scrolls for a pointer at this place: -1 toward the left or top edge. */
export function edgeScrollDirection(
  pointer: ScreenPointer,
  view: ScreenRectangle,
): EdgeScrollDirection {
  const horizontal =
    pointer.clientX < view.left + edgeScrollZone
      ? -1
      : pointer.clientX > view.right - edgeScrollZone
        ? 1
        : 0;
  const vertical =
    pointer.clientY < view.top + edgeScrollZone
      ? -1
      : pointer.clientY > view.bottom - edgeScrollZone
        ? 1
        : 0;
  return { horizontal, vertical };
}

export type EdgeScrollerOptions = {
  /** The view's box on screen, or null once it is gone. */
  viewRectangle: () => ScreenRectangle | null;
  /** Scrolls the view by this many screen pixels (positive: toward the right and the bottom). */
  scrollBy: (deltaX: number, deltaY: number) => void | Promise<unknown>;
  requestFrame?: (step: () => void) => number;
  cancelFrame?: (frame: number) => void;
};

/**
 * The preview's edge scrolling as a loop: `track` with every pointer move of a drag, `stop` when
 * it ends. Each frame the pointer is near an edge, the view scrolls one step and `follow` applies
 * the drag again at the same pointer, so the dragged object stays under it. The loop ends once
 * the pointer leaves the edge zone and starts again with the next move, as in the preview.
 */
export class EdgeScroller {
  readonly #options: EdgeScrollerOptions;
  readonly #requestFrame: (step: () => void) => number;
  readonly #cancelFrame: (frame: number) => void;
  #pointer: ScreenPointer | null = null;
  #follow: ((pointer: ScreenPointer) => void) | null = null;
  #frame = 0;

  constructor(options: EdgeScrollerOptions) {
    this.#options = options;
    this.#requestFrame = options.requestFrame ?? ((step) => requestAnimationFrame(step));
    this.#cancelFrame = options.cancelFrame ?? ((frame) => cancelAnimationFrame(frame));
  }

  /** The drag's pointer moved; `follow` re-applies the drag at a pointer after a scroll step. */
  track(pointer: ScreenPointer, follow: (pointer: ScreenPointer) => void): void {
    this.#pointer = { clientX: pointer.clientX, clientY: pointer.clientY };
    this.#follow = follow;
    if (this.#frame === 0) {
      this.#frame = this.#requestFrame(this.#step);
    }
  }

  /** The drag ended: no more scrolling. */
  stop(): void {
    this.#cancelFrame(this.#frame);
    this.#frame = 0;
    this.#pointer = null;
    this.#follow = null;
  }

  readonly #step = async (): Promise<void> => {
    this.#frame = 0;
    const pointer = this.#pointer;
    const follow = this.#follow;
    const view = this.#options.viewRectangle();
    if (!pointer || !follow || !view) {
      return;
    }
    const { horizontal, vertical } = edgeScrollDirection(pointer, view);
    if (horizontal === 0 && vertical === 0) {
      return;
    }
    // The next frame is asked for first, so a `track` from inside `follow` (the replayed move)
    // does not start a second loop.
    this.#frame = this.#requestFrame(this.#step);
    await this.#options.scrollBy(horizontal * edgeScrollSpeed, vertical * edgeScrollSpeed);
    if (this.#follow === follow) {
      follow(pointer);
    }
  };
}
