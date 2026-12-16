<script lang="ts">
  // The settings pages of the server build (11-ui-architecture.md, Routes; SV-05.1): a top bar
  // back to the diagrams, the Settings heading, the navigation (Account for everyone, Instance
  // only for the admin) and the section. It reads the signed-in user once and provides it to the
  // sections; the server sends a signed-out visitor to /login first (server-accounts D15), and a
  // session that ends while the page is open goes there too.
  import LoaderCircleIcon from "@lucide/svelte/icons/loader-circle";
  import { onMount, type Snippet } from "svelte";

  import { goto } from "$app/navigation";
  import { resolve } from "$app/paths";
  import { page } from "$app/state";

  import { ThemeToggle } from "@dbtablesketch/ui/components/theme/index.js";
  import { Button } from "@dbtablesketch/ui/components/ui/button/index.js";

  import AppLogo from "#lib/components/app-logo.svelte";
  import FormProblem from "#lib/features/accounts/form-problem.svelte";
  import { provideSettingsSession } from "#lib/features/settings/settings-session.svelte.ts";
  import { messages } from "#lib/i18n/en.ts";
  import { AuthClient } from "#lib/server-api/auth-client.ts";

  let { children }: { children: Snippet } = $props();

  const labels = messages.settingsPages;
  const session = provideSettingsSession(new AuthClient(messages.accountPages));

  type SettingsSection = { path: "/settings/account" | "/settings/instance"; label: string };

  const sections = $derived<SettingsSection[]>([
    { path: "/settings/account", label: labels.account },
    ...(session.isAdmin
      ? [{ path: "/settings/instance", label: labels.instance } satisfies SettingsSection]
      : []),
  ]);

  onMount(() => {
    void loadSession();
  });

  async function loadSession() {
    await session.load();
    if (session.status === "signed-out") {
      // As the server sends a signed-out visitor (SV-04.14): /login, then back to this page.
      const signInAddress = new URL(resolve("/login"), page.url.origin);
      signInAddress.searchParams.set("next", page.url.pathname);
      // eslint-disable-next-line svelte/no-navigation-without-resolve -- built from resolve("/login") above
      await goto(signInAddress, { replaceState: true });
    }
  }
</script>

<div class="flex min-h-dvh flex-col">
  <header class="flex h-14 items-center gap-3 border-b bg-card px-4 sm:px-6">
    <a
      href={resolve("/")}
      class="flex items-center gap-2 rounded-md focus-visible:ring-3 focus-visible:ring-ring/40 focus-visible:outline-none"
    >
      <AppLogo />
      <span class="font-semibold tracking-tight">{messages.appName}</span>
    </a>
    <div class="ml-auto flex items-center gap-2">
      <a
        href={resolve("/")}
        class="text-sm text-muted-foreground underline-offset-4 hover:text-foreground hover:underline"
        >{labels.backToDiagrams}</a
      >
      <ThemeToggle label={messages.toggleTheme} />
    </div>
  </header>

  <main class="mx-auto w-full max-w-4xl flex-1 px-4 py-8 sm:px-6 sm:py-10">
    <h1 class="text-2xl font-semibold tracking-tight">{labels.title}</h1>

    {#if session.status === "ready"}
      <div class="mt-6 flex flex-col gap-6 sm:flex-row sm:items-start">
        <nav aria-label={labels.navigationLabel} class="sm:w-48 sm:shrink-0">
          <ul class="flex gap-1 sm:flex-col">
            {#each sections as section (section.path)}
              {@const isCurrent = page.url.pathname === resolve(section.path)}
              <li>
                <a
                  href={resolve(section.path)}
                  aria-current={isCurrent ? "page" : undefined}
                  class="block rounded-md px-3 py-1.5 text-sm hover:bg-accent focus-visible:ring-3 focus-visible:ring-ring/40 focus-visible:outline-none aria-[current=page]:bg-accent aria-[current=page]:font-medium aria-[current=page]:text-foreground"
                  >{section.label}</a
                >
              </li>
            {/each}
          </ul>
        </nav>
        <div class="min-w-0 flex-1">
          {@render children()}
        </div>
      </div>
    {:else if session.status === "failed"}
      <div class="mt-6 grid max-w-md gap-3">
        <FormProblem lines={[labels.loadFailed]} />
        <div>
          <Button variant="outline" onclick={() => void loadSession()}>{labels.tryAgain}</Button>
        </div>
      </div>
    {:else}
      <p class="mt-6 flex items-center gap-2 text-sm text-muted-foreground" role="status">
        <LoaderCircleIcon aria-hidden="true" class="size-4 animate-spin" />{labels.loading}
      </p>
    {/if}
  </main>
</div>
