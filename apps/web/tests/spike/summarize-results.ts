// SPIKE-01 (#305): prints the measurement results as lines (or a markdown table with --table).
// Run: bun tests/spike/summarize-results.ts headless [--table]
const projectName = process.argv[2] ?? "headless";
const asTable = process.argv.includes("--table");
import { readFileSync } from "node:fs";

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type ResultLine = any;
const lines: ResultLine[] = readFileSync(new URL(`./results/${projectName}.jsonl`, import.meta.url), "utf8")
  .trim()
  .split("\n")
  .map((line) => JSON.parse(line) as ResultLine);
const round = (value: number, digits = 1) => Number(value ?? 0).toFixed(digits);
if (asTable) {
  console.log("| Setup | Tables | Gesture | fps | Dropped | p95 frame ms | Long tasks (longest ms) | DOM nodes | Rendered nodes | Heap MB |");
  console.log("| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |");
}
for (const line of lines) {
  const label = `${line.setup}${line.detail ? ` ${line.detail}` : ""} ${line.tableCount}`;
  if (line.kind === "load") {
    const load = line.load;
    const text = `load: ready ${load.readyMilliseconds} ms, longest task ${round(load.longestLoadTaskMilliseconds, 0)} ms, blocking ${round(load.loadBlockingMilliseconds, 0)} ms, heap ${load.jsHeapMegabytesAfterLoad} MB, DOM ${load.domNodesAfterLoad}, refresh ${round(load.refreshIntervalMilliseconds)} ms, mismatches ${load.positionMismatches}`;
    console.log(asTable ? `| ${line.setup} | ${line.tableCount} | ${text} | | | | | | | |` : `${label} ${text}`);
    continue;
  }
  const frames = line.frames;
  if (asTable) {
    console.log(`| ${line.setup}${line.detail ? ` ${line.detail}` : ""} | ${line.tableCount} | ${line.gesture} | ${round(frames.framesPerSecond, 0)} | ${round(frames.droppedFrameShare * 100, 0)}% | ${round(frames.p95FrameMilliseconds)} | ${frames.longTaskCount} (${round(frames.longestTaskMilliseconds, 0)}) | ${line.counts.domElements} | ${line.counts.renderedNodes} | ${line.mainThread.jsHeapMegabytes} |`);
  } else {
    console.log(
      `${label} ${line.gesture}: fps ${round(frames.framesPerSecond, 0)}, dropped ${round(frames.droppedFrameShare * 100, 0)}%, p95 ${round(frames.p95FrameMilliseconds)} ms, worst ${round(frames.worstFrameMilliseconds, 0)} ms, long tasks ${frames.longTaskCount} (longest ${round(frames.longestTaskMilliseconds, 0)} ms, blocking ${round(frames.totalBlockingMilliseconds, 0)} ms), DOM ${line.counts.domElements}, rendered ${line.counts.renderedNodes}/${line.counts.storeNodes} nodes ${line.counts.renderedEdges} edges, heap ${line.mainThread.jsHeapMegabytes} MB, script ${line.mainThread.scriptSeconds}s layout ${line.mainThread.layoutSeconds}s style ${line.mainThread.styleSeconds}s, requests ${line.status.viewportRequests} (rt ${round(line.status.longestRoundTripMilliseconds, 0)} ms, build ${round(line.status.longestBuildMilliseconds, 0)} ms), stubs ${line.status.stubCount}, handle errors ${line.status.missingHandleErrors}, ${JSON.stringify(line.gestureResult)}`,
    );
  }
}
