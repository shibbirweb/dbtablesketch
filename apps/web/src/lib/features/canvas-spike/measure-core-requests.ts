// SPIKE-01 (#305): times the TypeScript core's viewing requests on generated diagrams, outside
// the browser, so the worker side of the culling path is known on its own.
// Run: bun src/lib/features/canvas-spike/measure-core-requests.ts
import {
  PROTOCOL_VERSION,
  type CoreMessage,
  type Detail,
  type RequestType,
} from "@dbtablesketch/core-protocol";

import { createTypescriptCore } from "../../core/ts-core/index.ts";
import { generateSpikeDiagram } from "./generate-spike-diagram.ts";

const viewWidth = 1280;
const viewHeight = 720;

for (const tableCount of [500, 2000, 5000]) {
  const core = createTypescriptCore();
  let nextRequestId = 1;
  const request = (type: RequestType, payload: unknown) =>
    new Promise<{ result: unknown; milliseconds: number }>((resolve, reject) => {
      const started = performance.now();
      core({ v: PROTOCOL_VERSION, id: nextRequestId++, type, payload } as never, (message: CoreMessage) => {
        if ("ok" in message) {
          if (message.ok) {
            resolve({ result: message.result, milliseconds: performance.now() - started });
          } else {
            reject(new Error(`${type}: ${message.error.code} ${message.error.message}`));
          }
        }
      });
    });

  const generateStarted = performance.now();
  const { diagram, summary } = generateSpikeDiagram(tableCount);
  const generateMilliseconds = performance.now() - generateStarted;
  const bytes = new TextEncoder().encode(JSON.stringify(diagram)).buffer as ArrayBuffer;
  const opened = await request("open", { bytes });
  const indexed = await request("index.get", {});
  const timings: string[] = [];
  for (const [zoom, detail] of [
    [1, "full"],
    [0.4, "keys"],
    [0.15, "compact"],
    [0.05, "compact"],
  ] as [number, Detail][]) {
    const width = viewWidth / zoom;
    const height = viewHeight / zoom;
    // The middle of the diagram, with half a screen of margin on each side.
    const rect = {
      x: summary.width / 2 - width,
      y: summary.height / 2 - height,
      w: width * 2,
      h: height * 2,
    };
    const samples: number[] = [];
    let objectCount = 0;
    for (let sample = 0; sample < 5; sample++) {
      const viewed = await request("viewport.set", { rect, zoom, detail });
      samples.push(viewed.milliseconds);
      objectCount = (viewed.result as { render: unknown[] }).render.length;
    }
    samples.sort((first, second) => first - second);
    timings.push(
      `zoom ${zoom} ${detail}: ${objectCount} objects, median ${samples[2]!.toFixed(1)} ms, json ${(
        JSON.stringify((await request("viewport.set", { rect, zoom, detail })).result).length / 1024
      ).toFixed(0)} KB`,
    );
  }
  console.log(
    JSON.stringify(summary),
    `\n  generate ${generateMilliseconds.toFixed(0)} ms, file ${(bytes.byteLength / 1024 / 1024).toFixed(1)} MB, open ${opened.milliseconds.toFixed(0)} ms, index.get ${indexed.milliseconds.toFixed(0)} ms\n  ${timings.join("\n  ")}`,
  );
}
