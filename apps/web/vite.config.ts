// The app build. SvelteKit runs in single-page mode (11-ui-architecture.md, Technology): no
// server rendering and one fallback page for client-side routes. The base path comes from the
// build: `/dbtablesketch/app` on GitHub Pages (PUBLIC_BASE_PATH), empty in server mode. The mode
// comes from PUBLIC_APP_MODE: `static` when unset, `server` for the build the binary serves
// (`bun run build:server`, served from `/`).
/// <reference types="vitest/config" />
import { execFileSync } from "node:child_process";
import { existsSync, readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

import adapter from "@sveltejs/adapter-static";
import { sveltekit } from "@sveltejs/kit/vite";
import tailwindcss from "@tailwindcss/vite";
import { defineConfig, type Plugin } from "vite";

import { appModeFromBuildSetting } from "./src/lib/app-mode.ts";

const appPackage = JSON.parse(readFileSync(new URL("./package.json", import.meta.url), "utf8")) as {
  version: string;
};
const uiFolder = fileURLToPath(new URL("../../packages/ui/src", import.meta.url));
const uiLibrary = `${uiFolder}/lib`;
const basePath = process.env.PUBLIC_BASE_PATH ?? "";
const appMode = appModeFromBuildSetting(process.env.PUBLIC_APP_MODE);
const wasmModulesFolder = fileURLToPath(new URL("./src/lib/core/wasm-modules", import.meta.url));

/**
 * Stops a build that lacks the core's WebAssembly modules (wasm-core-worker.ts imports them):
 * they are built from Rust, not committed, so a build needs `bun run build:wasm` first.
 */
function requireWasmModules(): Plugin {
  return {
    name: "dbtablesketch-require-wasm-modules",
    apply: "build",
    buildStart() {
      for (const moduleFile of [
        "core/core.js",
        "import/import.js",
        "dbml/dbml.js",
        "export/export.js",
      ]) {
        if (!existsSync(`${wasmModulesFolder}/${moduleFile}`)) {
          throw new Error(
            `${wasmModulesFolder}/${moduleFile} is missing: build the core's WebAssembly modules first with bun run build:wasm (crates/dbtablesketch-wasm/README.md)`,
          );
        }
      }
    },
  };
}

/** Each glue's default module URL (wasm-bindgen `--target web`), by the glue it is in. */
const glueDefaultUrls = {
  "core/core.js": "module_or_path = new URL('core_bg.wasm', import.meta.url);",
  "import/import.js": "module_or_path = new URL('import_bg.wasm', import.meta.url);",
  "dbml/dbml.js": "module_or_path = new URL('dbml_bg.wasm', import.meta.url);",
  "export/export.js": "module_or_path = new URL('export_bg.wasm', import.meta.url);",
};

/**
 * Removes the default module URL from every glue in the worker bundles. The page compiles the
 * modules and posts them to the workers (core-module-loading.ts, import-module-loading.ts), so a
 * default would only make Vite emit a second copy of a module next to the workers, and a worker
 * started from its kept Blob URL script (PG-10.2) could not resolve it. A glue without that line
 * stops the build, so a new wasm-bindgen cannot bring the copy back unnoticed.
 */
function glueTakesModuleFromPage(): Plugin {
  return {
    name: "dbtablesketch-glue-takes-module-from-page",
    apply: "build",
    enforce: "pre",
    transform(code, id) {
      const glue = Object.entries(glueDefaultUrls).find(([glueFile]) =>
        id.startsWith(`${wasmModulesFolder}/${glueFile}`),
      );
      if (glue === undefined) {
        return null;
      }
      const [, defaultUrl] = glue;
      if (!code.includes(defaultUrl)) {
        throw new Error(
          `${id} no longer has the line ${defaultUrl} that the build removes: update glueTakesModuleFromPage in vite.config.ts`,
        );
      }
      return {
        code: code.replace(
          defaultUrl,
          "throw new Error('The WebAssembly module comes from the page (core-module-loading.ts)');",
        ),
        map: null,
      };
    },
  };
}

/**
 * The design preview (`features/design-preview/`, the sample diagram) is in every build until the
 * first stable release: off for the stable channel whatever the flag says, and off when
 * PUBLIC_DESIGN_PREVIEW is "false". A build without it has none of its code in the bundle.
 */
function hasDesignPreview(): boolean {
  if (process.env.PUBLIC_APP_CHANNEL === "stable") {
    return false;
  }
  return process.env.PUBLIC_DESIGN_PREVIEW !== "false";
}

/** The output of a git command, or "" when git is missing or this is not a repository. */
function gitOutput(gitArguments: string[]): string {
  try {
    return execFileSync("git", gitArguments, {
      encoding: "utf8",
      stdio: ["ignore", "pipe", "ignore"],
    }).trim();
  } catch {
    return "";
  }
}

/**
 * The commit and release tag the build is made from (SV-09.1, D2 of the source-code-link plan):
 * PUBLIC_APP_COMMIT and PUBLIC_APP_RELEASE_TAG when set (the image build has no `.git`), else
 * HEAD's commit and HEAD's `v<version>` tag from git, each "" when unknown.
 */
function buildSourceValues(): { commit: string; releaseTag: string } {
  const commit = process.env.PUBLIC_APP_COMMIT ?? gitOutput(["rev-parse", "HEAD"]);
  const versionTag = `v${appPackage.version}`;
  const releaseTag =
    process.env.PUBLIC_APP_RELEASE_TAG ??
    (gitOutput(["tag", "--points-at", "HEAD"]).split("\n").includes(versionTag) ? versionTag : "");
  return { commit, releaseTag };
}

const sourceValues = buildSourceValues();
const timingTests = "src/**/*.timing.test.ts";

export default defineConfig({
  plugins: [
    requireWasmModules(),
    tailwindcss(),
    sveltekit({
      adapter: adapter({ fallback: "index.html" }),
      // Absolute asset paths: deep links (and the ?route= restore) load the app from any path.
      paths: { base: basePath as "" | `/${string}`, relative: false },
    }),
  ],
  worker: {
    plugins: () => [glueTakesModuleFromPage()],
  },
  build: {
    rolldownOptions: {
      output: {
        codeSplitting: {
          // The dialog, menu, tooltip and button are on the start page, so they and what they
          // import stay one chunk. Without this, each part loaded with `import()` that uses only
          // some of them cuts that chunk into smaller ones, which compress worse, and the first
          // load grows (PF-03.1).
          groups: [
            {
              name: "start-page-controls",
              test: /packages\/ui\/src\/lib\/components\/ui\/(button|dialog|dropdown-menu|tooltip)\//,
            },
            {
              // The start page's own modules that the tools pages (IM-12) also use, for the same
              // reason.
              name: "start-page-modules",
              test: /apps\/web\/src\/lib\/(components\/app-logo|app-info|features\/source-code\/|features\/diagrams\/(create-new-diagram|opened-files|replace-file-dialog|save-places|saved-time|saving-preferences)|storage\/(file-storage|storage-context))/,
            },
          ],
        },
      },
    },
  },
  define: {
    __APP_VERSION__: JSON.stringify(appPackage.version),
    __APP_CHANNEL__: JSON.stringify(process.env.PUBLIC_APP_CHANNEL ?? "dev"),
    __APP_MODE__: JSON.stringify(appMode),
    __APP_COMMIT__: JSON.stringify(sourceValues.commit),
    __APP_RELEASE_TAG__: JSON.stringify(sourceValues.releaseTag),
    __HAS_DESIGN_PREVIEW__: JSON.stringify(hasDesignPreview()),
  },
  resolve: {
    // The UI package is used as source: its `.js` imports point at `.ts` files, also when it
    // imports itself, so every `@dbtablesketch/ui/...` import goes straight to its source.
    alias: [
      { find: "@dbtablesketch/ui/theme.css", replacement: `${uiFolder}/theme.css` },
      { find: /^@dbtablesketch\/ui\/(.+)\.js$/, replacement: `${uiLibrary}/$1.ts` },
    ],
  },
  server: { fs: { allow: [uiFolder] } },
  test: {
    // Tests that hold a time run after the others and one at a time, so nothing beside them on a
    // busy runner counts as theirs.
    projects: [
      {
        extends: true,
        test: { name: "app", include: ["{src,tests}/**/*.test.ts"], exclude: [timingTests] },
      },
      {
        extends: true,
        test: {
          name: "timing",
          include: [timingTests],
          fileParallelism: false,
          sequence: { groupOrder: 1 },
        },
      },
    ],
  },
});
