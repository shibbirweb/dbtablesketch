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
