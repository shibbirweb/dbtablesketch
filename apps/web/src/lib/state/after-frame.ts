// Work split over frames, so that no task of the page grows long on a large diagram (CM-03.6).

/**
 * Runs `work` once the next frame is on screen, in a task of its own: what an animation frame's
 * callback changes is still styled, laid out and painted in that same task. Returns what cancels it.
 */
export function afterFrame(work: () => void): () => void {
  let timer: ReturnType<typeof setTimeout> | undefined;
  const frame = requestAnimationFrame(() => {
    timer = setTimeout(work, 0);
  });
  return () => {
    cancelAnimationFrame(frame);
    clearTimeout(timer);
  };
}
