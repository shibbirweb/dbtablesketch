// The app build. SvelteKit runs in single-page mode (11-ui-architecture.md, Technology): no
// server rendering and one fallback page for client-side routes. The base path comes from the
// build: `/dbtablesketch/app` on GitHub Pages (PUBLIC_BASE_PATH), empty in server mode.
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

import adapter from "@sveltejs/adapter-static";
import { sveltekit } from "@sveltejs/kit/vite";
import tailwindcss from "@tailwindcss/vite";
import { defineConfig } from "vite";

const appPackage = JSON.parse(readFileSync(new URL("./package.json", import.meta.url), "utf8")) as {
  version: string;
};
const uiFolder = fileURLToPath(new URL("../../packages/ui/src", import.meta.url));
const uiLibrary = `${uiFolder}/lib`;
const basePath = process.env.PUBLIC_BASE_PATH ?? "";

export default defineConfig({
  plugins: [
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
