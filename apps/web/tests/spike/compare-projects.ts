// SPIKE-01 (#305): one line per case and gesture with fps, dropped-frame share and longest task
// for every project side by side. Run: bun tests/spike/compare-projects.ts
import { existsSync, readFileSync } from "node:fs";

const projects = ["chrome-headed", "headless", "headless-no-gpu"];
// eslint-disable-next-line @typescript-eslint/no-explicit-any
type ResultLine = any;
const rows = new Map<string, Record<string, string>>();
for (const project of projects) {
  const file = new URL(`./results/${project}.jsonl`, import.meta.url);
  if (!existsSync(file)) {
    continue;
  }
  for (const line of readFileSync(file, "utf8").trim().split("\n").map((text) => JSON.parse(text) as ResultLine)) {
    if (line.suite !== (process.env.SPIKE_SUITE ?? "main")) {
      continue;
    }
    const key = `${line.setup}${line.detail ? ` ${line.detail}` : ""} ${line.tableCount} ${line.kind === "load" ? "load" : line.gesture}`;
    const row = rows.get(key) ?? {};
    row[project] =
      line.kind === "load"
        ? `${(line.load.readyMilliseconds / 1000).toFixed(1)}s lt${Math.round(line.load.longestLoadTaskMilliseconds)} heap${line.load.jsHeapMegabytesAfterLoad}`
        : `${Math.round(line.frames.framesPerSecond)}fps ${Math.round(line.frames.droppedFrameShare * 100)}% lt${Math.round(line.frames.longestTaskMilliseconds)} p95 ${line.frames.p95FrameMilliseconds.toFixed(0)}`;
    rows.set(key, row);
  }
}
console.log(`case | ${projects.join(" | ")}`);
for (const [key, row] of rows) {
  console.log(`${key} | ${projects.map((project) => row[project] ?? "-").join(" | ")}`);
}
