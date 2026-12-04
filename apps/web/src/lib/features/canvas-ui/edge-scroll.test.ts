import { describe, expect, test } from "vitest";

import {
  EdgeScroller,
  edgeScrollDirection,
  edgeScrollSpeed,
  edgeScrollZone,
  type ScreenPointer,
} from "./edge-scroll.ts";

const view = { left: 100, right: 900, top: 50, bottom: 650 };

/** Frames run by hand, so each step of the loop can be checked. */
function manualFrames() {
  let nextFrame = 1;
  const waiting = new Map<number, () => void>();
  return {
    requestFrame: (step: () => void) => {
      const frame = nextFrame;
      nextFrame += 1;
      waiting.set(frame, step);
      return frame;
    },
    cancelFrame: (frame: number) => {
      waiting.delete(frame);
    },
    get waitingCount() {
      return waiting.size;
    },
    async runFrame() {
      const steps = [...waiting.values()];
      waiting.clear();
      for (const step of steps) {
        step();
      }
      await Promise.resolve();
      await Promise.resolve();
    },
  };
}

function scrollerWithFrames() {
  const frames = manualFrames();
  const scrolls: Array<[number, number]> = [];
  const scroller = new EdgeScroller({
    viewRectangle: () => view,
    scrollBy: (deltaX, deltaY) => {
      scrolls.push([deltaX, deltaY]);
    },
    requestFrame: frames.requestFrame,
    cancelFrame: frames.cancelFrame,
  });
  return { frames, scrolls, scroller };
}

describe("edgeScrollDirection", () => {
  test("CV-01.4 scrolls toward an edge the pointer is within 40 px of, or past", () => {
    expect(edgeScrollZone).toBe(40);
    expect(edgeScrollDirection({ clientX: 500, clientY: 300 }, view)).toEqual({
      horizontal: 0,
      vertical: 0,
    });
    expect(edgeScrollDirection({ clientX: 139, clientY: 300 }, view)).toEqual({
      horizontal: -1,
      vertical: 0,
    });
    expect(edgeScrollDirection({ clientX: 140, clientY: 300 }, view)).toEqual({
      horizontal: 0,
      vertical: 0,
    });
    expect(edgeScrollDirection({ clientX: 861, clientY: 611 }, view)).toEqual({
      horizontal: 1,
      vertical: 1,
    });
    expect(edgeScrollDirection({ clientX: 2000, clientY: 0 }, view)).toEqual({
      horizontal: 1,
      vertical: -1,
    });
  });
});

describe("EdgeScroller", () => {
  test("CV-01.4 scrolls a fixed step each frame near the edge and follows the drag after each", async () => {
    const { frames, scrolls, scroller } = scrollerWithFrames();
    const followed: ScreenPointer[] = [];
    scroller.track({ clientX: 890, clientY: 300 }, (pointer) => followed.push(pointer));
    await frames.runFrame();
    await frames.runFrame();
    expect(scrolls).toEqual([
      [edgeScrollSpeed, 0],
      [edgeScrollSpeed, 0],
    ]);
    expect(edgeScrollSpeed).toBe(14);
    expect(followed).toEqual([
      { clientX: 890, clientY: 300 },
      { clientX: 890, clientY: 300 },
    ]);
  });

  test("CV-01.4 the same step however deep into the edge zone the pointer is", async () => {
    const { frames, scrolls, scroller } = scrollerWithFrames();
    scroller.track({ clientX: 101, clientY: 649 }, () => {});
    await frames.runFrame();
    scroller.track({ clientX: 139, clientY: 612 }, () => {});
    await frames.runFrame();
    expect(scrolls).toEqual([
      [-edgeScrollSpeed, edgeScrollSpeed],
      [-edgeScrollSpeed, edgeScrollSpeed],
    ]);
  });

  test("CV-01.4 stops once the pointer leaves the edge zone, and when the drag ends", async () => {
    const { frames, scrolls, scroller } = scrollerWithFrames();
    scroller.track({ clientX: 500, clientY: 300 }, () => {});
    await frames.runFrame();
    expect(scrolls).toEqual([]);
    expect(frames.waitingCount).toBe(0);
    scroller.track({ clientX: 500, clientY: 640 }, () => {});
    await frames.runFrame();
    expect(scrolls).toEqual([[0, edgeScrollSpeed]]);
    scroller.stop();
    expect(frames.waitingCount).toBe(0);
    await frames.runFrame();
    expect(scrolls).toEqual([[0, edgeScrollSpeed]]);
  });

  test("CV-01.4 a move replayed by the follow step does not start a second loop", async () => {
    const { frames, scrolls, scroller } = scrollerWithFrames();
    const follow = (pointer: ScreenPointer) => scroller.track(pointer, follow);
    scroller.track({ clientX: 120, clientY: 300 }, follow);
    await frames.runFrame();
    expect(frames.waitingCount).toBe(1);
    await frames.runFrame();
    expect(scrolls).toEqual([
      [-edgeScrollSpeed, 0],
      [-edgeScrollSpeed, 0],
    ]);
  });
});
