// The website build (07-site.md): every page prerendered with trailing slashes, docs pages
// written in Markdown through mdsvex, the base path from PUBLIC_BASE_PATH (`/dbtablesketch` on
// GitHub Pages, empty for a root build). The app is built separately and copied to
// `<base>/app/` by scripts/build-pages-site.ts, so links into it are not crawled here.
import { fileURLToPath } from "node:url";

import adapter from "@sveltejs/adapter-static";
import { sveltekit } from "@sveltejs/kit/vite";
import tailwindcss from "@tailwindcss/vite";
import { mdsvex } from "mdsvex";
import { defineConfig } from "vite";

const uiFolder = fileURLToPath(new URL("../packages/ui/src", import.meta.url));
const uiLibrary = `${uiFolder}/lib`;
const repositoryRoot = fileURLToPath(new URL("..", import.meta.url));
const basePath = process.env.PUBLIC_BASE_PATH ?? "";

export default defineConfig({
  plugins: [
    tailwindcss(),
    sveltekit({
      // GitHub Pages serves the root 404.html for every missing path: SvelteKit renders the
      // website's not found page there, and app.html sends app deep links to the app first.
      adapter: adapter({ fallback: "404.html", strict: true }),
      extensions: [".svelte", ".md"],
      preprocess: [mdsvex({ extensions: [".md"] })],
      // Absolute asset paths: 404.html is served at any depth.
      paths: { base: basePath as "" | `/${string}`, relative: false },
      prerender: {
        handleHttpError: ({ path, message }) => {
          if (path === `${basePath}/app/` || path.startsWith(`${basePath}/app/`)) {
            return;
          }
          throw new Error(message);
        },
      },
    }),
  ],
  resolve: {
    // The UI package is used as source, as in apps/web (vite.config.ts there).
    alias: [
      { find: "@dbtablesketch/ui/theme.css", replacement: `${uiFolder}/theme.css` },
      { find: /^@dbtablesketch\/ui\/(.+)\.js$/, replacement: `${uiLibrary}/$1.ts` },
    ],
  },
  // The changelog page imports the repository's CHANGELOG.md.
  server: { fs: { allow: [uiFolder, repositoryRoot] } },
});
