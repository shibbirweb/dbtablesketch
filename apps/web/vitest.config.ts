// Unit tests (Vitest) for app code that needs no browser, such as the core client and the
// temporary TypeScript core in its worker. Kept apart from vite.config.ts so tests do not start
// SvelteKit; component tests can add the Svelte plugin here when they arrive.
import { defineConfig } from "vitest/config";

export default defineConfig({
  test: {
    include: ["src/**/*.test.ts"],
  },
});
