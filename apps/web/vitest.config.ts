// Unit tests (Vitest) for app code that needs no browser, such as the core client and the
// temporary TypeScript core in its worker. Kept apart from vite.config.ts so tests do not start
// SvelteKit. The Svelte plugin compiles runes in `.svelte.ts` state classes (CoreSession and the
// like), so they are tested like any other module.
import { svelte } from "@sveltejs/vite-plugin-svelte";
import { defineConfig } from "vitest/config";

export default defineConfig({
  plugins: [svelte()],
  test: {
    include: ["src/**/*.test.ts", "tests/design-parity/**/*.test.ts"],
  },
});
