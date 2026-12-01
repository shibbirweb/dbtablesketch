// Checks what the design preview's build flag does to the app's bundle (apps/web/vite.config.ts):
// a build with PUBLIC_APP_CHANNEL=stable, or with PUBLIC_DESIGN_PREVIEW=false, offers no sample
// diagram and has none of `apps/web/src/lib/features/design-preview/` in its output, and a
// default build still has the preview. Its test builds the app each way, so CI checks it on every
// pull request.
//
//     bun scripts/design-preview-flag.ts   # builds apps/web each way, then checks
import { execFileSync } from "node:child_process";
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { join, relative } from "node:path";

/** Where the design preview's code lives, as the build's client manifest names its modules. */
export const designPreviewFolder = "src/lib/features/design-preview/";

/**
 * Text that only the design preview and its sample diagram carry: the sample's id and name and
 * a comment from its schema. Its test checks that each one is still in their source.
 */
export const designPreviewMarkers = [
  "online-shop",
  "Online shop",
  "People who can sign in and order",
];

/** The app builds the check makes, by the build settings that differ from a default build. */
export const flagBuilds: { name: string; settings: Record<string, string>; hasPreview: boolean }[] =
  [
    { name: "the stable channel", settings: { PUBLIC_APP_CHANNEL: "stable" }, hasPreview: false },
    {
      name: "the stable channel with PUBLIC_DESIGN_PREVIEW=true",
      settings: { PUBLIC_APP_CHANNEL: "stable", PUBLIC_DESIGN_PREVIEW: "true" },
      hasPreview: false,
    },
    {
      name: "PUBLIC_DESIGN_PREVIEW=false",
      settings: { PUBLIC_DESIGN_PREVIEW: "false" },
      hasPreview: false,
    },
    // Last, so the app's build folder ends up as a normal build.
    { name: "neither the channel nor the flag set", settings: {}, hasPreview: true },
  ];

const appFolder = join(import.meta.dir, "..", "apps", "web");

function filesIn(folder: string): string[] {
  return readdirSync(folder, { recursive: true, withFileTypes: true })
    .filter((entry) => entry.isFile())
    .map((entry) => join(entry.parentPath, entry.name));
}

/**
 * What a built app has of the design preview, sorted so the list never depends on the order the
 * file system lists files in; empty when the preview was left out.
 */
export function designPreviewTraces(buildFolder: string, clientManifestPath: string): string[] {
  const traces: string[] = [];
  for (const file of filesIn(buildFolder)) {
    const builtPath = relative(buildFolder, file);
    if (/design-preview|preview-editor/.test(builtPath)) {
      traces.push(`${builtPath}: a design preview file`);
    }
    const text = readFileSync(file, "utf8");
    for (const marker of designPreviewMarkers) {
      if (text.includes(marker)) {
        traces.push(`${builtPath}: has "${marker}"`);
      }
    }
  }
  const clientManifest = JSON.parse(readFileSync(clientManifestPath, "utf8")) as Record<
    string,
    { src?: string }
  >;
  for (const [key, chunk] of Object.entries(clientManifest)) {
    const source = chunk.src ?? key;
    if (source.includes(designPreviewFolder)) {
      traces.push(`client manifest: ${source}`);
    }
  }
  return traces.sort();
}

/**
 * Builds the app with these settings on top of a default build (the channel and the flag unset)
 * and returns what it has of the design preview.
 */
export function buildAppAndFindDesignPreview(settings: Record<string, string>): string[] {
  const environment = { ...process.env };
  delete environment.PUBLIC_APP_CHANNEL;
  delete environment.PUBLIC_DESIGN_PREVIEW;
  // Only the build's warnings and errors: its list of written files would fill the test log.
  execFileSync("bun", ["run", "build"], {
    cwd: appFolder,
    stdio: ["ignore", "ignore", "inherit"],
    env: { ...environment, ...settings },
  });
  const clientManifestPath = join(appFolder, ".svelte-kit/output/client/.vite/manifest.json");
  if (!existsSync(clientManifestPath)) {
    throw new Error(`The build wrote no client manifest at ${clientManifestPath}`);
  }
  return designPreviewTraces(join(appFolder, "build"), clientManifestPath);
}

if (import.meta.main) {
  let hasProblem = false;
  for (const build of flagBuilds) {
    const traces = buildAppAndFindDesignPreview(build.settings);
    if (build.hasPreview && traces.length === 0) {
      console.error(`${build.name}: the design preview is missing`);
      hasProblem = true;
    } else if (!build.hasPreview && traces.length > 0) {
      console.error(`${build.name}: the design preview is still there:\n  ${traces.join("\n  ")}`);
      hasProblem = true;
    } else {
      console.log(`${build.name}: ${build.hasPreview ? "has" : "leaves out"} the design preview`);
    }
  }
  if (hasProblem) {
    process.exit(1);
  }
}
