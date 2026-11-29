// Builds one GitHub Pages site (07-site.md, 12-phase-0.md W9): the website at the base path and
// the app in static mode at `<base>/app/`, in one folder to upload as the Pages artifact. The
// versioned builds (WS-04) will call buildPagesSite once per docs version.
//
//     PAGES_BASE_PATH=/dbtablesketch bun scripts/build-pages-site.ts
//
// Output: website/out (the Next.js static export).
import { execFileSync } from "node:child_process";
import { cpSync, existsSync, rmSync } from "node:fs";
import { join } from "node:path";

export type BuildStep = {
  /** The workspace folder the build runs in, relative to the repository root. */
  folder: string;
  environment: Record<string, string>;
};

/** "/dbtablesketch/" and "/dbtablesketch" are the same base path; "/" is the root (""). */
export function normalizeBasePath(basePath: string): string {
  const trimmed = basePath.trim().replace(/\/+$/, "");
  if (trimmed !== "" && !trimmed.startsWith("/")) {
    throw new Error(`The base path must start with "/": ${basePath}`);
  }
  return trimmed;
}

/** The two builds and their settings: the website at the base path, the app under /app. */
export function pagesBuildSteps(basePath: string, appChannel: string): BuildStep[] {
  return [
    { folder: "website", environment: { NEXT_PUBLIC_BASE_PATH: basePath } },
    {
      folder: "apps/web",
      environment: {
        PUBLIC_BASE_PATH: `${basePath}/app`,
        PUBLIC_APP_MODE: "static",
        PUBLIC_APP_CHANNEL: appChannel,
      },
    },
  ];
}

/** Builds the site into <repositoryRoot>/website/out and returns that folder. */
export function buildPagesSite(
  repositoryRoot: string,
  basePath: string,
  appChannel: string,
): string {
  for (const step of pagesBuildSteps(basePath, appChannel)) {
    execFileSync("bun", ["run", "build"], {
      cwd: join(repositoryRoot, step.folder),
      stdio: "inherit",
      env: { ...process.env, ...step.environment },
    });
  }
  const siteFolder = join(repositoryRoot, "website", "out");
  const appFolder = join(siteFolder, "app");
  if (existsSync(appFolder)) {
    throw new Error("The website build has its own app/ folder; the app must own <base>/app/.");
  }
  rmSync(appFolder, { recursive: true, force: true });
  cpSync(join(repositoryRoot, "apps", "web", "build"), appFolder, { recursive: true });
  return siteFolder;
}

if (import.meta.main) {
  const basePath = normalizeBasePath(process.env.PAGES_BASE_PATH ?? "");
  const appChannel = process.env.PUBLIC_APP_CHANNEL ?? "dev";
  const siteFolder = buildPagesSite(join(import.meta.dir, ".."), basePath, appChannel);
  console.log(`\nPages site ready in ${siteFolder} (base path "${basePath || "/"}").`);
}
