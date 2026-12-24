<script lang="ts">
  // Sign-in in the server build (SV-04.1): email and password, then the page `next` names when it
  // is a path on this server, else the start page (page-after-sign-in.ts). The server sends
  // signed-out visitors here with `next` (decision D15 of the server-accounts plan) and shows its
  // own messages for a wrong password (D10) and too many failed sign-ins (D16). It links to
  // /sign-up only while sign-up is open (SV-05.6) and to the playground only while that is
  // (PG-01.5), and sends a signed-in visitor to the start page (AC-01.4). A hash in the address goes
  // along: it may be a link that holds a schema (PG-04). The server never sees it, so this page
  // sends a signed-out visitor with one on to the playground while that is open (PG-04.4).
  import LoaderCircleIcon from "@lucide/svelte/icons/loader-circle";
  import { onMount, tick } from "svelte";

  import { goto } from "$app/navigation";
  import { page } from "$app/state";

  import { Button } from "@dbtablesketch/ui/components/ui/button/index.js";

  import AccountFormField from "#lib/features/accounts/account-form-field.svelte";
  import AccountPageFrame from "#lib/features/accounts/account-page-frame.svelte";
  import AccountPageLink from "#lib/features/accounts/account-page-link.svelte";
  import FormProblem from "#lib/features/accounts/form-problem.svelte";
  import { sendSignedInVisitorHome } from "#lib/features/accounts/signed-in-visitor.ts";
  import { messages } from "#lib/i18n/en.ts";
  import { AuthClient, AuthRequestError, type FieldError } from "#lib/server-api/auth-client.ts";
  import {
    isPlaygroundPage,
    pageAfterSignIn,
    playgroundPageForLink,
  } from "#lib/server-api/page-after-sign-in.ts";
  import { PlaygroundClient } from "#lib/server-api/playground-client.ts";

  const labels = messages.accountPages;
  const authClient = new AuthClient(labels);

  let email = $state("");
  let password = $state("");
  let isSubmitting = $state(false);
  let fieldErrors = $state<Record<string, FieldError>>({});
  let formProblem = $state<string[] | null>(null);
  /** Whether to link to /sign-up: false until the server says sign-up is open. */
  let isSignUpOpen = $state(false);
  /** Whether to link to /draw: false until the server says the playground is open. */
  let isPlaygroundOpen = $state(false);

  let emailInput = $state<HTMLInputElement | null>(null);
  let passwordInput = $state<HTMLInputElement | null>(null);

  onMount(() => {
    emailInput?.focus();
    void sendVisitorOn();
    void readSignUpState();
  });

  /** Sends a signed-in visitor home, and a signed-out one with a link to the open playground. */
  async function sendVisitorOn() {
    const [isSentHome] = await Promise.all([
      sendSignedInVisitorHome(authClient, page.url.hash),
      readPlaygroundState(),
    ]);
    if (isSentHome || !isPlaygroundOpen || isSubmitting) {
      return;
    }
    const playgroundPage = playgroundPageForLink(
      page.url.searchParams.get("next"),
      page.url.origin,
      page.url.hash,
    );
    if (playgroundPage !== null) {
      // eslint-disable-next-line svelte/no-navigation-without-resolve -- the playground's path on this server
      await goto(playgroundPage, { replaceState: true });
    }
  }

  async function readSignUpState() {
    try {
      isSignUpOpen = (await authClient.publicInstance()).isSignUpOpen;
    } catch {
      // Without an answer the link stays hidden.
    }
  }

  async function readPlaygroundState() {
    try {
      isPlaygroundOpen = (await new PlaygroundClient(labels).readStatus()).isOpen;
    } catch {
      // Without an answer it counts as closed, and the link stays hidden.
      isPlaygroundOpen = false;
    }
  }

  async function submit(event: SubmitEvent) {
    event.preventDefault();
    if (isSubmitting) {
      return;
    }
    isSubmitting = true;
    fieldErrors = {};
    formProblem = null;
    try {
      await authClient.signIn({ email, password });
      const { origin, hash, searchParams } = page.url;
      let nextPage = pageAfterSignIn(searchParams.get("next"), origin, hash);
      if (isPlaygroundPage(nextPage)) {
        await readPlaygroundState();
        if (!isPlaygroundOpen) {
          // As the server leads a signed-in visitor there while it is closed (PG-01.5).
          nextPage = pageAfterSignIn(null, origin, hash);
        }
      }
      // eslint-disable-next-line svelte/no-navigation-without-resolve -- a path on this server, checked by pageAfterSignIn
      await goto(nextPage, { replaceState: true });
    } catch (error) {
      isSubmitting = false;
      await showProblem(error);
    }
  }

  async function showProblem(error: unknown) {
    if (!(error instanceof AuthRequestError)) {
      formProblem = [labels.unexpectedAnswer];
      return;
    }
    if (error.code === "invalid_fields" && Object.keys(error.fields).length > 0) {
      fieldErrors = error.fields;
      await tick();
      (fieldErrors.email ? emailInput : passwordInput)?.focus();
      return;
    }
    if (error.code === "too_many_sign_ins" && error.retryAfterSeconds !== null) {
      formProblem = [error.message, labels.signInAgainIn(error.retryAfterSeconds)];
    } else {
      formProblem = [error.message];
    }
    if (error.code === "invalid_credentials") {
      password = "";
      await tick();
      passwordInput?.focus();
    }
  }
</script>

<AccountPageFrame title={labels.signInTitle} description={labels.signInDescription}>
  <form class="grid gap-4" onsubmit={submit} novalidate>
    {#if formProblem}
      <FormProblem lines={formProblem} />
    {/if}
    <AccountFormField
      id="email"
      type="email"
      label={labels.emailLabel}
      autocomplete="email"
      bind:value={email}
      bind:input={emailInput}
      error={fieldErrors.email?.message}
      isDisabled={isSubmitting}
    />
    <AccountFormField
      id="password"
      type="password"
      label={labels.passwordLabel}
      autocomplete="current-password"
      bind:value={password}
      bind:input={passwordInput}
      error={fieldErrors.password?.message}
      isDisabled={isSubmitting}
    />
    <Button type="submit" class="mt-2 w-full" disabled={isSubmitting} aria-busy={isSubmitting}>
      {#if isSubmitting}
        <LoaderCircleIcon aria-hidden="true" class="animate-spin" />{labels.signingIn}
      {:else}
        {labels.signIn}
      {/if}
    </Button>
    {#if isSignUpOpen}
      <AccountPageLink
        prompt={labels.noAccountYet}
        page="/sign-up"
        label={labels.createAnAccount}
      />
    {/if}
    {#if isPlaygroundOpen}
      <AccountPageLink page="/draw" label={labels.tryWithoutAccount} />
    {/if}
  </form>
</AccountPageFrame>
