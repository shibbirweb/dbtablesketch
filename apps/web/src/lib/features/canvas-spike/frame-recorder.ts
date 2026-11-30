// SPIKE-01 (#305): records what a gesture costs on the main thread: every animation frame's
// time, long tasks (over 50 ms) and long animation frames. Playwright starts and stops it around
// a scripted pan, zoom or drag; the same numbers are what PF-01.4 checks in CI.

export type FrameReport = {
  durationMilliseconds: number;
  frameCount: number;
  framesPerSecond: number;
  /** Frame interval at the 50th, 95th and 99th percentile and the worst one. */
  medianFrameMilliseconds: number;
  p95FrameMilliseconds: number;
  p99FrameMilliseconds: number;
  worstFrameMilliseconds: number;
  /** Frames that took longer than 1.5 refresh intervals, as a share of the expected frames. */
  droppedFrameShare: number;
  longTaskCount: number;
  longestTaskMilliseconds: number;
  longTaskTotalMilliseconds: number;
  longAnimationFrameCount: number;
  longestAnimationFrameMilliseconds: number;
  /** Total blocking time: the part of every long task over 50 ms, summed. */
  totalBlockingMilliseconds: number;
};

function percentile(sorted: number[], share: number): number {
  if (sorted.length === 0) {
    return 0;
  }
  return sorted[Math.min(sorted.length - 1, Math.floor(sorted.length * share))]!;
}

export class FrameRecorder {
  private frameTimes: number[] = [];
  private longTasks: number[] = [];
  private longAnimationFrames: number[] = [];
  private startedAt = 0;
  private isRecording = false;
  private observers: PerformanceObserver[] = [];

  /** The display's refresh interval, measured once while idle (16.7 ms at 60 Hz). */
  refreshIntervalMilliseconds = 1000 / 60;

  async measureRefreshInterval(): Promise<number> {
    const stamps: number[] = [];
    await new Promise<void>((resolve) => {
      const step = (time: number) => {
        stamps.push(time);
        if (stamps.length < 61) {
          requestAnimationFrame(step);
        } else {
          resolve();
        }
      };
      requestAnimationFrame(step);
    });
    const intervals = stamps.slice(1).map((time, index) => time - stamps[index]!);
    intervals.sort((first, second) => first - second);
    this.refreshIntervalMilliseconds = percentile(intervals, 0.5);
    return this.refreshIntervalMilliseconds;
  }

  start(): void {
    this.frameTimes = [];
    this.longTasks = [];
    this.longAnimationFrames = [];
    this.isRecording = true;
    this.startedAt = performance.now();
    this.observe("longtask", (entry) => this.longTasks.push(entry.duration));
    this.observe("long-animation-frame", (entry) => this.longAnimationFrames.push(entry.duration));
    const step = (time: number) => {
      if (!this.isRecording) {
        return;
      }
      this.frameTimes.push(time);
      requestAnimationFrame(step);
    };
    requestAnimationFrame(step);
  }

  stop(): FrameReport {
    this.isRecording = false;
    for (const observer of this.observers) {
      for (const entry of observer.takeRecords()) {
        (entry.entryType === "longtask" ? this.longTasks : this.longAnimationFrames).push(entry.duration);
      }
      observer.disconnect();
    }
    this.observers = [];
    const durationMilliseconds = performance.now() - this.startedAt;
    const intervals = this.frameTimes.slice(1).map((time, index) => time - this.frameTimes[index]!);
    const sorted = [...intervals].sort((first, second) => first - second);
    const refresh = this.refreshIntervalMilliseconds;
    // Frames missed: each interval stands for round(interval / refresh) refreshes, one drawn.
    const missedFrames = intervals.reduce(
      (total, interval) => total + (interval > refresh * 1.5 ? Math.round(interval / refresh) - 1 : 0),
      0,
    );
    const expectedFrames = intervals.length + missedFrames;
    return {
      durationMilliseconds,
      frameCount: intervals.length,
      framesPerSecond: intervals.length / (durationMilliseconds / 1000),
      medianFrameMilliseconds: percentile(sorted, 0.5),
      p95FrameMilliseconds: percentile(sorted, 0.95),
      p99FrameMilliseconds: percentile(sorted, 0.99),
      worstFrameMilliseconds: sorted.at(-1) ?? 0,
      droppedFrameShare: expectedFrames === 0 ? 0 : missedFrames / expectedFrames,
      longTaskCount: this.longTasks.length,
      longestTaskMilliseconds: Math.max(0, ...this.longTasks),
      longTaskTotalMilliseconds: this.longTasks.reduce((total, duration) => total + duration, 0),
      longAnimationFrameCount: this.longAnimationFrames.length,
      longestAnimationFrameMilliseconds: Math.max(0, ...this.longAnimationFrames),
      totalBlockingMilliseconds: this.longTasks.reduce((total, duration) => total + Math.max(0, duration - 50), 0),
    };
  }

  private observe(type: string, record: (entry: PerformanceEntry) => void): void {
    if (!PerformanceObserver.supportedEntryTypes.includes(type)) {
      return;
    }
    const observer = new PerformanceObserver((list) => {
      if (this.isRecording) {
        for (const entry of list.getEntries()) {
          record(entry);
        }
      }
    });
    observer.observe({ type, buffered: false });
    this.observers.push(observer);
  }
}
