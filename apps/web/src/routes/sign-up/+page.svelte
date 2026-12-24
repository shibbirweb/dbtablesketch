<script lang="ts">
  // Sign-up in the server build (AC-01.1): a name, an email and a password create a member, sign
  // them in with the server's cookie and open the page `next` names, else the start page (decision D5,
  // PG-03.1). The form shows only
  // while sign-up is open (`GET /api/instance/public`, SV-05.6); while it is closed, or that
  // answer fails, the page says so and links back to /login. A signed-in visitor is sent to the
  // start page (AC-01.4). Field errors and messages are the server's (decision D7).
  import LoaderCircleIcon from "@lucide/svelte/icons/loader-circle";
  import { onMount, tick } from "svelte";

  import { goto } from "$app/navigation";
  import { page } from "$app/state";

  import { Button } from "@dbtablesketch/ui/components/ui/button/index.js";

  import AccountFormField from "#lib/features/accounts/account-form-field.svelte";
  import AccountPageFrame from "#lib/features/accounts/account-page-frame.svelte";
  import AccountPageLink from "#lib/features/accounts/account-page-link.svelte";
  import { findPageAfterSignIn } from "#lib/features/accounts/find-page-after-sign-in.ts";
  import FormProblem from "#lib/features/accounts/form-problem.svelte";
  import { sendSignedInVisitorHome } from "#lib/features/accounts/signed-in-visitor.ts";
  import { messages } from "#lib/i18n/en.ts";
  import { AuthClient, AuthRequestError, type FieldError } from "#lib/server-api/auth-client.ts";

  const labels = messages.accountPages;
  const authClient = new AuthClient(labels);

  /** Whether the form shows: unknown until the server answers. */
  let signUpState = $state<"loading" | "open" | "closed">("loading");

  let name = $state("");
  let email = $state("");
  let password = $state("");
  let isSubmitting = $state(false);
  let fieldErrors = $state<Record<string, FieldError>>({});
  let formProblem = $state<string[] | null>(null);

  let nameInput = $state<HTMLInputElement | null>(null);
  let emailInput = $state<HTMLInputElement | null>(null);
  let passwordInput = $state<HTMLInputElement | null>(null);

  onMount(() => {
    void sendSignedInVisitorHome(authClient);
    void readSignUpState();
  });

  async function readSignUpState() {
    let isSignUpOpen = false;
    try {
      isSignUpOpen = (await authClient.publicInstance()).isSignUpOpen;
    } catch {
      // A failed answer reads as closed: the page cannot promise that sign-up works.
    }
    signUpState = isSignUpOpen ? "open" : "closed";
    if (isSignUpOpen) {
      await tick();
      nameInput?.focus();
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
      await authClient.signUp({ name, email, password });
      // eslint-disable-next-line svelte/no-navigation-without-resolve -- a path on this server, checked by pageAfterSignIn
      await goto(await findPageAfterSignIn(new URL(page.url.href)), { replaceState: true });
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
    if (error.code === "sign_up_closed") {
      // Sign-up was closed after this page loaded.
      signUpState = "closed";
      return;
    }
    if (error.code === "invalid_fields" && Object.keys(error.fields).length > 0) {
      fieldErrors = error.fields;
    } else if (error.code === "email_taken") {
      fieldErrors = { email: { code: error.code, message: error.message } };
    } else if (error.code === "too_many_sign_ins" && error.retryAfterSeconds !== null) {
      formProblem = [error.message, labels.signInAgainIn(error.retryAfterSeconds)];
    } else {
      formProblem = [error.message];
    }
    await tick();
    firstFieldWithError()?.focus();
  }

  /** The first field in the form's order whose value the server refused. */
  function firstFieldWithError(): HTMLInputElement | null {
    const fieldsInOrder: Array<[string, HTMLInputElement | null]> = [
      ["name", nameInput],
      ["email", emailInput],
      ["password", passwordInput],
    ];
    return fieldsInOrder.find(([fieldName]) => fieldErrors[fieldName])?.[1] ?? null;
  }
</script>

<AccountPageFrame title={labels.signUpTitle} description={labels.signUpDescription}>
  {#if signUpState === "open"}
    <form class="grid gap-4" onsubmit={submit} novalidate>
      {#if formProblem}
        <FormProblem lines={formProblem} />
      {/if}
      <AccountFormField
        id="name"
        label={labels.nameLabel}
        autocomplete="name"
        bind:value={name}
        bind:input={nameInput}
        error={fieldErrors.name?.message}
        isDisabled={isSubmitting}
      />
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
        autocomplete="new-password"
        hint={labels.newPasswordHint}
        bind:value={password}
        bind:input={passwordInput}
        error={fieldErrors.password?.message}
        isDisabled={isSubmitting}
      />
      <Button type="submit" class="mt-2 w-full" disabled={isSubmitting} aria-busy={isSubmitting}>
        {#if isSubmitting}
          <LoaderCircleIcon aria-hidden="true" class="animate-spin" />{labels.signingUp}
        {:else}
          {labels.signUp}
        {/if}
      </Button>
      <AccountPageLink
        prompt={labels.alreadyHaveAccount}
        page="/login"
        label={labels.signIn}
        next={page.url.searchParams.get("next")}
      />
    </form>
  {:else if signUpState === "closed"}
    <div class="grid gap-4">
      <p class="text-sm" data-testid="sign-up-closed">{labels.signUpClosed}</p>
      <AccountPageLink
        page="/login"
        label={labels.backToSignIn}
        next={page.url.searchParams.get("next")}
      />
    </div>
  {/if}
</AccountPageFrame>
