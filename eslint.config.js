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
      "**/test-results/",
      "**/playwright-report/",
      "worktrees/",
      "**/.next/",
      "website/out/",
      "website/.source/",
      "website/content/",
      "website/next-env.d.ts",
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
    files: ["**/*.svelte", "**/*.svelte.ts"],
    languageOptions: {
      parserOptions: { parser: tseslint.parser, extraFileExtensions: [".svelte"] },
    },
  },
);
