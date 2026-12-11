// When Svelte Flow's viewport is a layer of its own (PF-01.4): while the view pans at one zoom,
// so each step moves that layer on the compositor instead of painting every table and line
// again. Not before the view moves (a click changes nothing), not once the move changes the zoom
// (text would show at the scale the layer was drawn at), and not after the move ends.

export class PanLayer {
  #startZoom = 0;
  #hasZoomed = false;

  /** A pan or zoom starts at this zoom. */
  start(zoom: number): void {
    this.#startZoom = zoom;
    this.#hasZoomed = false;
  }

  /** The view moved to this zoom; whether the viewport is a layer of its own now. */
  isLayeredAfterMove(zoom: number): boolean {
    if (zoom !== this.#startZoom) {
      this.#hasZoomed = true;
    }
    return !this.#hasZoomed;
  }
}
