<script lang="ts">
  // The account section (/settings/account), every signed-in user's settings page: for now the
  // name and email of the account, read from the settings layout's session. AC-01.5 turns it into
  // the form that changes them.
  import { useSettingsSession } from "#lib/features/settings/settings-session.svelte.ts";
  import { messages } from "#lib/i18n/en.ts";

  const labels = messages.settingsPages;
  const session = useSettingsSession();
</script>

<svelte:head>
  <title>{labels.account} | {labels.title} | {messages.appName}</title>
</svelte:head>

<section class="rounded-lg border bg-card p-5 shadow-xs sm:p-6" aria-labelledby="account-heading">
  <h2 id="account-heading" class="text-lg font-semibold tracking-tight">{labels.account}</h2>
  <p class="mt-1 text-sm text-muted-foreground">{labels.accountDescription}</p>
  <dl class="mt-6 grid gap-4 text-sm sm:grid-cols-[8rem_1fr]">
    <dt class="font-medium">{labels.nameLabel}</dt>
    <dd class="break-words" data-testid="account-name">{session.user?.name}</dd>
    <dt class="font-medium">{labels.emailLabel}</dt>
    <dd class="break-words" data-testid="account-email">{session.user?.email}</dd>
  </dl>
</section>
