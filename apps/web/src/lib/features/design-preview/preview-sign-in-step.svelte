<script lang="ts">
  // The preview's stand-in for the sign-in page that Save to account opens for a signed-out visitor
  // (PG-03.1): the page's own frame and fields, over the editor. Nothing is sent; Sign in goes on
  // as the real page does, and Escape goes back as the browser's Back does.
  import { onMount } from "svelte";

  import { Button } from "@dbtablesketch/ui/components/ui/button/index.js";

  import AccountFormField from "#lib/features/accounts/account-form-field.svelte";
  import AccountPageFrame from "#lib/features/accounts/account-page-frame.svelte";
  import { messages } from "#lib/i18n/en.ts";

  type Props = {
    onSignIn: () => void;
    onBack: () => void;
  };

  let { onSignIn, onBack }: Props = $props();

  const labels = messages.accountPages;
  let email = $state("");
  let password = $state("");
  let emailInput = $state<HTMLInputElement | null>(null);

  onMount(() => emailInput?.focus());

  function submit(event: SubmitEvent) {
    event.preventDefault();
    onSignIn();
  }

  function goBackOnEscape(event: KeyboardEvent) {
    if (event.key === "Escape") {
      onBack();
    }
  }
</script>

<svelte:window onkeydown={goBackOnEscape} />

<div class="fixed inset-0 z-50 overflow-auto bg-background" data-preview-sign-in-step>
  <AccountPageFrame title={labels.signInTitle} description={labels.signInDescription}>
    <form class="grid gap-4" onsubmit={submit} novalidate>
      <AccountFormField
        id="email"
        type="email"
        label={labels.emailLabel}
        autocomplete="off"
        bind:value={email}
        bind:input={emailInput}
      />
      <AccountFormField
        id="password"
        type="password"
        label={labels.passwordLabel}
        autocomplete="off"
        bind:value={password}
      />
      <Button type="submit" class="mt-2 w-full">{labels.signIn}</Button>
    </form>
  </AccountPageFrame>
</div>
