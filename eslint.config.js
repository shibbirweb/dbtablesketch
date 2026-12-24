// ESLint for every TypeScript, JavaScript and Svelte file in the repository, run on Bun
// (`bun run lint`). Formatting is Prettier's job, so its config switches off the formatting
// rules; our own rules come after it so they stay on.
import js from "@eslint/js";
import prettier from "eslint-config-prettier";
import svelte from "eslint-plugin-svelte";
import globals from "globals";
import tseslint from "typescript-eslint";

export default tseslint.config(
  {
    ignores: [
      "**/node_modules/",
      "**/target/",
      "**/dist/",
      "**/build/",
      "**/.svelte-kit/",
      "**/coverage/",
      "**/pkg/",
      "apps/web/src/lib/core/wasm-modules/",
      "**/test-results/",
      "**/playwright-report/",
      "apps/web/tests/laravel/vendor/",
      "worktrees/",
      "**/.next/",
      "website/out/",
      "website/out-*/",
      "website/.source/",
      "website/content/",
      "website/next-env.d.ts",
      ".claude/skills/",
      // Written by ts-rs from the Rust core's types (CR-03.13).
      "packages/core-protocol/src/generated/",
      // Written by lezer-generator from dbml.grammar (CM-06.1).
      "apps/web/src/lib/features/code-mode/grammar/dbml-parser.ts",
      "apps/web/src/lib/features/code-mode/grammar/dbml-parser.terms.ts",
    ],
  },
  js.configs.recommended,
  ...tseslint.configs.recommended,
  ...svelte.configs.recommended,
  prettier,
  ...svelte.configs.prettier,
  {
    languageOptions: {
      globals: { ...globals.node, ...globals.browser },
    },
    rules: {
      curly: ["error", "all"],
      eqeqeq: ["error", "always"],
    },
  },
  {
    // CR-02.3: the UI reaches the core only through CoreClient (`#lib/core`), never the core's
    // internals, so it can never read or change the document directly.
    files: ["apps/web/src/**/*.{js,ts,svelte}"],
    ignores: ["apps/web/src/lib/core/**"],
    rules: {
      "no-restricted-imports": [
        "error",
        {
          patterns: [
            {
              regex: "^([#$]lib/core/.+|(.*/)?ts-core(/.*)?|\\.\\.?/(.*/)?core/.+)$",
              message:
                "Use CoreClient from #lib/core: the UI never reads or changes the document directly (CR-02.3).",
            },
          ],
        },
      ],
    },
  },
  {
    // State classes keep large collections in `$state.raw` and replace them on every change,
    // never mutating them, so Svelte does not proxy thousands of objects (11-ui-architecture.md,
    // State). A reactive SvelteMap or SvelteSet would defeat that.
    files: [
      "apps/web/src/lib/state/**/*.svelte.ts",
      "apps/web/src/lib/features/tables-panel/expanded-tables.svelte.ts",
    ],
    rules: {
      "svelte/prefer-svelte-reactivity": "off",
    },
  },
  {
    files: ["**/*.svelte", "**/*.svelte.ts"],
    languageOptions: {
      parserOptions: { parser: tseslint.parser, extraFileExtensions: [".svelte"] },
    },
  },
);
