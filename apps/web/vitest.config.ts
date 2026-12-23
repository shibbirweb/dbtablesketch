// Unit tests (Vitest) for app code that needs no browser, such as the core client and the
// temporary TypeScript core in its worker. Kept apart from vite.config.ts so tests do not start
// SvelteKit. The Svelte plugin compiles runes in `.svelte.ts` state classes (CoreSession and the
// like), so they are tested like any other module, and components for `render` from
// "svelte/server", so a test can read the HTML a component gives without a browser.
import { fileURLToPath } from "node:url";

import { svelte } from "@sveltejs/vite-plugin-svelte";
import { defineConfig } from "vitest/config";

const uiLibrary = fileURLToPath(new URL("../../packages/ui/src/lib", import.meta.url));

export default defineConfig({
  plugins: [svelte()],
  // The UI package is used as source, as in vite.config.ts.
  resolve: {
    alias: [{ find: /^@dbtablesketch\/ui\/(.+)\.js$/, replacement: `${uiLibrary}/$1.ts` }],
  },
  test: {
    include: ["src/**/*.test.ts", "tests/design-parity/**/*.test.ts"],
  },
});
