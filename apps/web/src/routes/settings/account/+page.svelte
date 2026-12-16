<script lang="ts">
  // The account section (/settings/account), every signed-in user's own settings (AC-01.5 to
  // AC-01.8): the profile (name and email; a new email needs the current password, decision D8 of
  // the instance-settings-and-accounts plan), the password (this session stays, every other one
  // ends) and the session (Sign out, and Sign out everywhere after a confirmation, both ending on
  // /login) and Delete account (AC-02.1: a dialog that counts the diagrams and asks for the
  // password and the email typed out, ending on /login; the admin sees why they cannot, AC-02.5).
  // The user comes from the settings layout's session, which each save updates. Field errors and
  // messages are the server's.
  import LoaderCircleIcon from "@lucide/svelte/icons/loader-circle";
  import { tick } from "svelte";

  import { goto } from "$app/navigation";
  import { resolve } from "$app/paths";
  import { page } from "$app/state";

  import { Button } from "@dbtablesketch/ui/components/ui/button/index.js";
  import * as Dialog from "@dbtablesketch/ui/components/ui/dialog/index.js";

  import AccountFormField from "#lib/features/accounts/account-form-field.svelte";
  import DeleteAccountDialog from "#lib/features/accounts/delete-account-dialog.svelte";
  import FormProblem from "#lib/features/accounts/form-problem.svelte";
  import { useSettingsSession } from "#lib/features/settings/settings-session.svelte.ts";
  import { messages } from "#lib/i18n/en.ts";
  import { AccountClient, type ProfileChanges } from "#lib/server-api/account-client.ts";
  import { AuthRequestError, type FieldError } from "#lib/server-api/server-api-request.ts";

  const labels = messages.settingsPages;
  const accountLabels = messages.accountPages;
  const session = useSettingsSession();
  const accountClient = new AccountClient(accountLabels);

  /** A form's problem: its errors by the API's field name, or lines under no field. */
  type FormErrors = { fields: Record<string, FieldError>; problem: string[] | null };

  const noErrors: FormErrors = { fields: {}, problem: null };

  // The profile form, filled from the signed-in user (the layout shows this page only then).
  let name = $state(session.user?.name ?? "");
  let email = $state(session.user?.email ?? "");
  let profileCurrentPassword = $state("");
  let isSavingProfile = $state(false);
  let isProfileSavedNoticeShown = $state(false);
  let profileErrors = $state<FormErrors>(noErrors);
  let nameInput = $state<HTMLInputElement | null>(null);
  let emailInput = $state<HTMLInputElement | null>(null);
  let profileCurrentPasswordInput = $state<HTMLInputElement | null>(null);

  // The password form.
  let currentPassword = $state("");
  let newPassword = $state("");
  let isChangingPassword = $state(false);
  let isPasswordChangedNoticeShown = $state(false);
  let passwordErrors = $state<FormErrors>(noErrors);
  let currentPasswordInput = $state<HTMLInputElement | null>(null);
  let newPasswordInput = $state<HTMLInputElement | null>(null);

  // The session section.
  let isSigningOut = $state(false);
  let isSignOutEverywhereDialogOpen = $state(false);
  let sessionProblem = $state<string[] | null>(null);

  // The delete account section.
  let isDeleteAccountDialogOpen = $state(false);

  /** The server asks for the password only for another address, not for a change of case (D8). */
  const isEmailChangeNeedingPassword = $derived(
    session.user !== null && lowercaseAscii(email.trim()) !== lowercaseAscii(session.user.email),
  );
  /** Only the profile fields that differ from the stored ones, which is what Save sends. */
  const profileChanges = $derived.by(() => {
    const changes: ProfileChanges = {};
    const storedUser = session.user;
    if (storedUser === null) {
      return changes;
    }
    if (name !== storedUser.name) {
      changes.name = name;
    }
    if (email.trim() !== storedUser.email) {
      changes.email = email;
    }
    if (isEmailChangeNeedingPassword) {
      changes.currentPassword = profileCurrentPassword;
    }
    return changes;
  });
  const hasProfileChanges = $derived(
    profileChanges.name !== undefined || profileChanges.email !== undefined,
  );

  /** As the server compares emails: ASCII letters without case, every other character as is. */
  function lowercaseAscii(text: string): string {
    return text.replace(/[A-Z]/g, (letter) => letter.toLowerCase());
  }

  async function saveProfile(event: SubmitEvent) {
    event.preventDefault();
    if (isSavingProfile || !hasProfileChanges) {
      return;
    }
    isSavingProfile = true;
    isProfileSavedNoticeShown = false;
    profileErrors = noErrors;
    try {
      const savedUser = await accountClient.updateProfile(profileChanges);
      session.user = savedUser;
      name = savedUser.name;
      email = savedUser.email;
      profileCurrentPassword = "";
      isProfileSavedNoticeShown = true;
    } catch (error) {
      if (await leaveWhenSignedOut(error)) {
        return;
      }
      // Enabled again before the first refused field takes focus.
      isSavingProfile = false;
      profileErrors = formErrorsOf(error);
      await tick();
      firstInputWithError(profileErrors, [
        ["name", nameInput],
        ["email", emailInput],
        ["current_password", profileCurrentPasswordInput],
      ])?.focus();
    } finally {
      isSavingProfile = false;
    }
  }

  async function changePassword(event: SubmitEvent) {
    event.preventDefault();
    if (isChangingPassword) {
      return;
    }
    isChangingPassword = true;
    isPasswordChangedNoticeShown = false;
    passwordErrors = noErrors;
    try {
      await accountClient.changePassword({ currentPassword, newPassword });
      currentPassword = "";
      newPassword = "";
      isPasswordChangedNoticeShown = true;
    } catch (error) {
      if (await leaveWhenSignedOut(error)) {
        return;
      }
      // Enabled again before the first refused field takes focus.
      isChangingPassword = false;
      passwordErrors = formErrorsOf(error);
      await tick();
      firstInputWithError(passwordErrors, [
        ["current_password", currentPasswordInput],
        ["new_password", newPasswordInput],
      ])?.focus();
    } finally {
      isChangingPassword = false;
    }
  }

  async function signOut() {
    await endSessions(() => accountClient.signOut());
  }

  async function signOutEverywhere() {
    await endSessions(() => accountClient.signOutEverywhere());
  }

  /** Ends this session (or every one) and opens /login (AC-01.8); a failure shows its message. */
  async function endSessions(signOutRequest: () => Promise<void>) {
    if (isSigningOut) {
      return;
    }
    isSigningOut = true;
    sessionProblem = null;
    try {
      await signOutRequest();
    } catch (error) {
      // A session that already ended is signed out all the same.
      if (!(error instanceof AuthRequestError && error.status === 401)) {
        isSigningOut = false;
        isSignOutEverywhereDialogOpen = false;
        sessionProblem = [error instanceof Error ? error.message : accountLabels.unexpectedAnswer];
        return;
      }
    }
    isSignOutEverywhereDialogOpen = false;
    await goto(resolve("/login"), { replaceState: true });
  }

  /** The account is gone and its cookie cleared: /login, as after signing out (AC-02.1). */
  async function leaveAfterDeletion() {
    isDeleteAccountDialogOpen = false;
    await goto(resolve("/login"), { replaceState: true });
  }

  /** The session ended while the page was open: /login, then back here (SV-04.14). */
  async function leaveWhenSignedOut(error: unknown): Promise<boolean> {
    if (!(error instanceof AuthRequestError && error.status === 401)) {
      return false;
    }
    const signInAddress = new URL(resolve("/login"), page.url.origin);
    signInAddress.searchParams.set("next", page.url.pathname);
    // eslint-disable-next-line svelte/no-navigation-without-resolve -- built from resolve("/login") above
    await goto(signInAddress, { replaceState: true });
    return true;
  }

  /** Where the server's answer shows: under its fields, or above the form. */
  function formErrorsOf(error: unknown): FormErrors {
    if (!(error instanceof AuthRequestError)) {
      return { fields: {}, problem: [accountLabels.unexpectedAnswer] };
    }
    const hasFieldErrors = Object.keys(error.fields).length > 0;
    if ((error.code === "invalid_fields" || error.code === "wrong_password") && hasFieldErrors) {
      return { fields: error.fields, problem: null };
    }
    if (error.code === "wrong_password") {
      return { fields: { current_password: errorAsField(error) }, problem: null };
    }
    if (error.code === "email_taken") {
      return { fields: { email: errorAsField(error) }, problem: null };
    }
    if (error.code === "too_many_sign_ins" && error.retryAfterSeconds !== null) {
      return {
        fields: {},
        problem: [error.message, accountLabels.signInAgainIn(error.retryAfterSeconds)],
      };
    }
    return { fields: {}, problem: [error.message] };
  }

  function errorAsField(error: AuthRequestError): FieldError {
    return { code: error.code, message: error.message };
  }

  /** The first input in the form's order whose value the server refused. */
  function firstInputWithError(
    errors: FormErrors,
    inputsInOrder: Array<[string, HTMLInputElement | null]>,
  ): HTMLInputElement | null {
    return inputsInOrder.find(([fieldName]) => errors.fields[fieldName])?.[1] ?? null;
  }

  function profileEdited() {
    isProfileSavedNoticeShown = false;
  }

  function passwordEdited() {
    isPasswordChangedNoticeShown = false;
  }
</script>

<svelte:head>
  <title>{labels.account} | {labels.title} | {messages.appName}</title>
</svelte:head>

<div class="grid gap-6">
  <section class="rounded-lg border bg-card p-5 shadow-xs sm:p-6" aria-labelledby="profile-heading">
    <h2 id="profile-heading" class="text-lg font-semibold tracking-tight">{labels.profile}</h2>
    <p class="mt-1 text-sm text-muted-foreground">{labels.profileDescription}</p>
    <form
      class="mt-6 grid max-w-md gap-4"
      onsubmit={saveProfile}
      oninput={profileEdited}
      novalidate
    >
      {#if profileErrors.problem}
        <FormProblem lines={profileErrors.problem} />
      {/if}
      <AccountFormField
        id="name"
        label={labels.nameLabel}
        autocomplete="name"
        bind:value={name}
        bind:input={nameInput}
        error={profileErrors.fields.name?.message}
        isDisabled={isSavingProfile}
      />
      <AccountFormField
        id="email"
        type="email"
        label={labels.emailLabel}
        autocomplete="email"
        bind:value={email}
        bind:input={emailInput}
        error={profileErrors.fields.email?.message}
        isDisabled={isSavingProfile}
      />
      {#if isEmailChangeNeedingPassword}
        <AccountFormField
          id="profile-current-password"
          type="password"
          label={labels.currentPasswordLabel}
          autocomplete="current-password"
          hint={labels.emailChangeHint}
          bind:value={profileCurrentPassword}
          bind:input={profileCurrentPasswordInput}
          error={profileErrors.fields.current_password?.message}
          isDisabled={isSavingProfile}
        />
      {/if}
      <div class="flex items-center gap-3">
        <Button
          type="submit"
          disabled={isSavingProfile || !hasProfileChanges}
          aria-busy={isSavingProfile}
        >
          {#if isSavingProfile}
            <LoaderCircleIcon aria-hidden="true" class="animate-spin" />{labels.saving}
          {:else}
            {labels.save}
          {/if}
        </Button>
        <p class="text-sm text-muted-foreground" role="status" data-testid="profile-saved">
          {isProfileSavedNoticeShown ? labels.profileSaved : ""}
        </p>
      </div>
    </form>
  </section>

  <section
    class="rounded-lg border bg-card p-5 shadow-xs sm:p-6"
    aria-labelledby="password-heading"
  >
    <h2 id="password-heading" class="text-lg font-semibold tracking-tight">{labels.password}</h2>
    <p class="mt-1 text-sm text-muted-foreground">{labels.passwordDescription}</p>
    <form
      class="mt-6 grid max-w-md gap-4"
      onsubmit={changePassword}
      oninput={passwordEdited}
      novalidate
    >
      {#if passwordErrors.problem}
        <FormProblem lines={passwordErrors.problem} />
      {/if}
      <AccountFormField
        id="current-password"
        type="password"
        label={labels.currentPasswordLabel}
        autocomplete="current-password"
        bind:value={currentPassword}
        bind:input={currentPasswordInput}
        error={passwordErrors.fields.current_password?.message}
        isDisabled={isChangingPassword}
      />
      <AccountFormField
        id="new-password"
        type="password"
        label={labels.newPasswordLabel}
        autocomplete="new-password"
        hint={accountLabels.newPasswordHint}
        bind:value={newPassword}
        bind:input={newPasswordInput}
        error={passwordErrors.fields.new_password?.message}
        isDisabled={isChangingPassword}
      />
      <div class="grid gap-3">
        <div>
          <Button type="submit" disabled={isChangingPassword} aria-busy={isChangingPassword}>
            {#if isChangingPassword}
              <LoaderCircleIcon aria-hidden="true" class="animate-spin" />{labels.changingPassword}
            {:else}
              {labels.changePassword}
            {/if}
          </Button>
        </div>
        <p class="text-sm text-muted-foreground" role="status" data-testid="password-changed">
          {isPasswordChangedNoticeShown ? labels.passwordChanged : ""}
        </p>
      </div>
    </form>
  </section>

  <section class="rounded-lg border bg-card p-5 shadow-xs sm:p-6" aria-labelledby="session-heading">
    <h2 id="session-heading" class="text-lg font-semibold tracking-tight">{labels.session}</h2>
    <p class="mt-1 text-sm text-muted-foreground">{labels.sessionDescription}</p>
    <div class="mt-6 grid gap-3">
      {#if sessionProblem}
        <FormProblem lines={sessionProblem} />
      {/if}
      <div class="flex flex-wrap gap-3">
        <Button
          variant="outline"
          disabled={isSigningOut}
          aria-busy={isSigningOut}
          onclick={() => void signOut()}>{labels.signOut}</Button
        >
        <Button
          variant="destructive"
          disabled={isSigningOut}
          onclick={() => (isSignOutEverywhereDialogOpen = true)}>{labels.signOutEverywhere}</Button
        >
      </div>
    </div>
  </section>

  <section
    class="rounded-lg border bg-card p-5 shadow-xs sm:p-6"
    aria-labelledby="delete-account-heading"
  >
    <h2 id="delete-account-heading" class="text-lg font-semibold tracking-tight">
      {labels.deleteAccount}
    </h2>
    {#if session.isAdmin}
      <p class="mt-1 text-sm text-muted-foreground" data-testid="admin-cannot-delete-account">
        {labels.adminCannotDeleteAccount}
      </p>
    {:else}
      <p class="mt-1 text-sm text-muted-foreground">{labels.deleteAccountDescription}</p>
      <div class="mt-6">
        <Button
          variant="outline"
          class="border-destructive/50 text-destructive hover:bg-destructive/10 hover:text-destructive"
          onclick={() => (isDeleteAccountDialogOpen = true)}>{labels.deleteAccount}</Button
        >
      </div>
    {/if}
  </section>
</div>

{#if !session.isAdmin}
  <DeleteAccountDialog
    isOpen={isDeleteAccountDialogOpen}
    email={session.user?.email ?? ""}
    onOpenChange={(isOpen) => (isDeleteAccountDialogOpen = isOpen)}
    onDeleted={leaveAfterDeletion}
  />
{/if}

<Dialog.Root bind:open={isSignOutEverywhereDialogOpen}>
  <Dialog.Content>
    <Dialog.Header>
      <Dialog.Title>{labels.signOutEverywhereTitle}</Dialog.Title>
      <Dialog.Description class="text-sm text-muted-foreground">
        {labels.signOutEverywhereDescription}
      </Dialog.Description>
    </Dialog.Header>
    <Dialog.Footer>
      <Dialog.Close>
        {#snippet child({ props })}
          <Button variant="outline" {...props}>{labels.cancel}</Button>
        {/snippet}
      </Dialog.Close>
      <Button
        variant="destructive"
        disabled={isSigningOut}
        aria-busy={isSigningOut}
        onclick={() => void signOutEverywhere()}
      >
        {#if isSigningOut}
          <LoaderCircleIcon aria-hidden="true" class="animate-spin" />{labels.signingOut}
        {:else}
          {labels.signOutEverywhere}
        {/if}
      </Button>
    </Dialog.Footer>
  </Dialog.Content>
</Dialog.Root>
