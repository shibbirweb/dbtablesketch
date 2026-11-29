// ESLint for every TypeScript and JavaScript file in the repository, run on Bun
// (`bun run lint`). The Svelte rules join in W8, together with the first Svelte code.
// Formatting is Prettier's job, so its config switches off the formatting rules;
// our own rules come after it so they stay on.
import js from "@eslint/js";
import prettier from "eslint-config-prettier";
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
    ],
  },
  js.configs.recommended,
  ...tseslint.configs.recommended,
  prettier,
  {
    languageOptions: {
      globals: { ...globals.node },
    },
    rules: {
      curly: ["error", "all"],
      eqeqeq: ["error", "always"],
    },
  },
);
