<script lang="ts">
  import { ThemeToggle } from "@dbtablesketch/ui/components/theme/index.js";

  import { appChannel, appVersion, sourceCodeUrl } from "#lib/app-info.ts";
  import { messages } from "#lib/i18n/en.ts";
</script>

<svelte:head>
  <title>{messages.appName}</title>
</svelte:head>

<div class="flex min-h-screen flex-col">
  <header class="flex items-center justify-between border-b px-6 py-3">
    <div class="flex items-baseline gap-3">
      <h1 class="text-lg font-semibold">{messages.appName}</h1>
      <span class="text-muted-foreground text-sm" data-testid="app-version">
        {messages.versionLabel(appVersion, appChannel)}
      </span>
    </div>
    <ThemeToggle label={messages.toggleTheme} />
  </header>

  <main class="flex flex-1 flex-col items-center justify-center gap-3 p-6 text-center">
    <p class="text-xl">{messages.tagline}</p>
    <p class="text-muted-foreground" data-testid="editor-coming-soon">
      {messages.editorComingSoon}
    </p>
  </main>

  <footer class="text-muted-foreground border-t px-6 py-3 text-sm">
    <a class="underline underline-offset-4" href={sourceCodeUrl} rel="external noopener"
      >{messages.sourceCode}</a
    >
  </footer>
</div>
