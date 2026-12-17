// The thumbnail uploader's timing on a fake clock (DM-01.6): at once after the first save, then
// at most once every 60 seconds, once more before leaving, and never a thrown failure.
import { describe, expect, test } from "vitest";

import { ThumbnailUploader } from "./thumbnail-uploader.ts";

type FakeTimer = { runAt: number; run: () => void };

/** A clock that moves only when the test moves it, with timers that run when their time comes. */
function fakeClock() {
  let currentTime = 1_000_000;
  const timers = new Set<FakeTimer>();
  return {
    now: () => currentTime,
    setTimer: (run: () => void, delayMilliseconds: number) => {
      const timer = { runAt: currentTime + delayMilliseconds, run };
      timers.add(timer);
      return timer as unknown as ReturnType<typeof setTimeout>;
    },
    clearTimer: (timer: ReturnType<typeof setTimeout>) => {
      timers.delete(timer as unknown as FakeTimer);
    },
    advance: (milliseconds: number) => {
      currentTime += milliseconds;
      for (const timer of [...timers]) {
        if (timer.runAt <= currentTime) {
          timers.delete(timer);
          timer.run();
        }
      }
    },
  };
}

/** Lets the uploader's awaited render and upload finish. */
async function settle(): Promise<void> {
  for (let turn = 0; turn < 10; turn += 1) {
    await Promise.resolve();
  }
}

function uploaderWith(
  options: {
    render?: () => Promise<Blob | null>;
    upload?: (revision: number, image: Blob) => Promise<void>;
  } = {},
) {
  const clock = fakeClock();
  const uploadedRevisions: number[] = [];
  let renderCount = 0;
  const uploader = new ThumbnailUploader({
    render:
      options.render ??
      (async () => {
        renderCount += 1;
        return new Blob(["image"], { type: "image/webp" });
      }),
    upload:
      options.upload ??
      (async (revision) => {
        uploadedRevisions.push(revision);
      }),
    now: clock.now,
    setTimer: clock.setTimer,
    clearTimer: clock.clearTimer,
  });
  return { uploader, clock, uploadedRevisions, renderCount: () => renderCount };
}

describe("ThumbnailUploader", () => {
  test("DM-01.6 the first save uploads its thumbnail at once", async () => {
    const { uploader, uploadedRevisions } = uploaderWith();

    uploader.saved(2);
    await settle();

    expect(uploadedRevisions).toEqual([2]);
  });

  test("DM-01.6 a second save 10 seconds later waits for the end of the 60 seconds", async () => {
    const { uploader, clock, uploadedRevisions } = uploaderWith();

    uploader.saved(2);
    await settle();
    clock.advance(10_000);
    uploader.saved(3);
    await settle();
    expect(uploadedRevisions).toEqual([2]);

    clock.advance(49_999);
    await settle();
    expect(uploadedRevisions).toEqual([2]);

    clock.advance(1);
    await settle();
    expect(uploadedRevisions).toEqual([2, 3]);
  });

  test("DM-01.6 three saves in 60 seconds give two uploads, the second with the newest revision", async () => {
    const { uploader, clock, uploadedRevisions, renderCount } = uploaderWith();

    uploader.saved(2);
    await settle();
    clock.advance(5_000);
    uploader.saved(3);
    clock.advance(5_000);
    uploader.saved(4);
    clock.advance(60_000);
    await settle();

    expect(uploadedRevisions).toEqual([2, 4]);
    expect(renderCount()).toBe(2);
  });

  test("DM-01.6 a save after the 60 seconds uploads at once again", async () => {
    const { uploader, clock, uploadedRevisions } = uploaderWith();

    uploader.saved(2);
    await settle();
    clock.advance(61_000);
    uploader.saved(3);
    await settle();

    expect(uploadedRevisions).toEqual([2, 3]);
  });

  test("DM-01.6 flush uploads a waiting revision and drops its timer", async () => {
    const { uploader, clock, uploadedRevisions } = uploaderWith();

    uploader.saved(2);
    await settle();
    clock.advance(1_000);
    uploader.saved(3);
    expect(uploader.hasPendingWork).toBe(true);

    await uploader.flush();
    await settle();
    expect(uploadedRevisions).toEqual([2, 3]);
    expect(uploader.hasPendingWork).toBe(false);

    clock.advance(60_000);
    await settle();
    expect(uploadedRevisions).toEqual([2, 3]);
  });

  test("DM-01.6 flush uploads nothing when no revision waits", async () => {
    const { uploader, uploadedRevisions, renderCount } = uploaderWith();

    await uploader.flush();
    await settle();

    expect(uploadedRevisions).toEqual([]);
    expect(renderCount()).toBe(0);
  });

  test("DM-01.6 flush waits for a render that runs", async () => {
    let finishRender!: (image: Blob) => void;
    const { uploader, uploadedRevisions } = uploaderWith({
      render: () => new Promise((resolve) => (finishRender = resolve)),
    });
    uploader.saved(2);
    let isFlushed = false;
    const flushing = uploader.flush().then(() => (isFlushed = true));
    await settle();
    expect(isFlushed).toBe(false);

    finishRender(new Blob(["image"], { type: "image/webp" }));
    await flushing;
    await settle();

    expect(uploadedRevisions).toEqual([2]);
  });

  test("DM-01.6 a failing upload or render never throws, and the next save tries again", async () => {
    const failedUpload = uploaderWith({
      upload: async () => {
        throw new Error("upload failed");
      },
    });
    failedUpload.uploader.saved(2);
    await settle();
    await expect(failedUpload.uploader.flush()).resolves.toBeUndefined();

    let renderCount = 0;
    const failedRender = uploaderWith({
      render: () => {
        renderCount += 1;
        throw new Error("render failed");
      },
    });
    failedRender.uploader.saved(2);
    await settle();
    await expect(failedRender.uploader.flush()).resolves.toBeUndefined();
    failedRender.clock.advance(60_000);
    failedRender.uploader.saved(3);
    await settle();

    expect(renderCount).toBe(2);
    expect(failedRender.uploadedRevisions).toEqual([]);
  });

  test("DM-01.6 an empty diagram renders nothing and uploads nothing", async () => {
    const { uploader, uploadedRevisions } = uploaderWith({ render: async () => null });

    uploader.saved(2);
    await settle();

    expect(uploadedRevisions).toEqual([]);
  });

  test("stop drops a waiting revision and later saves upload nothing", async () => {
    const { uploader, clock, uploadedRevisions } = uploaderWith();

    uploader.saved(2);
    await settle();
    clock.advance(1_000);
    uploader.saved(3);
    uploader.stop();
    clock.advance(60_000);
    uploader.saved(4);
    await uploader.flush();
    await settle();

    expect(uploadedRevisions).toEqual([2]);
  });
});
