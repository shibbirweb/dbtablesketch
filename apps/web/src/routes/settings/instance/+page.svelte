<script lang="ts">
  // The instance section (/settings/instance, SV-05.1): the admin's settings for everyone on this
  // server, Public sign-up (SV-05.5) and the update check mode (SV-08.1, which builds the check
  // itself; this page only stores the mode). Save sends only the changed settings and shows the
  // values the server saved, or its error under each refused setting (decision D6 of the
  // instance-settings-and-accounts plan). Anyone but the admin is sent to /settings/account
  // before anything shows.
  import LoaderCircleIcon from "@lucide/svelte/icons/loader-circle";
  import { onMount } from "svelte";

  import { goto } from "$app/navigation";
  import { resolve } from "$app/paths";

  import { Button } from "@dbtablesketch/ui/components/ui/button/index.js";

  import FormProblem from "#lib/features/accounts/form-problem.svelte";
  import { useSettingsSession } from "#lib/features/settings/settings-session.svelte.ts";
  import { messages } from "#lib/i18n/en.ts";
  import {
    InstanceSettingsClient,
    instanceSettingWireKeys,
    updateCheckModes,
    type InstanceSettings,
    type UpdateCheckMode,
  } from "#lib/server-api/instance-settings-client.ts";
  import { AuthRequestError, type FieldError } from "#lib/server-api/server-api-request.ts";

  const labels = messages.settingsPages;
  const session = useSettingsSession();
  const settingsClient = new InstanceSettingsClient(messages.accountPages);

  /** Whether the saved settings are known yet. */
  let loadState = $state<"loading" | "ready" | "failed">("loading");
  /** The settings as the server last answered them. */
  let savedSettings = $state<InstanceSettings | null>(null);

  let isSignUpOpen = $state(false);
  let updateCheck = $state<UpdateCheckMode>("off");
  let isSaving = $state(false);
  let isSavedNoticeShown = $state(false);
  /** The server's errors by the setting's API key (`sign_up_open`, `update_check`). */
  let fieldErrors = $state<Record<string, FieldError>>({});
  let formProblem = $state<string | null>(null);

  /** Only the settings that differ from the saved ones, which is what Save sends. */
  const changes = $derived.by(() => {
    const changedSettings: Partial<InstanceSettings> = {};
    if (savedSettings === null) {
      return changedSettings;
    }
    if (isSignUpOpen !== savedSettings.isSignUpOpen) {
      changedSettings.isSignUpOpen = isSignUpOpen;
    }
    if (updateCheck !== savedSettings.updateCheck) {
      changedSettings.updateCheck = updateCheck;
    }
    return changedSettings;
  });
  const hasChanges = $derived(Object.keys(changes).length > 0);
  const signUpErrorMessage = $derived(fieldErrors[instanceSettingWireKeys.isSignUpOpen]?.message);
  const updateCheckErrorMessage = $derived(
    fieldErrors[instanceSettingWireKeys.updateCheck]?.message,
  );

  onMount(() => {
    if (!session.isAdmin) {
      void goto(resolve("/settings/account"), { replaceState: true });
      return;
    }
    void loadSettings();
  });

  async function loadSettings() {
    loadState = "loading";
    try {
      showSettings(await settingsClient.readSettings());
      loadState = "ready";
    } catch (error) {
      if (await leaveWhenForbidden(error)) {
        return;
      }
      loadState = "failed";
    }
  }

  function showSettings(settings: InstanceSettings) {
    savedSettings = settings;
    isSignUpOpen = settings.isSignUpOpen;
    updateCheck = settings.updateCheck;
  }

  /** The server refused the admin's role (it changed since the page loaded): opens Account. */
  async function leaveWhenForbidden(error: unknown): Promise<boolean> {
    if (error instanceof AuthRequestError && error.code === "forbidden") {
      await goto(resolve("/settings/account"), { replaceState: true });
      return true;
    }
    return false;
  }

  async function save(event: SubmitEvent) {
    event.preventDefault();
    if (isSaving || !hasChanges) {
      return;
    }
    isSaving = true;
    isSavedNoticeShown = false;
    fieldErrors = {};
    formProblem = null;
    try {
      showSettings(await settingsClient.saveSettings(changes));
      isSavedNoticeShown = true;
    } catch (error) {
      if (await leaveWhenForbidden(error)) {
        return;
      }
      showProblem(error);
    } finally {
      isSaving = false;
    }
  }

  function showProblem(error: unknown) {
    if (!(error instanceof AuthRequestError)) {
      formProblem = messages.accountPages.unexpectedAnswer;
      return;
    }
    if (error.code === "invalid_fields" && Object.keys(error.fields).length > 0) {
      fieldErrors = error.fields;
      // An error under no field on this page, such as an unknown setting, still shows.
      const otherErrors = Object.entries(error.fields)
        .filter(([key]) => !Object.values<string>(instanceSettingWireKeys).includes(key))
        .map(([, fieldError]) => fieldError.message);
      formProblem = otherErrors.length > 0 ? otherErrors.join(" ") : null;
    } else {
      formProblem = error.message;
    }
  }

  function changed() {
    isSavedNoticeShown = false;
  }
</script>

<svelte:head>
  <title>{labels.instance} | {labels.title} | {messages.appName}</title>
</svelte:head>

{#if session.isAdmin}
  <section
    class="rounded-lg border bg-card p-5 shadow-xs sm:p-6"
    aria-labelledby="instance-heading"
  >
    <h2 id="instance-heading" class="text-lg font-semibold tracking-tight">{labels.instance}</h2>
    <p class="mt-1 text-sm text-muted-foreground">{labels.instanceDescription}</p>

    {#if loadState === "ready"}
      <form class="mt-6 grid gap-6" onsubmit={save} novalidate>
        {#if formProblem}
          <FormProblem lines={[formProblem]} />
        {/if}

        <div class="grid gap-1.5">
          <label class="flex cursor-pointer items-center justify-between gap-4 text-sm font-medium">
            {labels.signUpOpenLabel}
            <input
              type="checkbox"
              role="switch"
              aria-checked={isSignUpOpen}
              class="size-4 shrink-0 accent-blueprint"
              bind:checked={isSignUpOpen}
              onchange={changed}
              disabled={isSaving}
              aria-describedby={signUpErrorMessage
                ? "sign-up-open-hint sign-up-open-error"
                : "sign-up-open-hint"}
              aria-invalid={signUpErrorMessage ? "true" : undefined}
            />
          </label>
          <p id="sign-up-open-hint" class="text-xs text-muted-foreground">
            {labels.signUpOpenHint}
          </p>
          {#if signUpErrorMessage}
            <p
              id="sign-up-open-error"
              class="text-sm text-destructive"
              data-field-error={instanceSettingWireKeys.isSignUpOpen}
            >
              {signUpErrorMessage}
            </p>
          {/if}
        </div>

        <fieldset
          class="grid gap-1.5"
          disabled={isSaving}
          aria-describedby={updateCheckErrorMessage ? "update-check-error" : undefined}
        >
          <legend class="mb-1.5 text-sm font-medium">{labels.updateCheckLabel}</legend>
          <div class="grid gap-1.5 sm:grid-cols-3">
            {#each updateCheckModes as mode (mode)}
              <label
                class="flex cursor-pointer flex-col rounded-md border bg-background px-2.5 py-1.5 text-sm has-checked:border-blueprint has-checked:bg-blueprint/10 has-checked:text-foreground has-focus-visible:ring-3 has-focus-visible:ring-ring/50 hover:bg-accent"
              >
                <input
                  type="radio"
                  class="sr-only"
                  name="update-check"
                  value={mode}
                  bind:group={updateCheck}
                  onchange={changed}
                />
                <span>{labels.updateCheckModes[mode]}</span>
                <span class="text-xs text-muted-foreground">{labels.updateCheckHints[mode]}</span>
              </label>
            {/each}
          </div>
          {#if updateCheckErrorMessage}
            <p
              id="update-check-error"
              class="text-sm text-destructive"
              data-field-error={instanceSettingWireKeys.updateCheck}
            >
              {updateCheckErrorMessage}
            </p>
          {/if}
        </fieldset>

        <div class="flex items-center gap-3">
          <Button type="submit" disabled={isSaving || !hasChanges} aria-busy={isSaving}>
            {#if isSaving}
              <LoaderCircleIcon aria-hidden="true" class="animate-spin" />{labels.saving}
            {:else}
              {labels.save}
            {/if}
          </Button>
          <p class="text-sm text-muted-foreground" role="status" data-testid="settings-saved">
            {isSavedNoticeShown ? labels.saved : ""}
          </p>
        </div>
      </form>
    {:else if loadState === "failed"}
      <div class="mt-6 grid gap-3">
        <FormProblem lines={[labels.loadFailed]} />
        <div>
          <Button variant="outline" onclick={() => void loadSettings()}>{labels.tryAgain}</Button>
        </div>
      </div>
    {:else}
      <p class="mt-6 flex items-center gap-2 text-sm text-muted-foreground" role="status">
        <LoaderCircleIcon aria-hidden="true" class="size-4 animate-spin" />{labels.loading}
      </p>
    {/if}
  </section>
{/if}
