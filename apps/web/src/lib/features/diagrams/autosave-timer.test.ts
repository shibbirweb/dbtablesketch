// Autosave timing (PG-17.1): a second after the last change, at least every 20 seconds while
// changes go on, and one save at a time.
import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";

import { AutosaveTimer } from "./autosave-timer.ts";

describe("AutosaveTimer", () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  test("PG-17.1 saves a second after the last change", async () => {
    const save = vi.fn(async () => undefined);
    const timer = new AutosaveTimer({ save });
    timer.noteChange();
    await vi.advanceTimersByTimeAsync(600);
    timer.noteChange();
    await vi.advanceTimersByTimeAsync(900);
    expect(save).not.toHaveBeenCalled();
    await vi.advanceTimersByTimeAsync(100);
    expect(save).toHaveBeenCalledTimes(1);
    await vi.advanceTimersByTimeAsync(30_000);
    expect(save).toHaveBeenCalledTimes(1);
  });

  test("PG-17.1 saves at least every 20 seconds while changes go on", async () => {
    const save = vi.fn(async () => undefined);
    const timer = new AutosaveTimer({ save });
    // A change every half second never leaves a quiet second.
    for (let elapsed = 0; elapsed < 19_500; elapsed += 500) {
      timer.noteChange();
      await vi.advanceTimersByTimeAsync(500);
    }
    expect(save).not.toHaveBeenCalled();
    timer.noteChange();
    await vi.advanceTimersByTimeAsync(500);
    expect(save).toHaveBeenCalledTimes(1);
    for (let elapsed = 0; elapsed < 20_000; elapsed += 500) {
      timer.noteChange();
      await vi.advanceTimersByTimeAsync(500);
    }
    expect(save).toHaveBeenCalledTimes(2);
  });

  test("one save runs at a time and a change during it saves again after", async () => {
    let finishSave: () => void = () => undefined;
    let runningSaves = 0;
    let mostRunningSaves = 0;
    const save = vi.fn(() => {
      runningSaves += 1;
      mostRunningSaves = Math.max(mostRunningSaves, runningSaves);
      return new Promise<void>((resolve) => {
        finishSave = () => {
          runningSaves -= 1;
          resolve();
        };
      });
    });
    const timer = new AutosaveTimer({ save });
    timer.noteChange();
    await vi.advanceTimersByTimeAsync(1000);
    expect(save).toHaveBeenCalledTimes(1);
    timer.noteChange();
    await vi.advanceTimersByTimeAsync(1000);
    expect(save).toHaveBeenCalledTimes(1);
    finishSave();
    await vi.advanceTimersByTimeAsync(0);
    expect(save).toHaveBeenCalledTimes(2);
    finishSave();
    await vi.advanceTimersByTimeAsync(0);
    expect(mostRunningSaves).toBe(1);
  });

  test("DM-05.6 a new longest wait takes effect at once, restarting a running one", async () => {
    const save = vi.fn(async () => undefined);
    const timer = new AutosaveTimer({ save, longestWaitMilliseconds: 20_000 });
    for (let elapsed = 0; elapsed < 10_000; elapsed += 500) {
      timer.noteChange();
      await vi.advanceTimersByTimeAsync(500);
    }
    // Ten seconds into a 20 second wait, the interval becomes a minute from now.
    timer.setLongestWaitMilliseconds(60_000);
    for (let elapsed = 0; elapsed < 59_500; elapsed += 500) {
      timer.noteChange();
      await vi.advanceTimersByTimeAsync(500);
    }
    expect(save).not.toHaveBeenCalled();
    timer.noteChange();
    await vi.advanceTimersByTimeAsync(500);
    expect(save).toHaveBeenCalledTimes(1);

    // The same length again changes nothing; a shorter one is used by the next wait.
    timer.setLongestWaitMilliseconds(60_000);
    timer.setLongestWaitMilliseconds(5000);
    for (let elapsed = 0; elapsed < 5000; elapsed += 500) {
      timer.noteChange();
      await vi.advanceTimersByTimeAsync(500);
    }
    expect(save).toHaveBeenCalledTimes(2);
    timer.cancel();
  });

  test("cancel stops a waiting save", async () => {
    const save = vi.fn(async () => undefined);
    const timer = new AutosaveTimer({ save });
    timer.noteChange();
    await vi.advanceTimersByTimeAsync(500);
    timer.cancel();
    await vi.advanceTimersByTimeAsync(30_000);
    expect(save).not.toHaveBeenCalled();
  });

  test("SV-06.11 a failed save is tried again after 20 seconds without new changes", async () => {
    const save = vi.fn(async () => undefined);
    const timer = new AutosaveTimer({ save });
    timer.retryLater();
    await vi.advanceTimersByTimeAsync(19_900);
    expect(save).not.toHaveBeenCalled();
    await vi.advanceTimersByTimeAsync(100);
    expect(save).toHaveBeenCalledTimes(1);
    await vi.advanceTimersByTimeAsync(60_000);
    expect(save).toHaveBeenCalledTimes(1);

    // A change still saves after the quiet second, and takes the waiting try with it.
    timer.retryLater();
    timer.noteChange();
    await vi.advanceTimersByTimeAsync(1000);
    expect(save).toHaveBeenCalledTimes(2);
    await vi.advanceTimersByTimeAsync(60_000);
    expect(save).toHaveBeenCalledTimes(2);

    timer.retryLater();
    timer.cancel();
    await vi.advanceTimersByTimeAsync(60_000);
    expect(save).toHaveBeenCalledTimes(2);
  });
});
