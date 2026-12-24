// Draws the docs' long lists a step at a time, so that opening the docs of a diagram with thousands
// of tables never holds the page (DC-01.6). What is not drawn yet is one element as high as its rows
// will be. Each frame draws the one nearest to what is in view, until everything is in the page and
// the browser's own search finds it.

/** Draws what a placeholder stands for. */
type Draw = () => void;

const waiting = new Map<Element, Draw>();
let requestedFrame: number | null = null;

/** How far an element is above or below the window; endless for one that is not shown. */
function distanceFromWindow(element: Element): number {
  const { top, bottom, height } = element.getBoundingClientRect();
  return height === 0 ? Infinity : Math.max(0, top - window.innerHeight, -bottom);
}

function drawNearest() {
  requestedFrame = null;
  let nearest: Element | null = null;
  let nearestDistance = Infinity;
  for (const element of waiting.keys()) {
    const distance = distanceFromWindow(element);
    if (nearest === null || distance < nearestDistance) {
      nearest = element;
      nearestDistance = distance;
    }
  }
  if (nearest !== null) {
    const draw = waiting.get(nearest)!;
    waiting.delete(nearest);
    draw();
  }
  requestNextStep();
}

function requestNextStep() {
  if (waiting.size > 0) {
    requestedFrame ??= requestAnimationFrame(drawNearest);
  }
}

/** Has a placeholder drawn in a frame of its own; the answer takes it back. */
export function drawInStep(placeholder: Element, draw: Draw): () => void {
  waiting.set(placeholder, draw);
  requestNextStep();
  return () => waiting.delete(placeholder);
}

/** Resolves in a task of its own, so that what ran before it and what runs after are two. */
export function nextTask(): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, 0));
}
