// Decides which CI areas a change touches, so unaffected jobs run as fast no-ops instead of
// being skipped (a skipped required check would block merging). Used by the `changes` job.
//
//     bun scripts/ci/changes.ts   # reads EVENT_NAME, BASE_SHA, HEAD_SHA; writes GITHUB_OUTPUT
import { spawnSync } from "node:child_process";
import { appendFileSync } from "node:fs";

export type Areas = {
  rust: boolean;
  js: boolean;
  website: boolean;
  canvas: boolean;
  docker: boolean;
  dockerRelease: boolean;
  binaryRelease: boolean;
};

const allAreas: Areas = {
  rust: true,
  js: true,
  website: true,
  canvas: true,
  docker: true,
  dockerRelease: true,
  binaryRelease: true,
};

const rustPatterns = [
  /^crates\//,
  /^Cargo\.(toml|lock)$/,
  /^rust-toolchain\.toml$/,
  /^rustfmt\.toml$/,
  /^clippy\.toml$/,
  /^\.cargo\//,
];

// Files that are not Rust but that the core reads: it compiles the file format's schema in and
// its tests read the fixtures, and the Rust job runs the protocol package's conformance suite
// against the native core (CR-03.3). They also stay JavaScript changes (the TypeScript side uses
// them). The generated protocol types' check runs in the Rust job too (CR-03.13), and so does the
// WebAssembly modules' build with the pinned wasm-bindgen CLI (CR-04.1).
const rustInputPatterns = [
  /^packages\/file-format\/(schema|fixtures)\//,
  /^packages\/core-protocol\//,
  /^scripts\/ci\/generated-protocol-types\.ts$/,
  /^scripts\/build-wasm\.ts$/,
  /^scripts\/ci\/(install-wasm-bindgen|wasm-bindgen-version)\.ts$/,
];

// What the app's WebAssembly modules are built from (`bun run build:wasm`, CR-04.2): the crates
// in them and the build. Every app build needs the modules, so these also run the JavaScript
// jobs and the site's build, and the app's core runs from them, so the speed checks too. The
// core harness is not in the modules.
const wasmModulePatterns = [
  /^crates\/dbtablesketch-(core|wasm)\//,
  /^Cargo\.(toml|lock)$/,
  /^rust-toolchain\.toml$/,
  /^\.cargo\//,
  /^scripts\/build-wasm\.ts$/,
  /^scripts\/ci\/(install-wasm-bindgen|wasm-bindgen-version)\.ts$/,
];

// Files no JavaScript or TypeScript tool reads: hand-written docs and the license.
const notJsPatterns = [/\.md$/, /^LICENSE$/];

// Everything the GitHub Pages site is built from (website.yml): the website, the app and the
// packages it uses, the user docs, the changelog, the build script, the acceptance check its
// build runs against the website's test results, and the shared setup.
const websitePatterns = [
  /^website\//,
  /^apps\//,
  /^packages\//,
  /^docs\/wiki\//,
  /^CHANGELOG\.md$/,
  /^scripts\/build-pages-site\.ts$/,
  /^scripts\/acceptance\.ts$/,
  /^package\.json$/,
  /^bun\.lock$/,
  /^tsconfig\.base\.json$/,
  /^\.nvmrc$/,
];

// What the speed checks measure (PF-01.4, PF-01.5, and PF-03.1's auto layout): the canvas and
// everything it draws through (state, the core, the protocol, the shared canvas parts with the
// layout, the shared UI and theme), the editor that holds it (its shell, with the shared list
// window) and the Issues panel beside it, the docs view (DC-01.6), the dependencies, the build, the budgets and the checks.
const canvasPatterns = [
  /^apps\/web\/src\/lib\/features\/canvas\//,
  /^apps\/web\/src\/lib\/features\/canvas-ui\//,
  /^apps\/web\/src\/lib\/features\/shell\//,
  /^apps\/web\/src\/lib\/features\/issues\//,
  /^apps\/web\/src\/lib\/features\/docs\//,
  /^apps\/web\/src\/lib\/state\//,
  /^apps\/web\/src\/lib\/core\//,
  /^apps\/web\/src\/app\.css$/,
  /^apps\/web\/(package\.json|vite\.config\.ts|playwright\.performance\.config\.ts)$/,
  /^apps\/web\/tests\/performance\//,
  /^apps\/web\/tests\/e2e\/canvas-diagrams\.ts$/,
  /^packages\/(core-protocol|ui)\//,
  /^performance-budgets\.json$/,
  /^bun\.lock$/,
];

// Everything the server image is built from (docker.yml, SV-02.1): the crates in the binary, the
// app it embeds and the packages the app uses, the shared setup the builds read, the WebAssembly
// build, the Dockerfile and its context, and the image checks. Hand-written docs in them do not
// change the image.
const dockerPatterns = [
  /^crates\/dbtablesketch-(core|server|wasm)\//,
  /^apps\/web\//,
  /^packages\//,
  /^Cargo\.(toml|lock)$/,
  /^rust-toolchain\.toml$/,
  /^\.cargo\//,
  /^package\.json$/,
  /^bun\.lock$/,
  /^website\/package\.json$/,
  /^tsconfig\.base\.json$/,
  /^Dockerfile$/,
  /^\.dockerignore$/,
  /^scripts\/build-wasm\.ts$/,
  /^scripts\/ci\/(install-wasm-bindgen|wasm-bindgen-version|docker-image-checks|docker-image-size)\.ts$/,
  /^performance-budgets\.json$/,
];

// What docker.yml's release jobs build from and run (SV-02.7): the workflow that holds them, the
// publish workflows that call it, the Dockerfile and its context, the tags script and the image
// checks. A pull request that changes one builds both architectures as a dry run. Other workflow
// changes do not, since the two builds are slow; the image job still builds linux/amd64 for them.
const dockerReleasePatterns = [
  /^\.github\/workflows\/(docker|beta-publish|stable-publish)\.yml$/,
  /^Dockerfile$/,
  /^\.dockerignore$/,
  /^scripts\/release\/docker-tags\.ts$/,
  /^scripts\/ci\/(install-wasm-bindgen|wasm-bindgen-version|docker-image-checks)\.ts$/,
];

// What release.yml builds the server binaries with (DR-05.9): the workflow itself, the assets
// script, the smoke test and the manifest's schema. A pull request that changes one builds and
// smoke-tests the five targets as a dry run; nothing else does, since the five builds are slow.
const binaryReleasePatterns = [
  /^\.github\/workflows\/release\.yml$/,
  /^scripts\/release\/(release-assets|smoke-test-binary)\.ts$/,
  /^scripts\/release\/schemas\//,
];

/** Areas touched by a list of changed paths. A change to CI itself runs everything. */
export function areasFor(files: string[]): Areas {
  const dockerRelease = files.some((file) =>
    dockerReleasePatterns.some((pattern) => pattern.test(file)),
  );
  const binaryRelease = files.some((file) =>
    binaryReleasePatterns.some((pattern) => pattern.test(file)),
  );
  if (files.some((file) => file.startsWith(".github/workflows/"))) {
    return { ...allAreas, dockerRelease, binaryRelease };
  }
  const isRust = (file: string) => rustPatterns.some((pattern) => pattern.test(file));
  const isNotJs = (file: string) => notJsPatterns.some((pattern) => pattern.test(file));
  const isWasmModuleInput = (file: string) =>
    !isNotJs(file) && wasmModulePatterns.some((pattern) => pattern.test(file));
  return {
    rust: files.some(
      (file) => isRust(file) || rustInputPatterns.some((pattern) => pattern.test(file)),
    ),
    js: files.some((file) => (!isRust(file) && !isNotJs(file)) || isWasmModuleInput(file)),
    website: files.some(
      (file) => websitePatterns.some((pattern) => pattern.test(file)) || isWasmModuleInput(file),
    ),
    canvas: files.some(
      (file) => canvasPatterns.some((pattern) => pattern.test(file)) || isWasmModuleInput(file),
    ),
    docker: files.some(
      (file) => !isNotJs(file) && dockerPatterns.some((pattern) => pattern.test(file)),
    ),
    dockerRelease,
    binaryRelease,
  };
}

function changedFiles(baseSha: string, headSha: string): string[] {
  const result = spawnSync("git", ["diff", "--name-only", `${baseSha}...${headSha}`], {
    encoding: "utf8",
  });
  if (result.status !== 0) {
    throw new Error(`git diff failed: ${result.stderr}`);
  }
  return result.stdout.split("\n").filter((line) => line.length > 0);
}

if (import.meta.main) {
  const eventName = process.env.EVENT_NAME ?? "";
  const baseSha = process.env.BASE_SHA ?? "";
  const headSha = process.env.HEAD_SHA ?? "";
  // Pushes to develop and main, and anything without a base to compare, check every area.
  const areas =
    eventName === "pull_request" && baseSha && headSha
      ? areasFor(changedFiles(baseSha, headSha))
      : { ...allAreas };
  const lines = Object.entries(areas).map(([area, touched]) => `${area}=${touched}`);
  console.log(lines.join("\n"));
  const outputPath = process.env.GITHUB_OUTPUT;
  if (outputPath) {
    appendFileSync(outputPath, `${lines.join("\n")}\n`);
  }
}
