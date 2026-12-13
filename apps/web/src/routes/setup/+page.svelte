<script lang="ts">
  // First-run setup in the server build (SV-03.2): the first account's name, email and password,
  // and the setup token when the server has one (SV-03.6). The server sends this page only while
  // no user exists (decision D15 of the server-accounts plan); setup signs the new admin in with
  // its cookie, so success opens the start page (D3). Field errors come from the server (D6).
  import LoaderCircleIcon from "@lucide/svelte/icons/loader-circle";
  import { onMount, tick } from "svelte";

  import { goto } from "$app/navigation";
  import { resolve } from "$app/paths";

  import { Button } from "@dbtablesketch/ui/components/ui/button/index.js";

  import AccountFormField from "#lib/features/accounts/account-form-field.svelte";
  import AccountPageFrame from "#lib/features/accounts/account-page-frame.svelte";
  import FormProblem from "#lib/features/accounts/form-problem.svelte";
  import { messages } from "#lib/i18n/en.ts";
  import { AuthClient, AuthRequestError, type FieldError } from "#lib/server-api/auth-client.ts";

  const labels = messages.accountPages;
  const authClient = new AuthClient(labels);

  let name = $state("");
  let email = $state("");
  let password = $state("");
  let setupToken = $state("");
  let isTokenRequired = $state(false);
  let isSubmitting = $state(false);
  let fieldErrors = $state<Record<string, FieldError>>({});
  let formProblem = $state<string | null>(null);

  let nameInput = $state<HTMLInputElement | null>(null);
  let emailInput = $state<HTMLInputElement | null>(null);
  let passwordInput = $state<HTMLInputElement | null>(null);
  let setupTokenInput = $state<HTMLInputElement | null>(null);

  onMount(() => {
    nameInput?.focus();
    void readSetupStatus();
  });

  async function readSetupStatus() {
    try {
      const status = await authClient.setupStatus();
      if (status.isSetUp) {
        await goto(resolve("/login"), { replaceState: true });
        return;
      }
      isTokenRequired = status.isTokenRequired;
    } catch (error) {
      formProblem = labels.setupStatusFailed((error as Error).message);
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
      await authClient.setUp({
        name,
        email,
        password,
        setupToken: isTokenRequired ? setupToken : undefined,
      });
      await goto(resolve("/"), { replaceState: true });
    } catch (error) {
      isSubmitting = false;
      await showProblem(error);
    }
  }

  async function showProblem(error: unknown) {
    if (!(error instanceof AuthRequestError)) {
      formProblem = labels.unexpectedAnswer;
      return;
    }
    if (error.code === "already_set_up") {
      await goto(resolve("/login"), { replaceState: true });
      return;
    }
    if (error.code === "setup_token_invalid") {
      // A server started with a token after this page loaded asks for it now too.
      isTokenRequired = true;
      fieldErrors = { setup_token: { code: error.code, message: error.message } };
    } else if (error.code === "invalid_fields" && Object.keys(error.fields).length > 0) {
      fieldErrors = error.fields;
    } else {
      formProblem = error.message;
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
      ["setup_token", setupTokenInput],
    ];
    return fieldsInOrder.find(([fieldName]) => fieldErrors[fieldName])?.[1] ?? null;
  }
</script>

<AccountPageFrame title={labels.setupTitle} description={labels.setupDescription}>
  <form class="grid gap-4" onsubmit={submit} novalidate>
    {#if formProblem}
      <FormProblem lines={[formProblem]} />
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
    {#if isTokenRequired}
      <AccountFormField
        id="setup_token"
        type="password"
        label={labels.setupTokenLabel}
        autocomplete="off"
        hint={labels.setupTokenHint}
        bind:value={setupToken}
        bind:input={setupTokenInput}
        error={fieldErrors.setup_token?.message}
        isDisabled={isSubmitting}
      />
    {/if}
    <Button type="submit" class="mt-2 w-full" disabled={isSubmitting} aria-busy={isSubmitting}>
      {#if isSubmitting}
        <LoaderCircleIcon aria-hidden="true" class="animate-spin" />{labels.creatingAccount}
      {:else}
        {labels.createAccount}
      {/if}
    </Button>
  </form>
</AccountPageFrame>
