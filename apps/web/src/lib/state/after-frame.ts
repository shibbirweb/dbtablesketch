// Work split over frames, so that no task of the page grows long on a large diagram (CM-03.6).

/**
 * Runs `work` once the next frame is on screen, in a task of its own: what an animation frame's
 * callback changes is still styled, laid out and painted in that same task. `work` gets the frame's
 * own time, which unlike the time it runs at does not vary with what else the page does. Returns
 * what cancels it.
 */
export function afterFrame(work: (frameTime: number) => void): () => void {
  let timer: ReturnType<typeof setTimeout> | undefined;
  const frame = requestAnimationFrame((frameTime) => {
    timer = setTimeout(() => work(frameTime), 0);
  });
  return () => {
    cancelAnimationFrame(frame);
    clearTimeout(timer);
  };
}
