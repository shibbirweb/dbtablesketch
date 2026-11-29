<script lang="ts">
  // Docs search with Pagefind (WS-03, wired in early in W9): the build indexes every page's
  // `data-pagefind-body` part into <base>/pagefind/, and its UI script is loaded from there.
  // `bun run dev` has no index, so the search box only appears in a built site.
  import { onMount } from "svelte";

  import { resolve } from "$app/paths";

  import { messages } from "#lib/i18n/en.ts";

  type PagefindUiOptions = { element: HTMLElement; showSubResults: boolean; showImages: boolean };
  type PagefindWindow = Window & {
    PagefindUI?: new (options: PagefindUiOptions) => unknown;
  };

  let searchElement: HTMLElement;
  let isAvailable = $state(false);

  function loadPagefindFile(fileName: string): Promise<void> {
    const url = `${resolve("/")}pagefind/${fileName}`;
    return new Promise((resolveLoad, rejectLoad) => {
      const element = fileName.endsWith(".css")
        ? Object.assign(document.createElement("link"), { rel: "stylesheet", href: url })
        : Object.assign(document.createElement("script"), { src: url });
      element.addEventListener("load", () => resolveLoad());
      element.addEventListener("error", () => rejectLoad(new Error(`Could not load ${url}`)));
      document.head.append(element);
    });
  }

  onMount(async () => {
    try {
      await Promise.all([loadPagefindFile("pagefind-ui.css"), loadPagefindFile("pagefind-ui.js")]);
    } catch {
      return;
    }
    const PagefindUI = (window as PagefindWindow).PagefindUI;
    if (PagefindUI) {
      isAvailable = true;
      new PagefindUI({ element: searchElement, showSubResults: true, showImages: false });
      // Pagefind's input has only a title, which axe does not accept as its label.
      searchElement.querySelector("input")?.setAttribute("aria-label", messages.searchDocs);
    }
  });
</script>

<div role="search" aria-label={messages.searchDocs} hidden={!isAvailable}>
  <div bind:this={searchElement} data-testid="docs-search"></div>
</div>
