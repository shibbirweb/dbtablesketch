<script lang="ts">
  // Confirms deleting the signed-in account on /settings/account (AC-02.1): it says how many
  // diagrams go with it (the length of `GET /api/diagrams`, decision D3 of the delete-account
  // plan), asks for the password and the email typed out, and keeps Delete disabled until the
  // typed email matches after trimming and without case, as the server compares it (D5). A wrong
  // password shows under its input; any other refusal above the form. Cancel clears the inputs.
  import LoaderCircleIcon from "@lucide/svelte/icons/loader-circle";
  import { tick } from "svelte";

  import { Button } from "@dbtablesketch/ui/components/ui/button/index.js";
  import * as Dialog from "@dbtablesketch/ui/components/ui/dialog/index.js";

  import AccountFormField from "#lib/features/accounts/account-form-field.svelte";
  import FormProblem from "#lib/features/accounts/form-problem.svelte";
  import { messages } from "#lib/i18n/en.ts";
  import { AccountClient } from "#lib/server-api/account-client.ts";
  import { AuthRequestError } from "#lib/server-api/server-api-request.ts";

  type Props = {
    isOpen: boolean;
    /** The signed-in user's email, which the confirmation must match. */
    email: string;
    onOpenChange: (isOpen: boolean) => void;
    /** Called once the server deleted the account and cleared the cookie. */
    onDeleted: () => Promise<void> | void;
  };

  let { isOpen, email, onOpenChange, onDeleted }: Props = $props();

  const labels = messages.settingsPages;
  const accountLabels = messages.accountPages;
  const accountClient = new AccountClient(accountLabels);

  /** How many diagrams go with the account; null while counting or when the count failed. */
  let diagramCount = $state<number | null>(null);
  let isCountingDiagrams = $state(false);
  let password = $state("");
  let confirmation = $state("");
  let isDeleting = $state(false);
  let passwordError = $state<string | null>(null);
  let problem = $state<string[] | null>(null);
  let passwordInput = $state<HTMLInputElement | null>(null);

  const isConfirmationMatching = $derived(
    confirmation.trim() !== "" &&
      lowercaseAscii(confirmation.trim()) === lowercaseAscii(email.trim()),
  );
  const canDelete = $derived(
    isConfirmationMatching && password !== "" && !isCountingDiagrams && !isDeleting,
  );
  const warning = $derived(
    diagramCount === null
      ? labels.deleteAccountWarningWithoutCount
      : labels.deleteAccountWarning(diagramCount),
  );

  // Counts the diagrams each time the dialog opens, so the number is never stale.
  $effect(() => {
    if (isOpen) {
      void countDiagrams();
    }
  });

  /** As the server compares emails: ASCII letters without case, every other character as is. */
  function lowercaseAscii(text: string): string {
    return text.replace(/[A-Z]/g, (letter) => letter.toLowerCase());
  }

  async function countDiagrams() {
    isCountingDiagrams = true;
    diagramCount = null;
    try {
      diagramCount = await accountClient.countDiagrams();
    } catch {
      // The warning then speaks of every diagram without a number.
      diagramCount = null;
    } finally {
      isCountingDiagrams = false;
    }
  }

  function clearForm() {
    password = "";
    confirmation = "";
    passwordError = null;
    problem = null;
  }

  function changeOpen(isOpenNow: boolean) {
    if (!isOpenNow) {
      if (isDeleting) {
        return;
      }
      clearForm();
    }
    onOpenChange(isOpenNow);
  }

  async function deleteAccount(event: SubmitEvent) {
    event.preventDefault();
    if (!canDelete) {
      return;
    }
    isDeleting = true;
    passwordError = null;
    problem = null;
    try {
      await accountClient.deleteAccount({ password, confirmation });
    } catch (error) {
      isDeleting = false;
      showRefusal(error);
      if (passwordError !== null) {
        await tick();
        passwordInput?.focus();
      }
      return;
    }
    clearForm();
    await onDeleted();
    isDeleting = false;
  }

  /** Where the server's refusal shows: a wrong password under its input, the rest above. */
  function showRefusal(error: unknown) {
    if (!(error instanceof AuthRequestError)) {
      problem = [accountLabels.unexpectedAnswer];
      return;
    }
    if (error.code === "wrong_password") {
      passwordError = error.fields.current_password?.message ?? error.message;
      return;
    }
    if (error.code === "too_many_sign_ins" && error.retryAfterSeconds !== null) {
      problem = [error.message, accountLabels.signInAgainIn(error.retryAfterSeconds)];
      return;
    }
    problem = [error.message];
  }
</script>

<Dialog.Root open={isOpen} onOpenChange={changeOpen}>
  <Dialog.Content>
    <form class="grid gap-4" onsubmit={deleteAccount} novalidate>
      <Dialog.Header>
        <Dialog.Title>{labels.deleteAccountTitle}</Dialog.Title>
        <Dialog.Description
          class="text-sm text-muted-foreground"
          aria-live="polite"
          data-testid="delete-account-warning"
        >
          {isCountingDiagrams ? labels.countingDiagrams : warning}
        </Dialog.Description>
      </Dialog.Header>
      {#if problem}
        <FormProblem lines={problem} />
      {/if}
      <AccountFormField
        id="delete-account-password"
        type="password"
        label={labels.deletePasswordLabel}
        autocomplete="current-password"
        bind:value={password}
        bind:input={passwordInput}
        error={passwordError}
        isDisabled={isDeleting}
      />
      <AccountFormField
        id="delete-account-confirmation"
        label={labels.deleteConfirmationLabel}
        autocomplete="off"
        hint={labels.deleteConfirmationHint(email)}
        bind:value={confirmation}
        isDisabled={isDeleting}
      />
      <Dialog.Footer>
        <Dialog.Close>
          {#snippet child({ props })}
            <Button variant="outline" disabled={isDeleting} {...props}>{labels.cancel}</Button>
          {/snippet}
        </Dialog.Close>
        <Button type="submit" variant="destructive" disabled={!canDelete} aria-busy={isDeleting}>
          {#if isDeleting}
            <LoaderCircleIcon aria-hidden="true" class="animate-spin" />{labels.deletingAccount}
          {:else}
            {labels.deleteAccount}
          {/if}
        </Button>
      </Dialog.Footer>
    </form>
  </Dialog.Content>
</Dialog.Root>
