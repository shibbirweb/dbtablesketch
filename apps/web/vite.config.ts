// The app build. SvelteKit runs in single-page mode (11-ui-architecture.md, Technology): no
// server rendering and one fallback page for client-side routes. The base path comes from the
// build: `/dbtablesketch/app` on GitHub Pages (PUBLIC_BASE_PATH), empty in server mode.
import { existsSync, readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

import adapter from "@sveltejs/adapter-static";
import { sveltekit } from "@sveltejs/kit/vite";
import tailwindcss from "@tailwindcss/vite";
import { defineConfig, type Plugin } from "vite";

const appPackage = JSON.parse(readFileSync(new URL("./package.json", import.meta.url), "utf8")) as {
  version: string;
};
const uiFolder = fileURLToPath(new URL("../../packages/ui/src", import.meta.url));
const uiLibrary = `${uiFolder}/lib`;
const basePath = process.env.PUBLIC_BASE_PATH ?? "";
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
      for (const moduleFile of ["core/core.js", "import/import.js"]) {
        if (!existsSync(`${wasmModulesFolder}/${moduleFile}`)) {
          throw new Error(
            `${wasmModulesFolder}/${moduleFile} is missing: build the core's WebAssembly modules first with bun run build:wasm (crates/dbtablesketch-wasm/README.md)`,
          );
        }
      }
    },
  };
}

/** The default module URL in `import.wasm`'s glue (wasm-bindgen `--target web`). */
const importGlueDefaultUrl = "module_or_path = new URL('import_bg.wasm', import.meta.url);";

/**
 * Removes the default module URL from `import.wasm`'s glue in the worker bundles. The import
 * worker gets the module compiled by the page (import-module-loading.ts), so the default would
 * only make Vite emit a second copy of the module next to the workers. A glue without that line
 * stops the build, so a new wasm-bindgen cannot bring the copy back unnoticed.
 */
function importGlueTakesModuleFromPage(): Plugin {
  return {
    name: "dbtablesketch-import-glue-takes-module-from-page",
    apply: "build",
    enforce: "pre",
    transform(code, id) {
      if (!id.startsWith(`${wasmModulesFolder}/import/import.js`)) {
        return null;
      }
      if (!code.includes(importGlueDefaultUrl)) {
        throw new Error(
          `${id} no longer has the line ${importGlueDefaultUrl} that the build removes: update importGlueTakesModuleFromPage in vite.config.ts`,
        );
      }
      return {
        code: code.replace(
          importGlueDefaultUrl,
          "throw new Error('import.wasm comes from the page (import-module-loading.ts)');",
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
    plugins: () => [importGlueTakesModuleFromPage()],
  },
  define: {
    __APP_VERSION__: JSON.stringify(appPackage.version),
    __APP_CHANNEL__: JSON.stringify(process.env.PUBLIC_APP_CHANNEL ?? "dev"),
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
});
