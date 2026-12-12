// Part 3: how GitHub Pages and Cloudflare serve `.wasm` files. Requests a few public `.wasm`
// files and one `.js` file of our own site with curl, saves each response (headers and the
// bytes as received) to `~/prefetch/dbtablesketch/wasm-bundle-size/serving/`, and writes
// `results/wasm-serving.md` from the saved files: status, content type, content encoding,
// content length, bytes received, the decoded size, and gzip 9 and brotli 11 of the decoded
// file for comparison. It also saves the documentation pages the answer is checked against.
//
// Run from the repository root: `bun spikes/wasm-bundle-size/check-wasm-serving.ts`.

import { brotliDecompressSync } from "node:zlib";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { homedir } from "node:os";
import { join } from "node:path";
import { brotliBytes, gzipBytes, runCommand } from "./measure-tools.ts";

const spikeFolder = import.meta.dir;
const reportPath = join(spikeFolder, "results", "wasm-serving.md");
const servingFolder = join(homedir(), "prefetch", "dbtablesketch", "wasm-bundle-size", "serving");
const userAgent = "wasm-serving-check";
const ourAppUrl = "https://shibbir.me/dbtablesketch/app/";

/** The `Accept-Encoding` headers each file is requested with. */
const acceptEncodings = [
  { name: "plan", header: "gzip, br" },
  { name: "chrome", header: "gzip, deflate, br, zstd" },
];

interface ServedFile {
  slug: string;
  host: string;
  url: string;
}

const servedFiles: ServedFile[] = [
  {
    slug: "github-pages-wabt",
    host: "GitHub Pages (`webassembly.github.io`)",
    url: "https://webassembly.github.io/wabt/demo/libwabt.wasm",
  },
  {
    slug: "github-pages-egui",
    host: "GitHub Pages, custom domain without a proxy (`www.egui.rs`, redirected from `emilk.github.io/egui/`)",
    url: "https://www.egui.rs/egui_demo_app_bg.wasm",
  },
  {
    slug: "github-pages-mdn-small",
    host: "GitHub Pages (`mdn.github.io`), an 83 byte file",
    url: "https://mdn.github.io/webassembly-examples/js-api-examples/simple.wasm",
  },
  {
    slug: "cloudflare-over-github-pages-sqljs",
    host: "Cloudflare in front of GitHub Pages (`sql.js.org`, redirected from `sql-js.github.io/sql.js/`), our setup",
    url: "https://sql.js.org/dist/sql-wasm.wasm",
  },
  {
    slug: "cloudflare-cdnjs",
    host: "Cloudflare (`cdnjs.cloudflare.com`)",
    url: "https://cdnjs.cloudflare.com/ajax/libs/sql.js/1.10.3/sql-wasm.wasm",
  },
  {
    slug: "cloudflare-unpkg",
    host: "Cloudflare (`unpkg.com`)",
    url: "https://unpkg.com/sql.js@1.10.3/dist/sql-wasm.wasm",
  },
];

interface DocumentationPage {
  slug: string;
  url: string;
  /** Lines quoted in the report: every line matching one of these. */
  quotedLines: RegExp[];
}

const documentationPages: DocumentationPage[] = [
  {
    slug: "cloudflare-compression",
    url: "https://developers.cloudflare.com/speed/optimization/content/compression/index.md",
    quotedLines: [
      /^If supported by visitors' web browsers/,
      /^application\/wasm$/,
      /^If your origin server responds to a Cloudflare request/,
      /^- You do not enable Cloudflare features that change/,
      /^Cloudflare's reverse proxy can also convert/,
      /^- (Free|Pro and Business|Enterprise) Plans?:/,
      /^On all plans, Cloudflare requests content from the origin/,
    ],
  },
  {
    slug: "github-what-is-github-pages",
    url: "https://docs.github.com/api/article/body?pathname=/en/pages/getting-started-with-github-pages/what-is-github-pages",
    quotedLines: [/gzip|compress|mime|content type/i],
  },
  {
    slug: "github-pages-limits",
    url: "https://docs.github.com/api/article/body?pathname=/en/pages/getting-started-with-github-pages/github-pages-limits",
    quotedLines: [/gzip|compress|mime|content type/i],
  },
  {
    slug: "github-about-custom-domains",
    url: "https://docs.github.com/api/article/body?pathname=/en/pages/configuring-a-custom-domain-for-your-github-pages-site/about-custom-domains-and-github-pages",
    quotedLines: [/gzip|compress|mime|content type/i],
  },
];

interface ServingResult {
  slug: string;
  host: string;
  url: string;
  acceptEncoding: string;
  status: string;
  server: string;
  contentType: string;
  contentEncoding: string;
  contentLength: string;
  receivedBytes: number;
  decodedBytes: number;
  decodedGzipBytes: number;
  decodedBrotliBytes: number;
  isStreamingContentType: boolean;
}

/** Saves one response with curl (no `--compressed`, so the bytes are kept as received). */
function saveResponse(url: string, acceptEncoding: string, fileStem: string): void {
  runCommand(
    [
      "curl",
      "--silent",
      "--show-error",
      "--location",
      "--user-agent",
      userAgent,
      "--header",
      `Accept-Encoding: ${acceptEncoding}`,
      "--dump-header",
      `${fileStem}.headers`,
      "--output",
      `${fileStem}.body`,
      url,
    ],
    servingFolder,
  );
}

/** The headers of the last response in a saved header file (curl keeps every redirect's). */
function lastResponseHeaders(headersPath: string): { status: string; headers: Map<string, string> } {
  const responses = readFileSync(headersPath, "utf8").trim().split(/\r?\n\r?\n/);
  const lines = responses[responses.length - 1].split(/\r?\n/);
  const headers = new Map<string, string>();
  for (const line of lines.slice(1)) {
    const separatorIndex = line.indexOf(":");
    if (separatorIndex > 0) {
      headers.set(line.slice(0, separatorIndex).trim().toLowerCase(), line.slice(separatorIndex + 1).trim());
    }
  }
  return { status: lines[0].split(" ")[1] ?? "", headers };
}

function decodeBody(body: Uint8Array<ArrayBuffer>, contentEncoding: string): Uint8Array<ArrayBuffer> {
  if (contentEncoding === "gzip") {
    return Bun.gunzipSync(body) as Uint8Array<ArrayBuffer>;
  }
  if (contentEncoding === "br") {
    return new Uint8Array(brotliDecompressSync(body));
  }
  if (contentEncoding === "zstd") {
    return new Uint8Array(Bun.zstdDecompressSync(body));
  }
  return body;
}

/** The first entry script our app's `index.html` loads, as the reference `.js` file. */
function ourAppScriptUrl(): string {
  const indexStem = join(servingFolder, "our-app-index");
  saveResponse(ourAppUrl, "identity", indexStem);
  const indexHtml = readFileSync(`${indexStem}.body`, "utf8");
  const scriptPath = indexHtml.match(/\/dbtablesketch\/app\/_app\/immutable\/entry\/start\.[\w-]+\.js/)?.[0];
  if (scriptPath === undefined) {
    throw new Error("No start script found in our app's index.html");
  }
  return new URL(scriptPath, ourAppUrl).href;
}

function checkServedFile(servedFile: ServedFile, acceptEncoding: { name: string; header: string }): ServingResult {
  const fileStem = join(servingFolder, `${servedFile.slug}-${acceptEncoding.name}`);
  saveResponse(servedFile.url, acceptEncoding.header, fileStem);
  const { status, headers } = lastResponseHeaders(`${fileStem}.headers`);
  const body = new Uint8Array(readFileSync(`${fileStem}.body`));
  const contentEncoding = headers.get("content-encoding") ?? "none";
  const decoded = decodeBody(body, contentEncoding);
  const contentType = headers.get("content-type") ?? "none";
  return {
    slug: servedFile.slug,
    host: servedFile.host,
    url: servedFile.url,
    acceptEncoding: acceptEncoding.header,
    status,
    server: headers.get("server") ?? "none",
    contentType,
    contentEncoding,
    contentLength: headers.get("content-length") ?? "none",
    receivedBytes: body.length,
    decodedBytes: decoded.length,
    decodedGzipBytes: gzipBytes(decoded),
    decodedBrotliBytes: brotliBytes(decoded),
    isStreamingContentType: contentType.split(";")[0].trim().toLowerCase() === "application/wasm",
  };
}

function saveDocumentation(page: DocumentationPage): string[] {
  const pagePath = join(servingFolder, `${page.slug}.md`);
  runCommand(["curl", "--silent", "--show-error", "--location", "--user-agent", userAgent, "--output", pagePath, page.url], servingFolder);
  const lines = readFileSync(pagePath, "utf8").split(/\r?\n/);
  return lines.filter((line) => page.quotedLines.some((pattern) => pattern.test(line.trim()))).map((line) => line.trim());
}

function formatNumber(value: number): string {
  return value.toLocaleString("en-US");
}

function writeReport(results: ServingResult[], quotedDocumentation: Map<string, string[]>, measuredOn: string): void {
  const lines = [
    "# How `.wasm` files are served (part 3)",
    "",
    `Written by \`check-wasm-serving.ts\` on ${measuredOn}. Each file is requested with curl and \`User-Agent: ${userAgent}\`, once with the plan's \`Accept-Encoding: gzip, br\` and once with Chrome's \`Accept-Encoding: gzip, deflate, br, zstd\`; the responses are saved in \`~/prefetch/dbtablesketch/wasm-bundle-size/serving/\`. Received is the body as it arrived; decoded is that body after undoing its content encoding; gzip 9 and brotli 11 are the decoded file compressed as the spike measures sizes. Streaming type says whether the content type is \`application/wasm\`, which \`WebAssembly.instantiateStreaming\` needs.`,
    "",
    "| Host | File | Accept-Encoding | Status | Server | Content-Type | Content-Encoding | Content-Length | Received | Decoded | Gzip 9 of decoded | Brotli 11 of decoded | Streaming type |",
    "|---|---|---|---|---|---|---|---:|---:|---:|---:|---:|---|",
  ];
  for (const result of results) {
    const fileName = result.url.split("/").pop();
    lines.push(
      `| ${result.host} | [\`${fileName}\`](${result.url}) | \`${result.acceptEncoding}\` | ${result.status} | ${result.server} | \`${result.contentType}\` | ${result.contentEncoding} | ${result.contentLength} | ${formatNumber(result.receivedBytes)} | ${formatNumber(result.decodedBytes)} | ${formatNumber(result.decodedGzipBytes)} | ${formatNumber(result.decodedBrotliBytes)} | ${result.isStreamingContentType ? "yes" : "no"} |`,
    );
  }
  lines.push("", "## Received against gzip 9 and brotli 11", "");
  lines.push("Received bytes over the spike's own measure of the same encoding (gzip 9 or brotli 11 of the decoded file); 1.000 means the host compresses as tightly as the spike's numbers assume.", "");
  lines.push("| File | Accept-Encoding | Content-Encoding | Received over the spike's measure |", "|---|---|---|---:|");
  for (const result of results) {
    const spikeMeasure =
      result.contentEncoding === "gzip"
        ? result.decodedGzipBytes
        : result.contentEncoding === "br"
          ? result.decodedBrotliBytes
          : null;
    const ratio = spikeMeasure === null ? "not comparable" : (result.receivedBytes / spikeMeasure).toFixed(3);
    lines.push(`| \`${result.url.split("/").pop()}\` | \`${result.acceptEncoding}\` | ${result.contentEncoding} | ${ratio} |`);
  }
  lines.push("", "## Documentation", "");
  for (const page of documentationPages) {
    const quotes = quotedDocumentation.get(page.slug) ?? [];
    lines.push(`- ${page.url}: ${quotes.length === 0 ? "no line mentions gzip, compression, MIME or content type." : "the lines that decide it:"}`);
    for (const quote of quotes) {
      lines.push(`  - "${quote}"`);
    }
  }
  lines.push("");
  writeFileSync(reportPath, lines.join("\n"));
}

function main(): void {
  mkdirSync(servingFolder, { recursive: true });
  const ourScript: ServedFile = {
    slug: "our-app-start-script",
    host: "Our site (`shibbir.me`, Cloudflare in front of GitHub Pages), a `.js` file as the reference",
    url: ourAppScriptUrl(),
  };
  const results: ServingResult[] = [];
  for (const servedFile of [...servedFiles, ourScript]) {
    for (const acceptEncoding of acceptEncodings) {
      results.push(checkServedFile(servedFile, acceptEncoding));
    }
  }
  const quotedDocumentation = new Map<string, string[]>();
  for (const page of documentationPages) {
    quotedDocumentation.set(page.slug, saveDocumentation(page));
  }
  writeFileSync(join(servingFolder, "serving-results.json"), JSON.stringify(results, null, 2));
  writeReport(results, quotedDocumentation, new Date().toISOString().slice(0, 10));
  console.log(`Wrote ${reportPath}`);
}

main();
